import { Hono } from 'hono';
import { passwordResetSchema, userCreateSchema, userUpdateSchema } from '../../shared/api';
import { requireAdmin, type AppEnv } from '../auth';
import { parseInput } from '../errors';
import { createUser, deleteUser, listUsers, resetUserPassword, updateUser } from '../services/users';
import { readJson } from './util';

/** Quản lý tài khoản đăng nhập (chỉ admin). */
export const userRoutes = new Hono<AppEnv>();

userRoutes.use(requireAdmin);

userRoutes.get('/', async (c) => c.json(await listUsers(c.var.db, c.env)));

userRoutes.post('/', async (c) => {
  const input = parseInput(userCreateSchema, await readJson(c));
  return c.json(await createUser(c.var.db, c.var.user.username, c.env, input), 201);
});

userRoutes.patch('/:username', async (c) => {
  const patch = parseInput(userUpdateSchema, await readJson(c));
  return c.json(await updateUser(c.var.db, c.var.user.username, c.env, c.req.param('username'), patch));
});

userRoutes.post('/:username/password', async (c) => {
  const { password } = parseInput(passwordResetSchema, await readJson(c));
  return c.json(await resetUserPassword(c.var.db, c.var.user.username, c.env, c.req.param('username'), password));
});

userRoutes.delete('/:username', async (c) => {
  return c.json(await deleteUser(c.var.db, c.var.user.username, c.env, c.req.param('username')));
});
