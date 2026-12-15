/**
 * Khôi phục gia phả từ một file sao lưu JSON (tải từ trang Cài đặt hoặc từ kho R2).
 *
 *   node scripts/restore-backup.ts giapha-20261215T191700Z-v123.json > restore.sql
 *   npx wrangler d1 execute DB --remote --file restore.sql
 *
 * Toàn bộ người, hôn nhân, quan hệ con cái và cài đặt hiện có bị thay bằng nội
 * dung file. Người dùng, lời mời, link lịch và nhật ký giữ nguyên. Xem README.
 */
import { readFileSync } from 'node:fs';
import { restoreStatements } from '../src/worker/restore-sql.ts';

const file = process.argv[2];
if (!file) {
  console.error('Cách dùng: node scripts/restore-backup.ts <file-sao-luu.json> > restore.sql');
  process.exit(1);
}

const data: unknown = JSON.parse(readFileSync(file, 'utf8'));
const statements = restoreStatements(data as Parameters<typeof restoreStatements>[0]);
process.stdout.write(statements.join('\n') + '\n');

const d = data as { persons: unknown[]; unions: unknown[]; children: unknown[]; version: number; exportedAt: string };
console.error(
  `Đã tạo ${statements.length} câu lệnh: ${d.persons.length} người, ${d.unions.length} hôn nhân, ` +
    `${d.children.length} quan hệ con cái (bản sao lưu lúc ${d.exportedAt}, phiên bản ${d.version}).`,
);
