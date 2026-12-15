/**
 * Kiểm tra cấu hình trước khi deploy, để lỗi hay gặp lần đầu được báo bằng
 * tiếng Việt thay vì lỗi khó hiểu của wrangler. Chỉ đọc file, không gọi mạng.
 */

/** Bỏ chú thích // và /* *\/ (ngoài chuỗi) và dấu phẩy thừa cuối mảng/đối tượng của JSONC. */
export function stripJsonComments(text: string): string {
  let out = '';
  let inString = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (inString) {
      out += ch;
      if (ch === '\\') out += text[++i] ?? '';
      else if (ch === '"') inString = false;
    } else if (ch === '"') {
      inString = true;
      out += ch;
    } else if (ch === '/' && text[i + 1] === '/') {
      while (i < text.length && text[i] !== '\n') i++;
      out += '\n';
    } else if (ch === '/' && text[i + 1] === '*') {
      const end = text.indexOf('*/', i + 2);
      i = end === -1 ? text.length : end + 1;
    } else {
      out += ch;
    }
  }
  return out.replace(/,(\s*[}\]])/g, '$1');
}

interface WranglerConfig {
  d1_databases?: { binding?: string; database_id?: string }[];
}

const PLACEHOLDER_ID = /^0{8}-0{4}-0{4}-0{4}-0{12}$/;

export function deployProblems(wranglerJsonc: string): string[] {
  let config: WranglerConfig;
  try {
    config = JSON.parse(stripJsonComments(wranglerJsonc)) as WranglerConfig;
  } catch (err) {
    return [`Không đọc được wrangler.jsonc: ${(err as Error).message}`];
  }
  const problems: string[] = [];
  const db = config.d1_databases?.find((d) => d.binding === 'DB');
  if (!db) {
    problems.push('wrangler.jsonc thiếu database D1 (binding "DB").');
  } else if (!db.database_id || PLACEHOLDER_ID.test(db.database_id)) {
    problems.push(
      'Chưa điền database_id trong wrangler.jsonc. Chạy `npx wrangler d1 create giapha --location apac` rồi chép database_id vào.',
    );
  }
  return problems;
}
