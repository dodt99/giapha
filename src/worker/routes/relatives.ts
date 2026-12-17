import { Hono } from 'hono';
import { relativeCreateSchema } from '../../shared/api';
import { requireAdmin, type AppEnv } from '../auth';
import { parseInput } from '../errors';
import { addRelative } from '../services/relatives';
import { readJson } from './util';

/** Thêm vợ/chồng, con, cha/mẹ cho một người trong một thao tác (chỉ admin). */
export const relativeRoutes = new Hono<AppEnv>();

relativeRoutes.use(requireAdmin);

relativeRoutes.post('/', async (c) => {
  const input = parseInput(relativeCreateSchema, await readJson(c));
  return c.json(await addRelative(c.var.db, c.var.user.username, input), 201);
});
