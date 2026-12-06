import { describe, expect, it } from 'vitest';
import { returnPathWithFocus, safeReturnPath, withReturn } from './return-to';

describe('quay lại phả đồ', () => {
  it('chỉ nhận đường dẫn phả đồ trong app', () => {
    expect(safeReturnPath('/pha-do')).toBe('/pha-do');
    expect(safeReturnPath('/pha-do/abc?tren=3')).toBe('/pha-do/abc?tren=3');
    for (const bad of [null, '', 'https://evil.example/pha-do', '//evil.example/pha-do', '/pha-do//evil', '/pha-dox', '/nguoi', '/pha-do\\x']) {
      expect(safeReturnPath(bad), String(bad)).toBeNull();
    }
  });

  it('kèm người cần đưa vào giữa', () => {
    expect(returnPathWithFocus('/pha-do?nguoi=cu', 'moi')).toBe('/pha-do?nguoi=moi');
    expect(returnPathWithFocus('/pha-do/abc?tren=3', 'x')).toBe('/pha-do/abc?tren=3&nguoi=x');
    expect(returnPathWithFocus('/nguoi', 'x')).toBeNull();
  });

  it('thêm tham số quay lại vào liên kết', () => {
    expect(withReturn('/nguoi/a/them/con?voi=khong-ro', '/pha-do?nguoi=a')).toBe(
      '/nguoi/a/them/con?voi=khong-ro&ve=%2Fpha-do%3Fnguoi%3Da',
    );
  });
});
