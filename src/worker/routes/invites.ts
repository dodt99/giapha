import { Hono } from 'hono';
import { inviteCreateSchema, inviteUpdateSchema } from '../../shared/api';
import { requireAdmin, type AppEnv } from '../auth';
import { parseInput } from '../errors';
import { createInvite, deleteInvite, listInvites, updateInvite } from '../services/invites';
import { readJson } from './util';

/** Quản lý danh sách email được mời (chỉ admin). */
export const inviteRoutes = new Hono<AppEnv>();

inviteRoutes.use(requireAdmin);

inviteRoutes.get('/', async (c) => c.json(await listInvites(c.var.db, c.env.ADMIN_EMAIL)));

inviteRoutes.post('/', async (c) => {
  const input = parseInput(inviteCreateSchema, await readJson(c));
  return c.json(await createInvite(c.var.db, c.var.user.email, c.env.ADMIN_EMAIL, input), 201);
});

inviteRoutes.patch('/:email', async (c) => {
  const { role } = parseInput(inviteUpdateSchema, await readJson(c));
  return c.json(await updateInvite(c.var.db, c.var.user.email, c.env.ADMIN_EMAIL, c.req.param('email'), role));
});

inviteRoutes.delete('/:email', async (c) => {
  return c.json(await deleteInvite(c.var.db, c.var.user.email, c.env.ADMIN_EMAIL, c.req.param('email')));
});
