/**
 * Chuẩn hóa chuỗi tiếng Việt để tìm kiếm: bỏ dấu, đ → d, chữ thường, gộp khoảng trắng.
 * "Nguyễn  Văn Đức" → "nguyen van duc"
 */
export function normalizeVietnamese(text: string): string {
  let result = cache.get(text);
  if (result === undefined) {
    if (cache.size >= CACHE_LIMIT) cache.clear();
    result = normalize(text);
    cache.set(text, result);
  }
  return result;
}

/** Nhớ kết quả chuẩn hóa: tìm kiếm gõ từng chữ trên vài nghìn tên không phải tính lại. */
const cache = new Map<string, string>();
const CACHE_LIMIT = 50_000;

function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Điểm khớp của một chuỗi với từ khóa (đã chuẩn hóa). Số nhỏ hơn là khớp tốt hơn;
 * null là không khớp. Mỗi từ trong từ khóa phải khớp với đầu một từ trong chuỗi
 * ("van an" khớp "Trần Văn An", "Nguyễn Văn Anh" nhưng không khớp "Lê Văn Nguyên").
 * - 0: chuỗi bắt đầu bằng cả từ khóa
 * - 1: các trường hợp khớp còn lại
 */
function matchScore(haystack: string, query: string): number | null {
  const words = haystack.split(' ');
  const tokens = query.split(' ');
  if (!tokens.every((t) => words.some((w) => w.startsWith(t)))) return null;
  return haystack.startsWith(query) ? 0 : 1;
}

/**
 * Tìm trong danh sách theo các trường văn bản, không phân biệt dấu và hoa thường.
 * Kết quả sắp theo mức độ khớp, giữ nguyên thứ tự ban đầu khi bằng điểm.
 */
export function searchByText<T>(
  items: readonly T[],
  query: string,
  fields: (item: T) => ReadonlyArray<string | null | undefined>,
  limit = 20,
): T[] {
  const q = normalizeVietnamese(query);
  if (!q) return [];
  const scored: { item: T; score: number; index: number }[] = [];
  items.forEach((item, index) => {
    let best: number | null = null;
    for (const field of fields(item)) {
      if (!field) continue;
      const score = matchScore(normalizeVietnamese(field), q);
      if (score !== null && (best === null || score < best)) best = score;
    }
    if (best !== null) scored.push({ item, score: best, index });
  });
  return scored
    .sort((a, b) => a.score - b.score || a.index - b.index)
    .slice(0, limit)
    .map((s) => s.item);
}
