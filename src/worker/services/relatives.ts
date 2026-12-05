import { and, eq, isNull, max, or } from 'drizzle-orm';
import type { MutationResult, RelativeCreateParsed, RelativeResult } from '../../shared/api';
import type { ChildKind, Person, Union } from '../../shared/types';
import type { Db } from '../db/client';
import { persons, unionChildren, unions } from '../db/schema';
import { badRequest, conflict } from '../errors';
import { commit, type AuditInput, type Statement } from './commit';
import { findSelfOrDescendant } from './graph';
import { getPerson } from './persons';
import {
  assertNoDuplicatePair,
  assertNotDescendantOfChildren,
  assertSingleBiologicalParents,
  childIdsOf,
  getChildLink,
  getUnion,
  nextRank,
  requirePerson,
} from './unions';

/** Cặp hôn nhân của a và b; b = null là cặp chỉ có a (không rõ người kia). */
async function findPairUnion(db: Db, a: string, b: string | null): Promise<Union | undefined> {
  const where =
    b === null
      ? and(eq(unions.partner1Id, a), isNull(unions.partner2Id))
      : or(and(eq(unions.partner1Id, a), eq(unions.partner2Id, b)), and(eq(unions.partner1Id, b), eq(unions.partner2Id, a)));
  return db.select().from(unions).where(where).get();
}

async function nextBirthOrder(db: Db, unionId: string): Promise<number> {
  const row = await db
    .select({ m: max(unionChildren.birthOrder) })
    .from(unionChildren)
    .where(eq(unionChildren.unionId, unionId))
    .get();
  return (row?.m ?? 0) + 1;
}

/** Gom các câu lệnh và nhật ký của một thao tác để ghi trong cùng một batch. */
class Plan {
  readonly statements: Statement[] = [];
  readonly audits: AuditInput[] = [];
  readonly now = Date.now();
  private readonly db: Db;

  constructor(db: Db) {
    this.db = db;
  }

  insertPerson(person: Person) {
    this.statements.push(this.db.insert(persons).values(person));
    this.audits.push({ entity: 'person', entityId: person.id, action: 'create', after: person });
  }

  insertUnion(fields: Omit<Union, 'id' | 'createdAt' | 'updatedAt' | 'startDate' | 'notes'>): Union {
    const union: Union = {
      id: crypto.randomUUID(),
      ...fields,
      startDate: null,
      notes: null,
      createdAt: this.now,
      updatedAt: this.now,
    };
    this.statements.push(this.db.insert(unions).values(union));
    this.audits.push({ entity: 'union', entityId: union.id, action: 'create', after: union });
    return union;
  }

  updateUnion(before: Union, patch: Partial<Union>) {
    const after: Union = { ...before, ...patch, updatedAt: this.now };
    this.statements.push(this.db.update(unions).set(after).where(eq(unions.id, before.id)));
    this.audits.push({ entity: 'union', entityId: before.id, action: 'update', before, after });
  }

  deleteUnion(union: Union) {
    this.statements.push(this.db.delete(unions).where(eq(unions.id, union.id)));
    this.audits.push({ entity: 'union', entityId: union.id, action: 'delete', before: union });
  }

  link(unionId: string, childId: string, kind: ChildKind, birthOrder: number) {
    const link = { unionId, childId, kind, birthOrder };
    this.statements.push(this.db.insert(unionChildren).values(link));
    this.audits.push({ entity: 'union_child', entityId: `${unionId}/${childId}`, action: 'create', after: link });
  }

  unlink(link: { unionId: string; childId: string; kind: ChildKind; birthOrder: number | null }) {
    this.statements.push(
      this.db
        .delete(unionChildren)
        .where(and(eq(unionChildren.unionId, link.unionId), eq(unionChildren.childId, link.childId))),
    );
    this.audits.push({ entity: 'union_child', entityId: `${link.unionId}/${link.childId}`, action: 'delete', before: link });
  }
}

/**
 * Thêm vợ/chồng, con hoặc cha/mẹ cho một người, trong một lần ghi. Người thân có
 * thể là người mới (tạo luôn) hoặc người đã có trong gia phả (chỉ nối quan hệ).
 */
