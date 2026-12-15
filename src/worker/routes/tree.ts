import { Hono } from 'hono';
import { treeEtag } from '../../shared/api';
import type { AppEnv } from '../auth';
import { currentVersion } from '../services/commit';
import { loadTree } from '../services/tree';
import { matchesEtag } from './util';

export const treeRoutes = new Hono<AppEnv>();

/** Toàn bộ dữ liệu gia phả. Trả 304 nếu client đã có đúng phiên bản (If-None-Match). */
treeRoutes.get('/', async (c) => {
  c.header('Cache-Control', 'private, no-cache');
  const ifNoneMatch = c.req.header('If-None-Match');
  if (ifNoneMatch) {
    const etag = treeEtag(await currentVersion(c.var.db));
    if (matchesEtag(ifNoneMatch, etag)) {
      c.header('ETag', etag);
      return c.body(null, 304);
    }
  }
  const tree = await loadTree(c.var.db);
  c.header('ETag', treeEtag(tree.version));
  return c.json(tree);
});
