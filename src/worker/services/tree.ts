import { eq } from 'drizzle-orm';
import type { TreeData } from '../../shared/api';
import type { Db } from '../db/client';
import { meta, persons, settings, unionChildren, unions } from '../db/schema';
import { settingsFromRows } from './settings';

/** Đọc toàn bộ dữ liệu gia phả trong một batch (cùng một thời điểm nhất quán). */
export async function loadTree(db: Db): Promise<TreeData> {
  const [metaRows, personRows, unionRows, childRows, settingRows] = await db.batch([
    db.select().from(meta).where(eq(meta.id, 1)),
    db.select().from(persons),
    db.select().from(unions),
    db.select().from(unionChildren),
    db.select().from(settings),
  ]);
  return {
    version: metaRows[0]?.dataVersion ?? 0,
    persons: personRows,
    unions: unionRows,
    children: childRows,
    settings: settingsFromRows(settingRows),
  };
}