export async function addRelative(
  db: Db,
  actor: string,
  input: RelativeCreateParsed,
): Promise<MutationResult<RelativeResult>> {
  const anchor = await getPerson(db, input.of);
  const plan = new Plan(db);

  let relative: Person;
  const isNew = input.person !== undefined;
  if (input.person) {
    relative = { id: crypto.randomUUID(), ...input.person, createdAt: plan.now, updatedAt: plan.now };
    plan.insertPerson(relative);
  } else {
    const id = input.personId!;
    if (id === anchor.id) throw badRequest('Không thể chọn chính người này');
    await requirePerson(db, id, 'người được chọn');
    relative = await getPerson(db, id);
  }
  /** Thứ tự hôn nhân của người thân trong một cặp mới. */
  const relativeRank = async () => (isNew ? 1 : nextRank(db, relative.id));

  let unionId: string;
  switch (input.relation) {
    case 'spouse': {
      if (!isNew) await assertNoDuplicatePair(db, anchor.id, relative.id);
      if (input.unionId) {
        const open = await getUnion(db, input.unionId);
        if (open.partner1Id !== anchor.id || open.partner2Id !== null) {
          throw badRequest('Cặp này không phải cặp chỉ có một mình người này');
        }
        if (!isNew) await assertNotDescendantOfChildren(db, relative.id, await childIdsOf(db, open.id));
        plan.updateUnion(open, {
          partner1Rank: input.rank ?? open.partner1Rank ?? (await nextRank(db, anchor.id)),
          partner2Id: relative.id,
          partner2Rank: await relativeRank(),
          status: input.status,
        });
        unionId = open.id;
        break;
      }
      unionId = plan.insertUnion({
        partner1Id: anchor.id,
        partner2Id: relative.id,
        partner1Rank: input.rank ?? (await nextRank(db, anchor.id)),
        partner2Rank: await relativeRank(),
        status: input.status,
      }).id;
      break;
    }

    case 'child': {
      const other = input.otherParentId;
      if (other !== null) {
        if (other === anchor.id) throw badRequest('Cha và mẹ phải là hai người khác nhau');
        if (other === relative.id) throw badRequest('Không thể làm con của chính mình');
        await requirePerson(db, other, 'cha/mẹ còn lại');
      }
      let union = await findPairUnion(db, anchor.id, other);
      if (!isNew) {
        const parents = other === null ? [anchor.id] : [anchor.id, other];
        if (await findSelfOrDescendant(db, relative.id, parents)) {
          throw badRequest('Không thể làm con của chính con cháu mình');
        }
        if (union && (await getChildLink(db, union.id, relative.id))) {
          throw conflict('Người này đã là con của cặp này');
        }
        if (input.kind === 'biological') await assertSingleBiologicalParents(db, relative.id, union?.id ?? '');
      }
      const birthOrder = input.birthOrder ?? (union ? await nextBirthOrder(db, union.id) : 1);
      union ??= plan.insertUnion({
        partner1Id: anchor.id,
        partner2Id: other,
        partner1Rank: other === null ? null : await nextRank(db, anchor.id),
        partner2Rank: other === null ? null : await nextRank(db, other),
        status: other === null ? 'unknown' : 'married',
      });
      plan.link(union.id, relative.id, input.kind, birthOrder);
      unionId = union.id;
      break;
    }

    case 'parent': {
      const { kind } = input;
      if (!isNew && (await findSelfOrDescendant(db, anchor.id, [relative.id]))) {
        throw badRequest('Không thể làm cha/mẹ của chính mình hoặc của con cháu mình');
      }
      const parentLinks = await db
        .select()
        .from(unionChildren)
        .where(and(eq(unionChildren.childId, anchor.id), eq(unionChildren.kind, kind)))
        .all();
      const parentUnions: Union[] = [];
      for (const l of parentLinks) {
        const u = await db.select().from(unions).where(eq(unions.id, l.unionId)).get();
        if (u) parentUnions.push(u);
      }
      if (parentUnions.some((u) => u.partner1Id === relative.id || u.partner2Id === relative.id)) {
        throw conflict('Người này đã là cha/mẹ của người này');
      }

      // Đã biết một bên cha/mẹ: thêm bên còn lại vào cặp đó.
      const open = parentUnions.find((u) => u.partner2Id === null);
      if (open) {
        const pair = isNew ? undefined : await findPairUnion(db, open.partner1Id, relative.id);
        if (pair) {
          // Hai người vốn đã là vợ chồng: chuyển người con sang cặp đó.
          if (await getChildLink(db, pair.id, anchor.id)) throw conflict('Người này đã là con của cặp này');
          const oldLink = parentLinks.find((l) => l.unionId === open.id)!;
          plan.unlink(oldLink);
          plan.link(pair.id, anchor.id, kind, await nextBirthOrder(db, pair.id));
          const siblings = (await childIdsOf(db, open.id)).filter((id) => id !== anchor.id);
          if (siblings.length === 0) plan.deleteUnion(open);
          unionId = pair.id;
        } else {
          if (!isNew) await assertNotDescendantOfChildren(db, relative.id, await childIdsOf(db, open.id));
          plan.updateUnion(open, {
            partner1Rank: open.partner1Rank ?? (await nextRank(db, open.partner1Id)),
            partner2Id: relative.id,
            partner2Rank: await relativeRank(),
          });
          unionId = open.id;
        }
        break;
      }

      if (kind === 'biological' && parentUnions.length > 0) throw conflict('Người này đã có đủ cha mẹ ruột');

      // Chưa có: nối vào cặp "chỉ có người này" sẵn có, hoặc tạo cặp mới.
      const single = isNew ? undefined : await findPairUnion(db, relative.id, null);
      if (single) {
        if (await getChildLink(db, single.id, anchor.id)) throw conflict('Người này đã là con của người kia');
        plan.link(single.id, anchor.id, kind, await nextBirthOrder(db, single.id));
        unionId = single.id;
      } else {
        const union = plan.insertUnion({
          partner1Id: relative.id,
          partner2Id: null,
          partner1Rank: null,
          partner2Rank: null,
          status: 'unknown',
        });
        plan.link(union.id, anchor.id, kind, 1);
        unionId = union.id;
      }
      break;
    }
  }

  const { version, changes } = await commit(db, actor, plan.statements, plan.audits);
  return { version, data: { person: relative, unionId }, changes };
}
