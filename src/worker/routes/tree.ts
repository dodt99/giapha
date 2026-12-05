import { Hono } from 'hono';
import type { AppEnv } from '../auth';
import { currentVersion } from '../services/commit';
import { loadTree } from '../services/tree';

export const treeRoutes = new Hono<AppEnv>();

const etagOf = (version: number) => `"v${version}"`;

/** Cloudflare có thể đổi ETag thành dạng yếu (W/"…") khi nén, nên so sánh bỏ tiền tố W/. */
function matchesEtag(header: string | undefined, etag: string): boolean {
  if (!header) return false;
  return header.split(',').some((t) => t.trim().replace(/^W\//, '') === etag);
}

/** Toàn bộ dữ liệu gia phả. Trả 304 nếu client đã có đúng phiên bản (If-None-Match). */
treeRoutes.get('/', async (c) => {
  c.header('Cache-Control', 'private, no-cache');
  const ifNoneMatch = c.req.header('If-None-Match');
  if (ifNoneMatch) {
    const etag = etagOf(await currentVersion(c.var.db));
    if (matchesEtag(ifNoneMatch, etag)) {
      c.header('ETag', etag);
      return c.body(null, 304);
    }
  }
  const tree = await loadTree(c.var.db);
  c.header('ETag', etagOf(tree.version));
  return c.json(tree);
});
