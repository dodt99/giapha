import { asc, eq } from 'drizzle-orm';
import type { Invite, InviteList, Role } from '../../shared/api';
import { normalizeEmail } from '../auth/roles';
import type { Db } from '../db/client';
import { calendarTokens, invites } from '../db/schema';
import { badRequest, conflict, notFound } from '../errors';
import { commitWithoutVersion } from './commit';

export async function listInvites(db: Db, ownerEmail: string | undefined): Promise<InviteList> {
  return {
    ownerEmail: ownerEmail ? normalizeEmail(ownerEmail) : null,
    invites: await db.select().from(invites).orderBy(asc(invites.email)).all(),
  };
}

function assertNotOwner(email: string, ownerEmail: string | undefined) {
  if (ownerEmail && email === normalizeEmail(ownerEmail)) {
    throw badRequest('Đây là admin gốc (khai báo trong cấu hình), không cần mời và không sửa được');
  }
}

function assertNotSelf(email: string, actor: string) {
  if (email === actor) throw badRequest('Không thể tự đổi quyền hoặc tự xóa mình');
}

async function getInvite(db: Db, email: string): Promise<Invite> {
  const invite = await db.select().from(invites).where(eq(invites.email, email)).get();
  if (!invite) throw notFound('lời mời này');
  return invite;
}

export async function createInvite(
  db: Db,
  actor: string,
  ownerEmail: string | undefined,
  input: { email: string; role: Role },
): Promise<Invite> {
  const email = normalizeEmail(input.email);
  assertNotOwner(email, ownerEmail);
  const existing = await db.select({ email: invites.email }).from(invites).where(eq(invites.email, email)).get();
  if (existing) throw conflict('Email này đã được mời');
  const invite: Invite = { email, role: input.role, invitedAt: Date.now(), invitedBy: actor };
  await commitWithoutVersion(
    db,
    actor,
    [db.insert(invites).values(invite)],
    [{ entity: 'invite', entityId: email, action: 'create', after: invite }],
  );
  return invite;
}

export async function updateInvite(
  db: Db,
  actor: string,
  ownerEmail: string | undefined,
  rawEmail: string,
  role: Role,
): Promise<Invite> {
  const email = normalizeEmail(rawEmail);
  assertNotOwner(email, ownerEmail);
  assertNotSelf(email, actor);
  const before = await getInvite(db, email);
  const after: Invite = { ...before, role };
  await commitWithoutVersion(
    db,
    actor,
    [db.update(invites).set({ role }).where(eq(invites.email, email))],
    [{ entity: 'invite', entityId: email, action: 'update', before, after }],
  );
  return after;
}

/** Xóa lời mời: người đó không xem được nữa (kể cả khi đang đăng nhập). */
export async function deleteInvite(
  db: Db,
  actor: string,
  ownerEmail: string | undefined,
  rawEmail: string,
): Promise<{ email: string }> {
  const email = normalizeEmail(rawEmail);
  assertNotOwner(email, ownerEmail);
  assertNotSelf(email, actor);
  const before = await getInvite(db, email);
  await commitWithoutVersion(
    db,
    actor,
    // Link lịch ngày giỗ của người đó cũng bị xóa.
    [db.delete(invites).where(eq(invites.email, email)), db.delete(calendarTokens).where(eq(calendarTokens.email, email))],
    [{ entity: 'invite', entityId: email, action: 'delete', before }],
  );
  return { email };
}
