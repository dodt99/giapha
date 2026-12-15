import { eq, max, ne } from 'drizzle-orm';
import type { BackupInfo, BackupList, BackupRunResult, GiaphaExport, TreeData } from '../../shared/api';
import type { Db } from '../db/client';
import { auditLog, meta } from '../db/schema';
import { loadTree } from './tree';

/**
 * Sao lưu toàn bộ gia phả ra file JSON trong kho R2: tự động mỗi tuần (Cron
 * Trigger) hoặc khi admin bấm "Sao lưu ngay". Giữ 52 bản gần nhất (khoảng một
 * năm); dữ liệu không đổi từ bản gần nhất thì không tạo bản mới.
 */

export const KEEP_BACKUPS = 52;
const PREFIX = 'backups/';
const NAME_PATTERN = /^giapha-\d{8}T\d{6}Z-v\d+\.json$/;

export function buildExport(tree: TreeData, now: Date): GiaphaExport {
  return { format: 'giapha-export', formatVersion: 1, exportedAt: now.toISOString(), ...tree };
}

/**
 * Dấu nhận biết trạng thái dữ liệu, đọc rất nhẹ (khỏi tải cả cây chỉ để biết có
 * đổi hay không): data_version kèm thời điểm của lần ghi gần nhất. Chỉ phiên bản
 * thì chưa đủ: khôi phục bằng D1 Time Travel làm phiên bản lùi lại, sửa tiếp có
 * thể trùng số với một bản sao lưu cũ dù nội dung khác.
 */
export async function dataStamp(db: Db): Promise<string> {
  const [versionRows, lastRows] = await db.batch([
    db.select({ version: meta.dataVersion }).from(meta).where(eq(meta.id, 1)),
    db
      .select({ at: max(auditLog.at) })
      .from(auditLog)
      .where(ne(auditLog.entity, 'invite')),
  ]);
  return `${versionRows[0]?.version ?? 0}@${lastRows[0]?.at ?? 0}`;
}

/** Tên file theo thời điểm (sắp theo tên cũng là theo thời gian). */
export function backupName(now: Date, version: number): string {
  const stamp = now
    .toISOString()
    .replace(/\.\d+Z$/, 'Z')
    .replace(/[-:]/g, '');
  return `giapha-${stamp}-v${version}.json`;
}

export const isBackupName = (name: string): boolean => NAME_PATTERN.test(name);

function infoOf(obj: R2Object): BackupInfo {
  const m = obj.customMetadata ?? {};
  return {
    name: obj.key.slice(PREFIX.length),
    createdAt: m.createdAt ?? obj.uploaded.toISOString(),
    version: Number(m.version ?? 0),
    persons: Number(m.persons ?? 0),
    size: obj.size,
    reason: m.reason === 'manual' ? 'manual' : 'scheduled',
  };
}

/** Mọi bản sao lưu, cũ nhất trước. */
async function listObjects(bucket: R2Bucket): Promise<R2Object[]> {
  const objects: R2Object[] = [];
  let cursor: string | undefined;
  do {
    const page = await bucket.list({ prefix: PREFIX, cursor, include: ['customMetadata'] });
    for (const obj of page.objects) if (isBackupName(obj.key.slice(PREFIX.length))) objects.push(obj);
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  return objects.sort((a, b) => a.key.localeCompare(b.key));
}

export async function listBackups(db: Db, bucket: R2Bucket): Promise<BackupList> {
  const [objects, stamp] = await Promise.all([listObjects(bucket), dataStamp(db)]);
  const latest = objects.at(-1);
  return {
    enabled: true,
    backups: objects.reverse().map(infoOf),
    upToDate: latest?.customMetadata?.stamp === stamp,
    keep: KEEP_BACKUPS,
  };
}

export async function runBackup(
  db: Db,
  bucket: R2Bucket,
  { now, reason }: { now: Date; reason: BackupInfo['reason'] },
): Promise<BackupRunResult> {
  const [objects, stamp] = await Promise.all([listObjects(bucket), dataStamp(db)]);
  const latest = objects.at(-1);
  if (latest && latest.customMetadata?.stamp === stamp) return { created: false, backup: infoOf(latest) };

  // Dấu đọc trước khi tải cây: nếu có người sửa xen giữa, lần sau thấy dấu khác và sao lưu lại.
  const tree = await loadTree(db);
  const key = PREFIX + backupName(now, tree.version);
  const obj = await bucket.put(key, JSON.stringify(buildExport(tree, now)), {
    httpMetadata: { contentType: 'application/json; charset=utf-8' },
    customMetadata: {
      version: String(tree.version),
      persons: String(tree.persons.length),
      reason,
      stamp,
      createdAt: now.toISOString(),
    },
  });

  const keys = [...new Set([...objects.map((o) => o.key), key])].sort();
  const excess = keys.length - KEEP_BACKUPS;
  if (excess > 0) await bucket.delete(keys.slice(0, excess));

  return { created: true, backup: infoOf(obj) };
}

export async function getBackup(bucket: R2Bucket, name: string): Promise<R2ObjectBody | null> {
  if (!isBackupName(name)) return null;
  return bucket.get(PREFIX + name);
}
