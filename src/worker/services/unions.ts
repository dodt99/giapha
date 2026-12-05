import { and, eq, max, ne, or, sql } from 'drizzle-orm';
import type { MutationResult } from '../../shared/api';
import type { FlexDate } from '../../shared/flexdate';
import type { ChildKind, Union, UnionChild, UnionStatus } from '../../shared/types';
import type { Db } from '../db/client';
import { persons, unionChildren, unions } from '../db/schema';
import { badRequest, conflict, notFound } from '../errors';
import { commit, type AuditInput } from './commit';
import { findSelfOrDescendant } from './graph';

export interface UnionCreateFields {
  partner1Id: string;
  partner2Id: string | null;
  partner1Rank?: number | null;
  partner2Rank?: number | null;
  status: UnionStatus;
  startDate: FlexDate | null;
  notes: string | null;
}

export interface UnionUpdateFields {
  partner2Id?: string | null;
  partner1Rank?: number | null;
  partner2Rank?: number | null;
  status?: UnionStatus;
  startDate?: FlexDate | null;
  notes?: string | null;
}

export interface ChildLinkFields {
  childId: string;
  kind: ChildKind;
  birthOrder?: number | null;
}

export async function getUnion(db: Db, id: string): Promise<Union> {
  const union = await db.select().from(unions).where(eq(unions.id, id)).get();
  if (!union) throw notFound('quan hệ hôn nhân này');
  return union;
}

export async function requirePerson(db: Db, id: string, label: string) {
  const row = await db.select({ id: persons.id }).from(persons).where(eq(persons.id, id)).get();
  if (!row) throw badRequest(`Không tìm thấy ${label}`);
}

/**
 * Thứ tự kế tiếp cho một người trong danh sách vợ/chồng của họ. Chỉ tính các cặp
 * đủ hai người: cặp "chỉ có một người" (con chưa rõ mẹ/cha) không có thứ tự.
 */
export async function nextRank(db: Db, personId: string): Promise<number> {
  const row = await db.get<{ r: number | null }>(sql`
    SELECT MAX(r) AS r FROM (
      SELECT partner1_rank AS r FROM unions WHERE partner1_id = ${personId} AND partner2_id IS NOT NULL
      UNION ALL
      SELECT partner2_rank AS r FROM unions WHERE partner2_id = ${personId}
    )
  `);
  return (row?.r ?? 0) + 1;
}

export async function assertNoDuplicatePair(db: Db, a: string, b: string, exceptUnionId?: string) {
  const samePair = or(
    and(eq(unions.partner1Id, a), eq(unions.partner2Id, b)),
    and(eq(unions.partner1Id, b), eq(unions.partner2Id, a)),
  );
  const where = exceptUnionId ? and(samePair, ne(unions.id, exceptUnionId)) : samePair;
  const existing = await db.select({ id: unions.id }).from(unions).where(where).get();
  if (existing) throw conflict('Hai người này đã có quan hệ hôn nhân');
}

export async function childIdsOf(db: Db, unionId: string): Promise<string[]> {
  const rows = await db
    .select({ childId: unionChildren.childId })
    .from(unionChildren)
    .where(eq(unionChildren.unionId, unionId))
    .all();
  return rows.map((r) => r.childId);
}

/** Người làm cha/mẹ không được là chính con mình hay con cháu của con mình. */
export async function assertNotDescendantOfChildren(db: Db, partnerId: string, childIds: string[]) {
  for (const childId of childIds) {
    if (await findSelfOrDescendant(db, childId, [partnerId])) {
      throw badRequest('Không thể làm cha/mẹ của chính mình hoặc của tổ tiên mình');
    }
  }
}

export async function createUnion(db: Db, actor: string, input: UnionCreateFields): Promise<MutationResult<Union>> {
  const { partner1Id, partner2Id } = input;
  if (partner1Id === partner2Id) throw badRequest('Không thể kết hôn với chính mình');
  await requirePerson(db, partner1Id, 'người thứ nhất');
  if (partner2Id) {
    await requirePerson(db, partner2Id, 'người thứ hai');
    await assertNoDuplicatePair(db, partner1Id, partner2Id);
  }
  const now = Date.now();
  const union: Union = {
    id: crypto.randomUUID(),
    partner1Id,
    partner2Id,
    partner1Rank: input.partner1Rank ?? (partner2Id ? await nextRank(db, partner1Id) : null),
    partner2Rank: partner2Id ? (input.partner2Rank ?? (await nextRank(db, partner2Id))) : null,
    status: input.status,
    startDate: input.startDate,
    notes: input.notes,
    createdAt: now,
    updatedAt: now,
  };
  const { version, changes } = await commit(
    db,
    actor,
    [db.insert(unions).values(union)],
    [{ entity: 'union', entityId: union.id, action: 'create', after: union }],
  );
  return { version, data: union, changes };
}

