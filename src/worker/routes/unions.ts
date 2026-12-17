import { Hono } from 'hono';
import { childLinkSchema, childLinkUpdateSchema, unionCreateSchema, unionUpdateSchema } from '../../shared/api';
import { requireAdmin, type AppEnv } from '../auth';
import { parseInput } from '../errors';
import { addChild, createUnion, deleteUnion, removeChild, updateChild, updateUnion } from '../services/unions';
import { readJson } from './util';

export const unionRoutes = new Hono<AppEnv>();

unionRoutes.use(requireAdmin);

unionRoutes.post('/', async (c) => {
  const input = parseInput(unionCreateSchema, await readJson(c));
  return c.json(await createUnion(c.var.db, c.var.user.username, input), 201);
});

unionRoutes.patch('/:id', async (c) => {
  const patch = parseInput(unionUpdateSchema, await readJson(c));
  return c.json(await updateUnion(c.var.db, c.var.user.username, c.req.param('id'), patch));
});

unionRoutes.delete('/:id', async (c) => {
  return c.json(await deleteUnion(c.var.db, c.var.user.username, c.req.param('id')));
});

unionRoutes.post('/:id/children', async (c) => {
  const input = parseInput(childLinkSchema, await readJson(c));
  return c.json(await addChild(c.var.db, c.var.user.username, c.req.param('id'), input), 201);
});

unionRoutes.patch('/:id/children/:childId', async (c) => {
  const patch = parseInput(childLinkUpdateSchema, await readJson(c));
  const { id, childId } = c.req.param();
  return c.json(await updateChild(c.var.db, c.var.user.username, id, childId, patch));
});

unionRoutes.delete('/:id/children/:childId', async (c) => {
  const { id, childId } = c.req.param();
  return c.json(await removeChild(c.var.db, c.var.user.username, id, childId));
});
