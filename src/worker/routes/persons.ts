import { Hono } from 'hono';
import { personCreateSchema, personUpdateSchema } from '../../shared/api';
import { requireAdmin, type AppEnv } from '../auth';
import { parseInput } from '../errors';
import { createPerson, deletePerson, updatePerson } from '../services/persons';
import { readJson } from './util';

export const personRoutes = new Hono<AppEnv>();

personRoutes.use(requireAdmin);

personRoutes.post('/', async (c) => {
  const input = parseInput(personCreateSchema, await readJson(c));
  return c.json(await createPerson(c.var.db, c.var.user.username, input), 201);
});

personRoutes.patch('/:id', async (c) => {
  const patch = parseInput(personUpdateSchema, await readJson(c));
  return c.json(await updatePerson(c.var.db, c.var.user.username, c.req.param('id'), patch));
});

personRoutes.delete('/:id', async (c) => {
  return c.json(await deletePerson(c.var.db, c.var.user.username, c.req.param('id')));
});
