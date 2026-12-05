import { personCreateSchema, type PersonCreate } from '../shared/api';
import type { Gender, Living, Person } from '../shared/types';
import { draftFromFlex, parseDraft, type FlexDateDraft } from './flexdate-draft';

/** Trạng thái form người: giữ nguyên chuỗi người dùng gõ. */
export interface PersonDraft {
  fullName: string;
  commonName: string;
  otherNames: string;
  gender: Gender;
  living: Living;
  birth: FlexDateDraft;
  death: FlexDateDraft;
  burialPlace: string;
  notes: string;
}

export type PersonErrors = Partial<Record<'fullName' | 'birth' | 'death' | 'form', string>>;

export function personDraft(p: Partial<Person> = {}): PersonDraft {
  return {
    fullName: p.fullName ?? '',
    commonName: p.commonName ?? '',
    otherNames: p.otherNames ?? '',
    gender: p.gender ?? 'unknown',
    living: p.living ?? 'unknown',
    birth: draftFromFlex(p.birth, 'solar'),
    // Gia phả thường ghi ngày mất theo âm lịch
    death: draftFromFlex(p.death, 'lunar'),
    burialPlace: p.burialPlace ?? '',
    notes: p.notes ?? '',
  };
}

/** Kiểm tra và đổi form thành dữ liệu gửi lên API. Người còn sống thì bỏ ngày mất, nơi an táng. */
export function buildPerson(draft: PersonDraft): { ok: true; value: PersonCreate } | { ok: false; errors: PersonErrors } {
  const errors: PersonErrors = {};
  const birth = parseDraft(draft.birth);
  if (!birth.ok) errors.birth = birth.error;
  const alive = draft.living === 'alive';
  const death = alive ? ({ ok: true, value: null } as const) : parseDraft(draft.death);
  if (!death.ok) errors.death = death.error;
  if (!draft.fullName.trim()) errors.fullName = 'Cần nhập họ tên';
  if (!birth.ok || !death.ok || errors.fullName) return { ok: false, errors };

  const value: PersonCreate = {
    fullName: draft.fullName,
    commonName: draft.commonName,
    otherNames: draft.otherNames,
    gender: draft.gender,
    // Có ngày mất mà chưa chọn tình trạng thì hiểu là đã mất
    living: draft.living === 'unknown' && death.value ? 'deceased' : draft.living,
    birth: birth.value,
    death: death.value,
    burialPlace: alive ? null : draft.burialPlace,
    notes: draft.notes,
  };
  const parsed = personCreateSchema.safeParse(value);
  if (!parsed.success) return { ok: false, errors: { form: parsed.error.issues[0]?.message ?? 'Thông tin chưa hợp lệ' } };
  return { ok: true, value };
}
