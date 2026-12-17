import { and, asc, eq } from 'drizzle-orm';
import type { Role, UserAccount, UserList } from '../../shared/api';
import { placeholderEmail } from '../auth/better-auth';
import { hashPassword } from '../auth/password';
import { isOwner, normalizeUsername, ownerUsername } from '../auth/roles';
import type { Db } from '../db/client';
import { account, calendarTokens, session, user } from '../db/schema';
import { badRequest, conflict, notFound } from '../errors';
import { commitWithoutVersion } from './commit';

type OwnerEnv = { ADMIN_USERNAME?: string };

const toAccount = (row: { username: string | null; name: string; role: Role; createdAt: Date }): UserAccount => ({
  username: row.username ?? '',
  name: row.name,
  role: row.role,
  createdAt: row.createdAt.getTime(),
});

const accountColumns = { username: user.username, name: user.name, role: user.role, createdAt: user.createdAt };

/** Mọi tài khoản trừ admin gốc (admin gốc báo riêng trong `ownerUsername`). */
export async function listUsers(db: Db, env: OwnerEnv): Promise<UserList> {
  const owner = ownerUsername(env);
  const rows = await db.select(accountColumns).from(user).orderBy(asc(user.username)).all();
  return {
    ownerUsername: owner,
    users: rows.filter((r) => r.username && r.username !== owner).map(toAccount),
  };
}

function assertNotOwner(env: OwnerEnv, username: string) {
  if (isOwner(env, username)) {
    throw badRequest('Đây là admin gốc (khai báo trong cấu hình), không sửa được ở đây');
  }
}

async function getUser(db: Db, username: string) {
  const row = await db
    .select({ id: user.id, ...accountColumns })
    .from(user)
    .where(eq(user.username, username))
    .get();
  if (!row) throw notFound('tài khoản này');
  return row;
}

const isUniqueError = (err: unknown) => /UNIQUE constraint failed/i.test(String(err));

export async function createUser(
  db: Db,
  actor: string,
  env: OwnerEnv,
  input: { username: string; name: string; password: string; role: Role },
): Promise<UserAccount> {
  const username = normalizeUsername(input.username);
  if (isOwner(env, username)) throw conflict('Tên đăng nhập này là của admin gốc');
  const existing = await db.select({ id: user.id }).from(user).where(eq(user.username, username)).get();
  if (existing) throw conflict('Tên đăng nhập này đã có người dùng');

  const now = new Date();
  const userId = crypto.randomUUID();
  const created: UserAccount = { username, name: input.name, role: input.role, createdAt: now.getTime() };
  try {
    await commitWithoutVersion(
      db,
      actor,
      [
        db.insert(user).values({
          id: userId,
          name: input.name,
          email: placeholderEmail(username),
          username,
          role: input.role,
          createdAt: now,
          updatedAt: now,
        }),
        db.insert(account).values({
          id: crypto.randomUUID(),
          accountId: userId,
          providerId: 'credential',
          userId,
          password: await hashPassword(input.password),
          createdAt: now,
          updatedAt: now,
        }),
      ],
      [{ entity: 'user', entityId: username, action: 'create', after: created }],
    );
  } catch (err) {
    if (isUniqueError(err)) throw conflict('Tên đăng nhập này đã có người dùng');
    throw err;
  }
  return created;
}

export async function updateUser(
  db: Db,
  actor: string,
  env: OwnerEnv,
  rawUsername: string,
  patch: { role?: Role; name?: string },
): Promise<UserAccount> {
  const username = normalizeUsername(rawUsername);
  assertNotOwner(env, username);
  if (patch.role !== undefined && username === actor) throw badRequest('Không thể tự đổi quyền của mình');
  const { id, ...row } = await getUser(db, username);
  const before = toAccount(row);
  const after: UserAccount = { ...before, ...patch };
  await commitWithoutVersion(
    db,
    actor,
    [db.update(user).set({ ...patch, updatedAt: new Date() }).where(eq(user.id, id))],
    [{ entity: 'user', entityId: username, action: 'update', before, after }],
  );
  return after;
}

/** Admin đặt mật khẩu mới cho người khác (ví dụ khi họ quên); các phiên đăng nhập của họ bị đăng xuất. */
export async function resetUserPassword(
  db: Db,
  actor: string,
  env: OwnerEnv,
  rawUsername: string,
  password: string,
): Promise<{ username: string }> {
  const username = normalizeUsername(rawUsername);
  assertNotOwner(env, username);
  if (username === actor) throw badRequest('Đổi mật khẩu của chính mình ở trang Tài khoản');
  const { id } = await getUser(db, username);
  const now = new Date();
  await commitWithoutVersion(
    db,
    actor,
    [
      db.delete(session).where(eq(session.userId, id)),
      db.delete(account).where(and(eq(account.userId, id), eq(account.providerId, 'credential'))),
      db.insert(account).values({
        id: crypto.randomUUID(),
        accountId: id,
        providerId: 'credential',
        userId: id,
        password: await hashPassword(password),
        createdAt: now,
        updatedAt: now,
      }),
    ],
    // Không ghi mật khẩu vào nhật ký
    [{ entity: 'user', entityId: username, action: 'update', after: { passwordReset: true } }],
  );
  return { username };
}

/** Xóa tài khoản: người đó bị đăng xuất ngay, link lịch của họ cũng bị xóa. */
export async function deleteUser(db: Db, actor: string, env: OwnerEnv, rawUsername: string): Promise<{ username: string }> {
  const username = normalizeUsername(rawUsername);
  assertNotOwner(env, username);
  if (username === actor) throw badRequest('Không thể tự xóa tài khoản của mình');
  const { id, ...row } = await getUser(db, username);
  await commitWithoutVersion(
    db,
    actor,
    [
      db.delete(session).where(eq(session.userId, id)),
      db.delete(account).where(eq(account.userId, id)),
      db.delete(user).where(eq(user.id, id)),
      db.delete(calendarTokens).where(eq(calendarTokens.username, username)),
    ],
    [{ entity: 'user', entityId: username, action: 'delete', before: toAccount(row) }],
  );
  return { username };
}
