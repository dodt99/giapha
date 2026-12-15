import { createDb } from './db/client';
import { runBackup } from './services/backup';

/** Cron Trigger hằng tuần (wrangler.jsonc → triggers.crons): sao lưu dữ liệu vào R2. */
export async function scheduledBackup(env: Env, now: Date): Promise<void> {
  const bucket = (env as Partial<Env>).BACKUPS;
  if (!bucket) {
    console.warn('Bỏ qua sao lưu: Worker chưa gắn kho R2 (binding BACKUPS)');
    return;
  }
  const result = await runBackup(createDb(env.DB), bucket, { now, reason: 'scheduled' });
  console.log(
    result.created
      ? `Đã sao lưu ${result.backup.name} (${result.backup.persons} người, ${result.backup.size} byte)`
      : `Dữ liệu không đổi từ bản ${result.backup.name}, không tạo bản mới`,
  );
}
