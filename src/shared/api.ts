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

// ---------- Tài khoản ----------

export const roleSchema = z.enum(['admin', 'viewer']);
export type Role = z.infer<typeof roleSchema>;

export const USERNAME_MIN_LENGTH = 3;
export const USERNAME_MAX_LENGTH = 30;
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

/** Tên đăng nhập: lưu chữ thường; giống quy tắc mặc định của plugin username trong Better Auth. */
export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(USERNAME_MIN_LENGTH, `Tên đăng nhập cần ít nhất ${USERNAME_MIN_LENGTH} ký tự`)
  .max(USERNAME_MAX_LENGTH, `Tên đăng nhập tối đa ${USERNAME_MAX_LENGTH} ký tự`)
  .regex(/^[a-z0-9_.]+$/, 'Tên đăng nhập chỉ gồm chữ cái không dấu, chữ số, dấu chấm (.) và dấu gạch dưới (_)');

export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH, `Mật khẩu cần ít nhất ${PASSWORD_MIN_LENGTH} ký tự`)
  .max(PASSWORD_MAX_LENGTH, `Mật khẩu dài quá (tối đa ${PASSWORD_MAX_LENGTH} ký tự)`);

const displayNameSchema = z.string().trim().max(100, 'Tên hiển thị tối đa 100 ký tự');

/** Admin tạo tài khoản. Không nhập tên hiển thị thì dùng tên đăng nhập. */
export const userCreateSchema = z
  .strictObject({
    username: usernameSchema,
    name: displayNameSchema.optional(),
    password: passwordSchema,
    role: roleSchema.default('viewer'),
  })
  .transform((v) => ({ ...v, name: v.name || v.username }));
export type UserCreate = z.input<typeof userCreateSchema>;

/** Đổi quyền hoặc tên hiển thị (gửi trường nào đổi trường đó). */
export const userUpdateSchema = z.strictObject({
  role: roleSchema.optional(),
  name: displayNameSchema.min(1, 'Cần nhập tên hiển thị').optional(),
});

/** Admin đặt lại mật khẩu cho người khác. */
export const passwordResetSchema = z.strictObject({ password: passwordSchema });

export interface UserAccount {
  /** Tên đăng nhập, chữ thường. */
  username: string;
  /** Tên hiển thị. */
  name: string;
  role: Role;
  createdAt: number;
}

export interface UserList {
  /** Admin gốc (khai báo bằng secret ADMIN_USERNAME), luôn có quyền admin, không có trong `users`. */
  ownerUsername: string | null;
  users: UserAccount[];
}

/** Người đang đăng nhập (GET /api/me). */
export interface MeResponse {
  user: {
    username: string;
    name: string;
    role: Role;
    /** Admin gốc: mật khẩu là secret ADMIN_PASSWORD, không đổi trong app. */
    owner: boolean;
  } | null;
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

/** File JSON chứa toàn bộ gia phả (GET /api/export.json). Mô tả định dạng: docs/design.md §9. */
export interface GiaphaExport extends TreeData {
  format: 'giapha-export';
  formatVersion: 1;
  /** Thời điểm xuất (ISO 8601, UTC). */
  exportedAt: string;
}

/** GET /api/health: kiểm tra nhanh sau khi triển khai (không cần đăng nhập). */
export interface HealthResponse {
  /** Sẵn sàng dùng: database đã tạo bảng và đã khai báo đủ secret. */
  ok: boolean;
  /** not-migrated: chưa chạy migration (npm run db:migrate:remote). */
  database: 'ok' | 'not-migrated' | 'error';
  /** Tên các secret còn thiếu (wrangler secret put …). */
  missingSecrets: string[];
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
  /** `invite`: mục cũ từ thời đăng nhập Google (mời bằng email). */
  entity: 'person' | 'union' | 'union_child' | 'settings' | 'user' | 'invite';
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
