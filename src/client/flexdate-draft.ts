import { flexDateSchema, type FlexDate } from '../shared/flexdate';

/** Trạng thái ô nhập ngày linh hoạt: giữ nguyên chuỗi người dùng gõ. */
export interface FlexDateDraft {
  cal: FlexDate['cal'];
  d: string;
  m: string;
  y: string;
  leap: boolean;
  qual: NonNullable<FlexDate['qual']>;
}

export const emptyDraft = (cal: FlexDate['cal'] = 'solar'): FlexDateDraft => ({
  cal,
  d: '',
  m: '',
  y: '',
  leap: false,
  qual: 'exact',
});

export function draftFromFlex(fd: FlexDate | null | undefined, defaultCal: FlexDate['cal'] = 'solar'): FlexDateDraft {
  if (!fd) return emptyDraft(defaultCal);
  return {
    cal: fd.cal,
    d: fd.d?.toString() ?? '',
    m: fd.m?.toString() ?? '',
    y: fd.y?.toString() ?? '',
    leap: fd.leap ?? false,
    qual: fd.qual ?? 'exact',
  };
}

export function isEmptyDraft(draft: FlexDateDraft): boolean {
  return !draft.d.trim() && !draft.m.trim() && !draft.y.trim();
}

export type ParsedDraft = { ok: true; value: FlexDate | null } | { ok: false; error: string };

/** Đổi chuỗi người dùng gõ thành FlexDate (null nếu bỏ trống cả ba ô), kèm lỗi tiếng Việt. */
export function parseDraft(draft: FlexDateDraft): ParsedDraft {
  if (isEmptyDraft(draft)) return { ok: true, value: null };
  const fields = { d: draft.d.trim(), m: draft.m.trim(), y: draft.y.trim() };
  const fd: FlexDate = { cal: draft.cal };
  for (const key of ['d', 'm', 'y'] as const) {
    const text = fields[key];
    if (!text) continue;
    if (!/^\d+$/.test(text)) return { ok: false, error: 'Ngày, tháng, năm chỉ gồm chữ số' };
    fd[key] = Number(text);
  }
  if (draft.cal === 'lunar' && draft.leap) fd.leap = true;
  if (draft.qual !== 'exact') fd.qual = draft.qual;
  const parsed = flexDateSchema.safeParse(fd);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? 'Ngày không hợp lệ' };
  return { ok: true, value: parsed.data };
}
