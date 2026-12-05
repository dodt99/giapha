import { describe, expect, it } from 'vitest';
import { loginErrorMessage, returnPath } from './login';

describe('loginErrorMessage', () => {
  it('mã lỗi quen thuộc có câu riêng', () => {
    expect(loginErrorMessage('not_invited')).toContain('chưa được mời');
    expect(loginErrorMessage('access_denied')).toBe('Bạn đã hủy đăng nhập Google.');
  });

  it('mã lỗi lạ vẫn hiện mã', () => {
    expect(loginErrorMessage('xyz')).toBe('Đăng nhập không thành công (mã lỗi: xyz). Hãy thử lại.');
  });
});

describe('returnPath', () => {
  it('giữ đường dẫn và tham số, bỏ tham số lỗi đăng nhập', () => {
    expect(returnPath('/', '')).toBe('/');
    expect(returnPath('/nguoi/123', '?tab=con&error=not_invited&error_description=x')).toBe('/nguoi/123?tab=con');
    expect(returnPath('/', '?error=access_denied')).toBe('/');
  });

  it('không cho quay về trang web khác', () => {
    expect(returnPath('//evil.example/x', '')).toBe('/');
    expect(returnPath('/\\evil.example', '')).toBe('/');
    expect(returnPath('evil', '')).toBe('/');
  });
});
