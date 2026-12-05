import { eq } from 'drizzle-orm';
import { DEFAULT_SETTINGS, settingsSchema, type Settings } from '../../shared/api';
import type { Db } from '../db/client';
import { persons, settings } from '../db/schema';
import { badRequest } from '../errors';
import { commit, type Statement } from './commit';

type SettingKey = keyof Settings;

/** Ghép các dòng trong bảng settings với giá trị mặc định; bỏ qua giá trị không hợp lệ. */
export function settingsFromRows(rows: { key: string; value: unknown }[]): Settings {
  const result: Settings = { ...DEFAULT_SETTINGS };
  const shape = settingsSchema.shape;
  for (const { key, value } of rows) {
    if (!(key in shape)) continue;
    const parsed = shape[key as SettingKey].safeParse(value);
    if (parsed.success) (result as Record<SettingKey, unknown>)[key as SettingKey] = parsed.data;
  }
  return result;
}

export async function loadSettings(db: Db): Promise<Settings> {
  return settingsFromRows(await db.select().from(settings).all());
}

export async function updateSettings(db: Db, actor: string, patch: Partial<Settings>) {
  if (patch.rootPersonId) {
    const root = await db.select({ id: persons.id }).from(persons).where(eq(persons.id, patch.rootPersonId)).get();
    if (!root) throw badRequest('Không tìm thấy người được chọn làm thủy tổ');
  }
  const before = await loadSettings(db);
  const after: Settings = { ...before, ...patch };
  const statements: Statement[] = Object.entries(patch).map(([key, value]) =>
    db
      .insert(settings)
      .values({ key, value })
      .onConflictDoUpdate({ target: settings.key, set: { value } }),
  );
  const { version, changes } = await commit(db, actor, statements, [
    { entity: 'settings', entityId: 'settings', action: 'update', before, after },
  ]);
  return { version, data: after, changes };
}
