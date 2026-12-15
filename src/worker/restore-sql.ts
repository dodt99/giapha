/**
 * Tạo câu lệnh SQL đưa một file sao lưu (GiaphaExport) vào D1, thay toàn bộ dữ
 * liệu gia phả hiện có. Dùng qua scripts/restore-backup.ts rồi chạy bằng
 * `wrangler d1 execute` (không chạy trong Worker nên không vướng giới hạn CPU).
 *
 * File này chỉ import kiểu dữ liệu để Node chạy thẳng được (bỏ kiểu khi chạy).
 */
import type { GiaphaExport } from '../shared/api';

/** Chuỗi SQL. Có xuống dòng thì mã hóa hex để mỗi câu lệnh nằm gọn trên một dòng. */
function text(value: string): string {
  if (/[\r\n]/.test(value)) {
    const hex = Array.from(new TextEncoder().encode(value), (b) => b.toString(16).padStart(2, '0')).join('');
    return `CAST(X'${hex}' AS TEXT)`;
  }
  return `'${value.replaceAll("'", "''")}'`;
}

function literal(value: unknown): string {
  if (value === null || value === undefined) return 'NULL';
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new Error(`Số không hợp lệ: ${value}`);
    return String(value);
  }
  if (typeof value === 'string') return text(value);
  // Ngày (FlexDate): lưu dạng JSON
  return text(JSON.stringify(value));
}

function insert(table: string, columns: Record<string, unknown>): string {
  return `INSERT INTO ${table} (${Object.keys(columns).join(', ')}) VALUES (${Object.values(columns).map(literal).join(', ')});`;
}

export function checkExport(data: unknown): asserts data is GiaphaExport {
  const d = data as Partial<GiaphaExport> | null;
  if (!d || d.format !== 'giapha-export')
    throw new Error('Không phải file sao lưu gia phả (thiếu "format": "giapha-export")');
  if (d.formatVersion !== 1) throw new Error(`Không hỗ trợ formatVersion ${String(d.formatVersion)}`);
  if (!Array.isArray(d.persons) || !Array.isArray(d.unions) || !Array.isArray(d.children) || !d.settings) {
    throw new Error('File sao lưu thiếu persons, unions, children hoặc settings');
  }
}

/**
 * Các câu lệnh (mỗi câu một dòng). Giữ nguyên bảng người dùng, lời mời, link lịch
 * và nhật ký. data_version đặt lớn hơn cả bản sao lưu lẫn dữ liệu hiện tại để
 * mọi máy đang mở app đều tải lại.
 */
export function restoreStatements(data: GiaphaExport): string[] {
  checkExport(data);
  // Xóa con trước cha, thêm cha trước con: khóa ngoại luôn đúng ở từng bước
  const out = ['DELETE FROM union_children;', 'DELETE FROM unions;', 'DELETE FROM persons;', 'DELETE FROM settings;'];
  for (const p of data.persons) {
    out.push(
      insert('persons', {
        id: p.id,
        full_name: p.fullName,
        common_name: p.commonName,
        other_names: p.otherNames,
        gender: p.gender,
        living: p.living,
        birth: p.birth,
        death: p.death,
        burial_place: p.burialPlace,
        notes: p.notes,
        created_at: p.createdAt,
        updated_at: p.updatedAt,
      }),
    );
  }
  for (const u of data.unions) {
    out.push(
      insert('unions', {
        id: u.id,
        partner1_id: u.partner1Id,
        partner2_id: u.partner2Id,
        partner1_rank: u.partner1Rank,
        partner2_rank: u.partner2Rank,
        status: u.status,
        start_date: u.startDate,
        notes: u.notes,
        created_at: u.createdAt,
        updated_at: u.updatedAt,
      }),
    );
  }
  for (const c of data.children) {
    out.push(
      insert('union_children', { union_id: c.unionId, child_id: c.childId, kind: c.kind, birth_order: c.birthOrder }),
    );
  }
  // Cột value luôn là JSON, kể cả khi giá trị là chuỗi
  for (const [key, value] of Object.entries(data.settings)) {
    out.push(insert('settings', { key, value: JSON.stringify(value) }));
  }
  const version = Math.max(0, Math.trunc(Number(data.version) || 0));
  out.push(
    `INSERT INTO meta (id, data_version) VALUES (1, ${version + 1}) ON CONFLICT (id) DO UPDATE SET data_version = max(data_version, ${version}) + 1;`,
  );
  return out;
}
