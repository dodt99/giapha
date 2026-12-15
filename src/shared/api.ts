/**
 * Dữ liệu trao đổi giữa giao diện và API: schema kiểm tra đầu vào (dùng chung
 * cho client và Worker) và kiểu dữ liệu trả về.
 */
import { z } from 'zod';
import './zod-vi';
import { DEFAULT_CUTOVER_YEAR } from './lunar';
import { flexDateSchema } from './flexdate';
import { DEFAULT_GIO_RULES } from './gio';
import {
  childKindSchema,
  genderSchema,
  livingSchema,
  unionStatusSchema,
  type Person,
  type Union,
  type UnionChild,
} from './types';

/** Chuỗi tùy chọn: bỏ khoảng trắng hai đầu, chuỗi rỗng coi như không có. */
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((v) => (v ? v : null));

const rank = z.number().int().min(1).max(99).nullish();

// ---------- Người ----------

const personFields = {
  fullName: z.string().trim().min(1, 'Cần nhập họ tên').max(200),
  commonName: optionalText(200),
  otherNames: optionalText(500),
  gender: genderSchema,
  living: livingSchema,
  birth: flexDateSchema.nullish().transform((v) => v ?? null),
  death: flexDateSchema.nullish().transform((v) => v ?? null),
  burialPlace: optionalText(500),
  notes: optionalText(20000),
};

const aliveWithoutDeath = (v: { living?: string; death?: unknown }) => !(v.living === 'alive' && v.death);
const aliveMessage = { message: 'Người còn sống thì không có ngày mất', path: ['death'] };

export const personCreateSchema = z.strictObject(personFields).refine(aliveWithoutDeath, aliveMessage);
export type PersonCreate = z.input<typeof personCreateSchema>;

/** Sửa người: chỉ gửi các trường cần đổi. */
export const personUpdateSchema = z
  .strictObject(personFields)
  .partial()
  .refine((v) => Object.keys(v).length > 0, 'Không có thông tin nào để sửa');
export type PersonUpdate = z.input<typeof personUpdateSchema>;

export { aliveWithoutDeath as isPersonConsistent };

// ---------- Hôn nhân ----------

export const unionCreateSchema = z.strictObject({
  partner1Id: z.string().min(1),
  partner2Id: z.string().min(1).nullish().transform((v) => v ?? null),
  /** Cuộc hôn nhân thứ mấy của từng bên; bỏ trống thì tự xếp sau cùng. */
  partner1Rank: rank,
  partner2Rank: rank,
  status: unionStatusSchema.default('married'),
  startDate: flexDateSchema.nullish().transform((v) => v ?? null),
  notes: optionalText(20000),
});
export type UnionCreate = z.input<typeof unionCreateSchema>;

