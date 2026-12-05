import { eq, or } from 'drizzle-orm';
import type { MutationResult } from '../../shared/api';
import type { FlexDate } from '../../shared/flexdate';
import type { Gender, Living, Person } from '../../shared/types';
import type { Db } from '../db/client';
import { persons, settings, unionChildren, unions } from '../db/schema';
import { badRequest, notFound } from '../errors';
import { commit, type AuditInput, type Statement } from './commit';
import { loadSettings } from './settings';

export interface PersonFields {
  fullName: string;
  commonName: string | null;
  otherNames: string | null;
  gender: Gender;
  living: Living;
  birth: FlexDate | null;
  death: FlexDate | null;
  burialPlace: string | null;
  notes: string | null;
}

function checkConsistency(p: Pick<PersonFields, 'living' | 'death'>) {
  if (p.living === 'alive' && p.death) throw badRequest('Người còn sống thì không có ngày mất');
}

export async function getPerson(db: Db, id: string): Promise<Person> {
  const person = await db.select().from(persons).where(eq(persons.id, id)).get();
  if (!person) throw notFound('người này');
  return person;
}

export async function createPerson(db: Db, actor: string, input: PersonFields): Promise<MutationResult<Person>> {
  checkConsistency(input);
  const now = Date.now();
  const person: Person = { id: crypto.randomUUID(), ...input, createdAt: now, updatedAt: now };
  const { version, changes } = await commit(
    db,
    actor,
    [db.insert(persons).values(person)],
    [{ entity: 'person', entityId: person.id, action: 'create', after: person }],
  );
  return { version, data: person, changes };
}

export async function updatePerson(
  db: Db,
  actor: string,
  id: string,
  patch: Partial<PersonFields>,
): Promise<MutationResult<Person>> {
  const before = await getPerson(db, id);
  const after: Person = { ...before, ...patch, updatedAt: Date.now() };
  checkConsistency(after);
  const { version, changes } = await commit(
    db,
    actor,
    [db.update(persons).set(after).where(eq(persons.id, id))],
    [{ entity: 'person', entityId: id, action: 'update', before, after }],
  );
  return { version, data: after, changes };
}

/**
 * Xóa một người cùng các liên kết:
 * - Hôn nhân còn người kia: giữ lại (để con vẫn gắn với cha/mẹ còn lại), chỉ bỏ người bị xóa;
 *   cặp chỉ còn một người thì không còn thứ tự hôn nhân.
 * - Hôn nhân không còn ai: xóa luôn, các con của cặp đó không còn gắn với cặp này.
 * - Bỏ liên kết "là con của" của người bị xóa.
 * - Nếu người bị xóa là thủy tổ: bỏ chọn thủy tổ.
 */
export async function deletePerson(db: Db, actor: string, id: string): Promise<MutationResult<{ id: string }>> {
  const person = await getPerson(db, id);
  const [ownUnions, ownChildLinks] = await db.batch([
    db
      .select()
      .from(unions)
      .where(or(eq(unions.partner1Id, id), eq(unions.partner2Id, id))),
    db.select().from(unionChildren).where(eq(unionChildren.childId, id)),
  ]);

  const statements: Statement[] = [];
  const audits: AuditInput[] = [];
  const now = Date.now();

  for (const u of ownUnions) {
    const other = u.partner1Id === id ? u.partner2Id : u.partner1Id;
    if (other) {
      const after =
        u.partner1Id === id
          ? { ...u, partner1Id: other, partner1Rank: null, partner2Id: null, partner2Rank: null }
          : { ...u, partner1Rank: null, partner2Id: null, partner2Rank: null };
      const updated = { ...after, updatedAt: now };
      statements.push(db.update(unions).set(updated).where(eq(unions.id, u.id)));
      audits.push({ entity: 'union', entityId: u.id, action: 'update', before: u, after: updated });
    } else {
      const links = await db.select().from(unionChildren).where(eq(unionChildren.unionId, u.id)).all();
      for (const link of links) {
        audits.push({ entity: 'union_child', entityId: `${u.id}/${link.childId}`, action: 'delete', before: link });
      }
      statements.push(db.delete(unionChildren).where(eq(unionChildren.unionId, u.id)));
      statements.push(db.delete(unions).where(eq(unions.id, u.id)));
      audits.push({ entity: 'union', entityId: u.id, action: 'delete', before: u });
    }
  }

  for (const link of ownChildLinks) {
    audits.push({ entity: 'union_child', entityId: `${link.unionId}/${id}`, action: 'delete', before: link });
  }
  statements.push(db.delete(unionChildren).where(eq(unionChildren.childId, id)));

  const currentSettings = await loadSettings(db);
  if (currentSettings.rootPersonId === id) {
    statements.push(db.delete(settings).where(eq(settings.key, 'rootPersonId')));
    audits.push({
      entity: 'settings',
      entityId: 'settings',
      action: 'update',
      before: currentSettings,
      after: { ...currentSettings, rootPersonId: null },
    });
  }

  statements.push(db.delete(persons).where(eq(persons.id, id)));
  audits.push({ entity: 'person', entityId: id, action: 'delete', before: person });

  const { version, changes } = await commit(db, actor, statements, audits);
  return { version, data: { id }, changes };
}
