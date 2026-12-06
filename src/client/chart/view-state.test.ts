import { describe, expect, it } from 'vitest';
import { buildClanModel } from './model';
import { sampleIndex } from '../../shared/test-data';
import { DEFAULT_CLAN_VIEW, openChecker, parseClanView, revealBox, withOverride } from './view-state';

describe('trạng thái xem phả đồ', () => {
  it('đọc dữ liệu đã lưu, bỏ qua dữ liệu hỏng', () => {
    expect(parseClanView(null)).toEqual(DEFAULT_CLAN_VIEW);
    expect(parseClanView('{không phải json')).toEqual(DEFAULT_CLAN_VIEW);
    expect(parseClanView('{"patrilineal":true,"base":"open","overrides":{"f:A":false,"f:B":"x"}}')).toEqual({
      patrilineal: true,
      base: 'open',
      overrides: { 'f:A': false },
    });
    expect(parseClanView('{"base":"lung tung"}').base).toBe('auto');
  });

  it('mở/thu gọn: ghi đè mặc định; mở tất cả, thu gọn tất cả', () => {
    const m = buildClanModel(sampleIndex(), { patrilineal: false })!;
    const d = m.home.get('D')!;
    expect(openChecker(m, 'auto', {})(d)).toBe(true);
    expect(openChecker(m, 'auto', { 'f:D': false })(d)).toBe(false);
    expect(openChecker(m, 'closed', {})(d)).toBe(false);
    expect(openChecker(m, 'closed', {})(m.root)).toBe(true);
    expect(openChecker(m, 'open', { 'f:D': false })(d)).toBe(false);
  });

  it('hiện một người đang nằm trong nhánh thu gọn', () => {
    const m = buildClanModel(sampleIndex(), { patrilineal: false })!;
    const overrides = revealBox(m, m.home.get('M')!, 'closed', {});
    expect(overrides).toEqual({ 'f:D': true, 'f:I': true });
    // Đã mở sẵn thì không ghi thêm
    expect(revealBox(m, m.home.get('M')!, 'open', {})).toEqual({});
  });

  it('nhánh vừa thao tác được giữ lại, không nhớ quá nhiều', () => {
    let o: Record<string, boolean> = Object.fromEntries(Array.from({ length: 3000 }, (_, i) => [`k${i}`, true]));
    o = withOverride(o, 'k3000', true);
    o = withOverride(o, 'k100', false);
    const keys = Object.keys(o);
    expect(keys).toHaveLength(3000);
    expect(keys.at(-1)).toBe('k100');
    expect(o.k0).toBeUndefined();
  });
});