export const unionUpdateSchema = z
  .strictObject({
    partner2Id: z.string().min(1).nullable(),
    partner1Rank: z.number().int().min(1).max(99).nullable(),
    partner2Rank: z.number().int().min(1).max(99).nullable(),
    status: unionStatusSchema,
    startDate: flexDateSchema.nullable(),
    notes: optionalText(20000),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, 'Không có thông tin nào để sửa');
export type UnionUpdate = z.input<typeof unionUpdateSchema>;

// ---------- Con ----------

export const childLinkSchema = z.strictObject({
  childId: z.string().min(1),
  kind: childKindSchema.default('biological'),
  /** Con thứ mấy; bỏ trống thì tự xếp sau cùng. */
  birthOrder: z.number().int().min(1).max(99).nullish(),
});
export type ChildLinkInput = z.input<typeof childLinkSchema>;

export const childLinkUpdateSchema = z
  .strictObject({
    kind: childKindSchema,
    birthOrder: z.number().int().min(1).max(99).nullable(),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, 'Không có thông tin nào để sửa');
export type ChildLinkUpdate = z.input<typeof childLinkUpdateSchema>;

// ---------- Thêm người thân (một thao tác) ----------

/** Người thân là người mới (`person`) hoặc người đã có trong gia phả (`personId`). */
const relativeTarget = {
  person: personCreateSchema.optional(),
  personId: z.string().min(1).optional(),
};

const exactlyOneTarget = (v: { person?: unknown; personId?: string }) =>
  (v.person === undefined) !== (v.personId === undefined);

export const relativeCreateSchema = z
  .discriminatedUnion('relation', [
    z.strictObject({
      relation: z.literal('spouse'),
      /** Người được thêm vợ/chồng. */
      of: z.string().min(1),
      ...relativeTarget,
      /** Cuộc hôn nhân thứ mấy của người `of`; bỏ trống thì xếp sau cùng. */
      rank,
      status: unionStatusSchema.default('married'),
      /**
       * Điền người thân vào một cặp "chỉ có người `of`" sẵn có (các con chưa rõ
       * mẹ/cha) thay vì tạo cặp mới.
       */
      unionId: z.string().min(1).optional(),
    }),
    z.strictObject({
      relation: z.literal('child'),
      /** Cha hoặc mẹ. */
      of: z.string().min(1),
      ...relativeTarget,
      /** Người kia (vợ/chồng của `of`); null nếu không rõ. */
      otherParentId: z.string().min(1).nullish().transform((v) => v ?? null),
      kind: childKindSchema.default('biological'),
      birthOrder: z.number().int().min(1).max(99).nullish(),
    }),
    z.strictObject({
      relation: z.literal('parent'),
      /** Người được thêm cha/mẹ. */
      of: z.string().min(1),
      ...relativeTarget,
      kind: z.enum(['biological', 'adopted']).default('biological'),
    }),
  ])
  .refine(exactlyOneTarget, { message: 'Cần nhập người mới hoặc chọn một người đã có', path: ['person'] });
export type RelativeCreate = z.input<typeof relativeCreateSchema>;
export type RelativeCreateParsed = z.output<typeof relativeCreateSchema>;

export interface RelativeResult {
  /** Người thân vừa thêm hoặc vừa nối. */
  person: Person;
  /** Cặp hôn nhân chứa liên kết vừa tạo. */
  unionId: string;
}

// ---------- Cài đặt ----------

export const gioRulesSchema = z.strictObject({
  leapMonth: z.enum(['regular', 'leap-if-exists']),
  missingDay30: z.enum(['last-day', 'next-day']),
});

export const settingsSchema = z.strictObject({
  /** Tên dòng họ, ví dụ "Họ Nguyễn Đình – làng X". */
  clanName: z.string().trim().max(200),
  /** Thủy tổ: gốc của phả đồ, đời 1. */
  rootPersonId: z.string().min(1).nullable(),
  gioRules: gioRulesSchema,
  /** Năm bắt đầu dùng âm lịch múi giờ 7 (1968 miền Bắc, 1976 miền Nam). */
  calendarCutoverYear: z.number().int().min(1900).max(2000),
});
export type Settings = z.infer<typeof settingsSchema>;

export const settingsUpdateSchema = settingsSchema
  .partial()
  .refine((v) => Object.keys(v).length > 0, 'Không có thông tin nào để sửa');
export type SettingsUpdate = z.input<typeof settingsUpdateSchema>;

export const DEFAULT_SETTINGS: Settings = {
  clanName: '',
  rootPersonId: null,
  gioRules: DEFAULT_GIO_RULES,
  calendarCutoverYear: DEFAULT_CUTOVER_YEAR,
};

// ---------- Người dùng và lời mời ----------

export const roleSchema = z.enum(['admin', 'viewer']);
export type Role = z.infer<typeof roleSchema>;

export const inviteCreateSchema = z.strictObject({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.email('Email không hợp lệ')),
  role: roleSchema.default('viewer'),
});
export type InviteCreate = z.input<typeof inviteCreateSchema>;

export const inviteUpdateSchema = z.strictObject({ role: roleSchema });

export interface Invite {
  email: string;
  role: Role;
  invitedAt: number;
  invitedBy: string;
}

export interface InviteList {
  /** Admin gốc (khai báo bằng biến môi trường ADMIN_EMAIL), luôn có quyền admin. */
  ownerEmail: string | null;
  invites: Invite[];
}

/** Người đang đăng nhập (GET /api/me). `role` null nghĩa là đã đăng nhập Google nhưng chưa được mời. */
export interface MeResponse {
  user: { email: string; name: string; image: string | null; role: Role | null } | null;
}

/** Link lịch ngày giỗ của người đang đăng nhập (/api/me/calendar-token). */
export interface CalendarLink {
  /** Phần riêng của đường dẫn /cal/<token>.ics. */
  token: string;
  createdAt: number;
  /** Lần gần nhất ứng dụng lịch tải lịch; null nếu chưa lần nào. */
  lastUsedAt: number | null;
}

export interface CalendarLinkResponse {
  calendar: CalendarLink | null;
}

// ---------- Kết quả trả về ----------

/** Toàn bộ dữ liệu gia phả (GET /api/tree). */
export interface TreeData {
  version: number;
  persons: Person[];
  unions: Union[];
  children: UnionChild[];
  settings: Settings;
}

/**
 * File JSON chứa toàn bộ gia phả: tải về từ trang Cài đặt và cũng là nội dung
 * mỗi bản sao lưu hằng tuần. Mô tả định dạng: docs/design.md §9.
 */
export interface GiaphaExport extends TreeData {
  format: 'giapha-export';
  formatVersion: 1;
  /** Thời điểm xuất (ISO 8601, UTC). */
  exportedAt: string;
}

/** Một bản sao lưu trong kho R2. */
export interface BackupInfo {
  /** Tên file, dùng để tải về: giapha-20261215T191700Z-v123.json */
  name: string;
  /** Thời điểm tạo (ISO 8601). */
  createdAt: string;
  /** data_version của dữ liệu trong bản này. */
  version: number;
  persons: number;
  /** Dung lượng (byte). */
  size: number;
  /** scheduled: tự động hằng tuần; manual: admin bấm "Sao lưu ngay". */
  reason: 'scheduled' | 'manual';
}

export interface BackupList {
  /** false: Worker chưa gắn kho R2 (binding BACKUPS), xem README. */
  enabled: boolean;
  /** Mới nhất trước. */
  backups: BackupInfo[];
  /** Dữ liệu hiện tại đã nằm trong bản sao lưu mới nhất (không có thay đổi nào sau đó). */
  upToDate: boolean;
  /** Số bản giữ lại; bản cũ hơn tự xóa. */
  keep: number;
}

export interface BackupRunResult {
  /** false: dữ liệu không đổi từ bản gần nhất nên không tạo bản mới. */
  created: boolean;
  backup: BackupInfo;
}

/** GET /api/health: kiểm tra nhanh sau khi triển khai (không cần đăng nhập). */
export interface HealthResponse {
  /** Sẵn sàng dùng: database đã tạo bảng và đã khai báo đủ secret. */
  ok: boolean;
  /** not-migrated: chưa chạy migration (npm run db:migrate:remote). */
  database: 'ok' | 'not-migrated' | 'error';
  /** Tên các secret còn thiếu (wrangler secret put …). */
  missingSecrets: string[];
  /** Đã gắn kho R2 cho sao lưu hằng tuần. */
  backups: boolean;
}

/** ETag của /api/tree theo phiên bản dữ liệu; giao diện gửi lại trong If-None-Match. */
export const treeEtag = (version: number): string => `"v${version}"`;

/**
 * Các dòng dữ liệu gia phả đã đổi sau một thao tác ghi. Giao diện áp vào bản
 * đã tải để khỏi tải lại toàn bộ cây (xem applyTreeChanges).
 */
export interface TreeChanges {
  persons: { upsert: Person[]; remove: string[] };
  unions: { upsert: Union[]; remove: string[] };
  children: { upsert: UnionChild[]; remove: { unionId: string; childId: string }[] };
  /** Cài đặt mới (nếu có đổi). */
  settings?: Settings;
}

/** Kết quả của một thao tác ghi: phiên bản dữ liệu mới, đối tượng vừa ghi và các thay đổi. */
export interface MutationResult<T> {
  version: number;
  data: T;
  changes: TreeChanges;
}

export interface AuditEntry {
  id: number;
  at: number;
  actor: string;
  entity: 'person' | 'union' | 'union_child' | 'settings' | 'invite';
  entityId: string;
  action: 'create' | 'update' | 'delete';
  before: unknown;
  after: unknown;
}

/** Lỗi trả về từ API. */
export interface ApiError {
  error: string;
  issues?: { path: string; message: string }[];
}