export async function updateUnion(
  db: Db,
  actor: string,
  id: string,
  patch: UnionUpdateFields,
): Promise<MutationResult<Union>> {
  const before = await getUnion(db, id);
  const after: Union = { ...before, ...patch, updatedAt: Date.now() };

  if (patch.partner2Id !== undefined && patch.partner2Id !== before.partner2Id) {
    if (patch.partner2Id === null) {
      after.partner2Rank = null;
      if (patch.partner1Rank === undefined) after.partner1Rank = null;
    } else {
      if (patch.partner2Id === before.partner1Id) throw badRequest('Không thể kết hôn với chính mình');
      await requirePerson(db, patch.partner2Id, 'người thứ hai');
      await assertNoDuplicatePair(db, before.partner1Id, patch.partner2Id, id);
      await assertNotDescendantOfChildren(db, patch.partner2Id, await childIdsOf(db, id));
      if (patch.partner2Rank === undefined) after.partner2Rank = await nextRank(db, patch.partner2Id);
      // Cặp "chỉ có một người" nay đủ hai người: xếp thứ tự hôn nhân cho người thứ nhất
      if (before.partner2Id === null && after.partner1Rank === null && patch.partner1Rank === undefined) {
        after.partner1Rank = await nextRank(db, before.partner1Id);
      }
    }
  }
  if (after.partner2Id === null) after.partner2Rank = null;

  const { version, changes } = await commit(
    db,
    actor,
    [db.update(unions).set(after).where(eq(unions.id, id))],
    [{ entity: 'union', entityId: id, action: 'update', before, after }],
  );
  return { version, data: after, changes };
}

/** Xóa quan hệ hôn nhân; các con của cặp này không còn gắn với cặp này nữa (người vẫn giữ nguyên). */
export async function deleteUnion(db: Db, actor: string, id: string): Promise<MutationResult<{ id: string }>> {
  const union = await getUnion(db, id);
  const links = await db.select().from(unionChildren).where(eq(unionChildren.unionId, id)).all();
  const audits: AuditInput[] = links.map((link) => ({
    entity: 'union_child',
    entityId: `${id}/${link.childId}`,
    action: 'delete',
    before: link,
  }));
  audits.push({ entity: 'union', entityId: id, action: 'delete', before: union });
  const { version, changes } = await commit(
    db,
    actor,
    [db.delete(unionChildren).where(eq(unionChildren.unionId, id)), db.delete(unions).where(eq(unions.id, id))],
    audits,
  );
  return { version, data: { id }, changes };
}

export async function assertSingleBiologicalParents(db: Db, childId: string, unionId: string) {
  const other = await db
    .select({ unionId: unionChildren.unionId })
    .from(unionChildren)
    .where(
      and(
        eq(unionChildren.childId, childId),
        eq(unionChildren.kind, 'biological'),
        ne(unionChildren.unionId, unionId),
      ),
    )
    .get();
  if (other) throw conflict('Người này đã có cha mẹ ruột');
}

export async function getChildLink(db: Db, unionId: string, childId: string): Promise<UnionChild | undefined> {
  return db
    .select()
    .from(unionChildren)
    .where(and(eq(unionChildren.unionId, unionId), eq(unionChildren.childId, childId)))
    .get();
}

export async function addChild(
  db: Db,
  actor: string,
  unionId: string,
  input: ChildLinkFields,
): Promise<MutationResult<UnionChild>> {
  const union = await getUnion(db, unionId);
  const { childId } = input;
  await requirePerson(db, childId, 'người con');
  const partners = [union.partner1Id, union.partner2Id].filter((p): p is string => p !== null);
  if (partners.includes(childId)) throw badRequest('Không thể làm con của chính mình');
  if (await findSelfOrDescendant(db, childId, partners)) {
    throw badRequest('Không thể làm con của chính con cháu mình');
  }
  if (await getChildLink(db, unionId, childId)) throw conflict('Người này đã là con của cặp này');
  if (input.kind === 'biological') await assertSingleBiologicalParents(db, childId, unionId);

  let birthOrder = input.birthOrder ?? null;
  if (birthOrder === null) {
    const row = await db
      .select({ m: max(unionChildren.birthOrder) })
      .from(unionChildren)
      .where(eq(unionChildren.unionId, unionId))
      .get();
    birthOrder = (row?.m ?? 0) + 1;
  }

  const link: UnionChild = { unionId, childId, kind: input.kind, birthOrder };
  const { version, changes } = await commit(
    db,
    actor,
    [db.insert(unionChildren).values(link)],
    [{ entity: 'union_child', entityId: `${unionId}/${childId}`, action: 'create', after: link }],
  );
  return { version, data: link, changes };
}

export async function updateChild(
  db: Db,
  actor: string,
  unionId: string,
  childId: string,
  patch: { kind?: ChildKind; birthOrder?: number | null },
): Promise<MutationResult<UnionChild>> {
  const before = await getChildLink(db, unionId, childId);
  if (!before) throw notFound('liên kết cha mẹ – con này');
  const after: UnionChild = { ...before, ...patch };
  if (after.kind === 'biological' && before.kind !== 'biological') {
    await assertSingleBiologicalParents(db, childId, unionId);
  }
  const { version, changes } = await commit(
    db,
    actor,
    [
      db
        .update(unionChildren)
        .set(after)
        .where(and(eq(unionChildren.unionId, unionId), eq(unionChildren.childId, childId))),
    ],
    [{ entity: 'union_child', entityId: `${unionId}/${childId}`, action: 'update', before, after }],
  );
  return { version, data: after, changes };
}

export async function removeChild(
  db: Db,
  actor: string,
  unionId: string,
  childId: string,
): Promise<MutationResult<{ unionId: string; childId: string }>> {
  const before = await getChildLink(db, unionId, childId);
  if (!before) throw notFound('liên kết cha mẹ – con này');
  const { version, changes } = await commit(
    db,
    actor,
    [db.delete(unionChildren).where(and(eq(unionChildren.unionId, unionId), eq(unionChildren.childId, childId)))],
    [{ entity: 'union_child', entityId: `${unionId}/${childId}`, action: 'delete', before }],
  );
  return { version, data: { unionId, childId }, changes };
}
