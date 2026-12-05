import { eq, sql } from 'drizzle-orm';
import type { BatchItem } from 'drizzle-orm/batch';
import type { Settings, TreeChanges } from '../../shared/api';
import { emptyChanges } from '../../shared/tree-changes';
import type { Person, Union, UnionChild } from '../../shared/types';
import type { Db } from '../db/client';
import { auditLog, meta } from '../db/schema';

export type Statement = BatchItem<'sqlite'>;

export interface AuditInput {
  entity: 'person' | 'union' | 'union_child' | 'settings' | 'invite';
  entityId: string;
  action: 'create' | 'update' | 'delete';
  before?: unknown;
  after?: unknown;
}

function auditStatements(db: Db, actor: string, audits: AuditInput[]): Statement[] {
  const at = Date.now();
  return audits.map((a) =>
    db.insert(auditLog).values({
      at,
      actor,
      entity: a.entity,
      entityId: a.entityId,
      action: a.action,
      before: a.before ?? null,
      after: a.after ?? null,
    }),
  );
}

/**
 * Các dòng dữ liệu đã đổi, suy ra từ nhật ký của thao tác. Nhật ký luôn ghi đủ
 * trạng thái sau khi đổi (after) hoặc trước khi xóa (before), nên đây cũng là
 * cách kiểm tra nhật ký đủ để khôi phục (test so với dữ liệu thật sau khi ghi).
 */
export function changesFromAudits(audits: AuditInput[]): TreeChanges {
  const persons = new Map<string, Person | null>();
  const unions = new Map<string, Union | null>();
  const children = new Map<string, { link: UnionChild; removed: boolean }>();
  let settings: Settings | undefined;

  for (const a of audits) {
    const removed = a.action === 'delete';
    switch (a.entity) {
      case 'person':
        persons.set(a.entityId, removed ? null : (a.after as Person));
        break;
      case 'union':
        unions.set(a.entityId, removed ? null : (a.after as Union));
        break;
      case 'union_child':
        children.set(a.entityId, { link: (removed ? a.before : a.after) as UnionChild, removed });
        break;
      case 'settings':
        settings = a.after as Settings;
        break;
      case 'invite':
        break;
    }
  }

  const changes = emptyChanges();
  for (const [id, p] of persons) {
    if (p) changes.persons.upsert.push(p);
    else changes.persons.remove.push(id);
  }
  for (const [id, u] of unions) {
    if (u) changes.unions.upsert.push(u);
    else changes.unions.remove.push(id);
  }
  for (const { link, removed } of children.values()) {
    if (removed) changes.children.remove.push({ unionId: link.unionId, childId: link.childId });
    else changes.children.upsert.push(link);
  }
  if (settings) changes.settings = settings;
  return changes;
}

export interface CommitResult {
  version: number;
  changes: TreeChanges;
}

/**
 * Ghi một thay đổi dữ liệu gia phả: các câu lệnh, nhật ký và tăng data_version
 * chạy trong cùng một batch (một transaction của D1). Trả về data_version mới
 * và các dòng đã đổi.
 */
export async function commit(
  db: Db,
  actor: string,
  statements: Statement[],
  audits: AuditInput[],
): Promise<CommitResult> {
  const bump = db
    .update(meta)
    .set({ dataVersion: sql`${meta.dataVersion} + 1` })
    .where(eq(meta.id, 1))
    .returning({ version: meta.dataVersion });
  // Câu tăng phiên bản đặt cuối cùng để trả về giá trị sau khi mọi thay đổi đã ghi.
  const batch: Statement[] = [...statements, ...auditStatements(db, actor, audits), bump];
  const results = await db.batch(batch as [Statement, ...Statement[]]);
  const [row] = results.at(-1) as { version: number }[];
  if (!row) throw new Error('Thiếu dòng meta: chưa chạy migration?');
  return { version: row.version, changes: changesFromAudits(audits) };
}

/**
 * Ghi thay đổi không thuộc dữ liệu gia phả (ví dụ lời mời): câu lệnh và nhật ký
 * trong cùng một batch, không tăng data_version.
 */
export async function commitWithoutVersion(
  db: Db,
  actor: string,
  statements: Statement[],
  audits: AuditInput[],
): Promise<void> {
  const batch: Statement[] = [...statements, ...auditStatements(db, actor, audits)];
  await db.batch(batch as [Statement, ...Statement[]]);
}

export async function currentVersion(db: Db): Promise<number> {
  const row = await db.select({ version: meta.dataVersion }).from(meta).where(eq(meta.id, 1)).get();
  return row?.version ?? 0;
}
