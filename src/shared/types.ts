import { z } from 'zod';
import type { FlexDate } from './flexdate';

export const genderSchema = z.enum(['male', 'female', 'unknown']);
export type Gender = z.infer<typeof genderSchema>;

export const livingSchema = z.enum(['alive', 'deceased', 'unknown']);
export type Living = z.infer<typeof livingSchema>;

export const unionStatusSchema = z.enum(['married', 'divorced', 'widowed', 'unknown']);
export type UnionStatus = z.infer<typeof unionStatusSchema>;

/** Quan hệ cha mẹ – con: con ruột, con nuôi, con riêng (của vợ/chồng). */
export const childKindSchema = z.enum(['biological', 'adopted', 'step']);
export type ChildKind = z.infer<typeof childKindSchema>;

/** Một người trong gia phả. */
export interface Person {
  id: string;
  fullName: string;
  /** Tên thường gọi: "ông Cả", "cụ Đồ". */
  commonName: string | null;
  /** Tên húy, tên tự, thụy hiệu… */
  otherNames: string | null;
  gender: Gender;
  living: Living;
  birth: FlexDate | null;
  death: FlexDate | null;
  burialPlace: string | null;
  notes: string | null;
  createdAt: number;
  updatedAt: number;
}

/** Một cuộc hôn nhân (hoặc một cặp cha mẹ, có thể chỉ biết một bên). */
export interface Union {
  id: string;
  partner1Id: string;
  partner2Id: string | null;
  /** Cuộc hôn nhân thứ mấy của partner1 (1 = vợ/chồng cả). */
  partner1Rank: number | null;
  /** Cuộc hôn nhân thứ mấy của partner2. */
  partner2Rank: number | null;
  status: UnionStatus;
  startDate: FlexDate | null;
  notes: string | null;
  createdAt: number;
  updatedAt: number;
}

/** Con của một cặp hôn nhân. */
export interface UnionChild {
  unionId: string;
  childId: string;
  kind: ChildKind;
  /** Con thứ mấy. */
  birthOrder: number | null;
}
