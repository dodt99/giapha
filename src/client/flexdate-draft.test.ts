import { describe, expect, it } from 'vitest';
import { draftFromFlex, emptyDraft, parseDraft } from './flexdate-draft';

describe('parseDraft', () => {
  it('bỏ trống cả ba ô là không có ngày', () => {
    expect(parseDraft({ ...emptyDraft('lunar'), leap: true, qual: 'about' })).toEqual({ ok: true, value: null });
  });

  it('chỉ giữ phần đã nhập', () => {
    expect(parseDraft({ ...emptyDraft('lunar'), d: '12', m: ' 3 ' })).toEqual({
      ok: true,
      value: { cal: 'lunar', m: 3, d: 12 },
    });
    expect(parseDraft({ ...emptyDraft(), y: '1850', qual: 'about' })).toEqual({
      ok: true,
      value: { cal: 'solar', y: 1850, qual: 'about' },
    });
  });

  it('tháng nhuận chỉ tính với âm lịch', () => {
    expect(parseDraft({ ...emptyDraft('solar'), m: '4', y: '2020', leap: true })).toEqual({
      ok: true,
      value: { cal: 'solar', m: 4, y: 2020 },
    });
    expect(parseDraft({ ...emptyDraft('lunar'), d: '1', m: '4', y: '2020', leap: true })).toEqual({
      ok: true,
      value: { cal: 'lunar', d: 1, m: 4, y: 2020, leap: true },
    });
  });

  it('báo lỗi tiếng Việt', () => {
    expect(parseDraft({ ...emptyDraft(), d: '31', m: '4', y: '2020' })).toEqual({
      ok: false,
      error: 'Tháng 4 không có ngày 31',
    });
    expect(parseDraft({ ...emptyDraft(), d: '5', y: '2020' })).toEqual({ ok: false, error: 'Có ngày thì phải có tháng' });
    expect(parseDraft({ ...emptyDraft(), y: '19a5' })).toEqual({ ok: false, error: 'Ngày, tháng, năm chỉ gồm chữ số' });
    expect(parseDraft({ ...emptyDraft(), m: '13' }).ok).toBe(false);
  });

  it('đi vòng FlexDate → ô nhập → FlexDate', () => {
    const fd = { cal: 'lunar' as const, y: 1944, m: 12, d: 30, leap: false, qual: 'before' as const };
    expect(parseDraft(draftFromFlex(fd))).toEqual({ ok: true, value: { cal: 'lunar', y: 1944, m: 12, d: 30, qual: 'before' } });
    expect(draftFromFlex(null, 'lunar')).toEqual(emptyDraft('lunar'));
  });
});
