import { sql } from 'drizzle-orm';
import { check, index, integer, primaryKey, sqliteTable, text } from 'drizzle-orm/sqlite-core';
import type { FlexDate } from '../../shared/flexdate';

const GENDERS = ['male', 'female', 'unknown'] as const;
const LIVING = ['alive', 'deceased', 'unknown'] as const;
const UNION_STATUS = ['married', 'divorced', 'widowed', 'unknown'] as const;
const CHILD_KINDS = ['biological', 'adopted', 'step'] as const;

export const persons = sqliteTable('persons', {
  id: text('id').primaryKey(),
  fullName: text('full_name').notNull(),
  commonName: text('common_name'),
  otherNames: text('other_names'),
  gender: text('gender', { enum: GENDERS }).notNull(),
  living: text('living', { enum: LIVING }).notNull(),
  birth: text('birth', { mode: 'json' }).$type<FlexDate>(),
  death: text('death', { mode: 'json' }).$type<FlexDate>(),
  burialPlace: text('burial_place'),
  notes: text('notes'),
  createdAt: integer('created_at').notNull(),
  updatedAt: integer('updated_at').notNull(),
});

export const unions = sqliteTable(
  'unions',
  {
    id: text('id').primaryKey(),
    partner1Id: text('partner1_id')
      .notNull()
      .references(() => persons.id),
    partner2Id: text('partner2_id').references(() => persons.id),
    partner1Rank: integer('partner1_rank'),
    partner2Rank: integer('partner2_rank'),
    status: text('status', { enum: UNION_STATUS }).notNull(),
    startDate: text('start_date', { mode: 'json' }).$type<FlexDate>(),
    notes: text('notes'),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
  },
  (t) => [
    index('unions_partner1_idx').on(t.partner1Id),
    index('unions_partner2_idx').on(t.partner2Id),
    check('unions_distinct_partners', sql`${t.partner1Id} <> ${t.partner2Id}`),
  ],
);

export const unionChildren = sqliteTable(
  'union_children',
  {
    unionId: text('union_id')
      .notNull()
      .references(() => unions.id),
    childId: text('child_id')
      .notNull()
      .references(() => persons.id),
    kind: text('kind', { enum: CHILD_KINDS }).notNull(),
    birthOrder: integer('birth_order'),
  },
  (t) => [primaryKey({ columns: [t.unionId, t.childId] }), index('union_children_child_idx').on(t.childId)],
);

/** Cài đặt chung dạng key → JSON. */
export const settings = sqliteTable('settings', {
  key: text('key').primaryKey(),
  value: text('value', { mode: 'json' }).notNull(),
});

/** Một dòng duy nhất (id = 1). data_version tăng sau mỗi lần ghi, dùng làm ETag. */
export const meta = sqliteTable(
  'meta',
  {
    id: integer('id').primaryKey(),
    dataVersion: integer('data_version').notNull(),
  },
  (t) => [check('meta_single_row', sql`${t.id} = 1`)],
);

export const auditLog = sqliteTable(
  'audit_log',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    at: integer('at').notNull(),
    actor: text('actor').notNull(),
    entity: text('entity', { enum: ['person', 'union', 'union_child', 'settings', 'invite'] }).notNull(),
    entityId: text('entity_id').notNull(),
    action: text('action', { enum: ['create', 'update', 'delete'] }).notNull(),
    before: text('before', { mode: 'json' }),
    after: text('after', { mode: 'json' }),
  },
  (t) => [index('audit_log_entity_idx').on(t.entity, t.entityId), index('audit_log_at_idx').on(t.at)],
);

/** Danh sách email được mời xem gia phả và vai trò của họ. */
export const invites = sqliteTable('invites', {
  /** Email viết thường. */
  email: text('email').primaryKey(),
  role: text('role', { enum: ['admin', 'viewer'] }).notNull(),
  invitedAt: integer('invited_at').notNull(),
  invitedBy: text('invited_by').notNull(),
});

/**
 * Link lịch iCal riêng của mỗi người dùng (/cal/<token>.ics). Mỗi email một
 * token; đổi link thì thay token, tắt link thì xóa dòng.
 */
export const calendarTokens = sqliteTable('calendar_tokens', {
  token: text('token').primaryKey(),
  /** Email viết thường của người dùng. */
  email: text('email').notNull().unique(),
  createdAt: integer('created_at').notNull(),
  /** Lần gần nhất ứng dụng lịch tải lịch (cập nhật tối đa mỗi giờ một lần). */
  lastUsedAt: integer('last_used_at'),
});

export * from './auth-schema';
