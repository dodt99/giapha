import { describe, expect, it } from 'vitest';
import { hashPassword, ownerPasswordMark, PBKDF2_ITERATIONS, verifyPassword } from './password';

const owner = { username: 'admin', password: 'Mật khẩu gốc' };

describe('băm mật khẩu', () => {
  it('chuỗi băm có số vòng và salt riêng; kiểm tra đúng/sai', async () => {
    const a = await hashPassword('mat-khau-123');
    const b = await hashPassword('mat-khau-123');
    expect(a).toMatch(new RegExp(`^pbkdf2-sha256\\$${PBKDF2_ITERATIONS}\\$[A-Za-z0-9+/=]+\\$[A-Za-z0-9+/=]+$`));
    expect(a).not.toBe(b);
    expect(await verifyPassword(a, 'mat-khau-123', null)).toBe(true);
    expect(await verifyPassword(b, 'mat-khau-123', null)).toBe(true);
    expect(await verifyPassword(a, 'mat-khau-124', null)).toBe(false);
  });

  it('dùng số vòng ghi trong chuỗi băm (đổi số vòng sau này, mật khẩu cũ vẫn đúng)', async () => {
    const hash = await hashPassword('mat-khau-123');
    const [prefix, , salt, key] = hash.split('$');
    expect(await verifyPassword([prefix, 1000, salt, key].join('$'), 'mat-khau-123', null)).toBe(false);
    expect(await verifyPassword(hash, 'mat-khau-123', null)).toBe(true);
  });

  it('chữ có dấu gõ kiểu dựng sẵn hay tổ hợp đều khớp', async () => {
    const hash = await hashPassword('Họ Nguyễn'.normalize('NFC'));
    expect(await verifyPassword(hash, 'Họ Nguyễn'.normalize('NFD'), null)).toBe(true);
  });

  it('chuỗi lưu không đúng định dạng thì không khớp', async () => {
    for (const stored of ['', 'abc', 'salt:key', 'pbkdf2-sha256$x$a$b', 'pbkdf2-sha256$0$a$b']) {
      expect(await verifyPassword(stored, 'mat-khau-123', null)).toBe(false);
    }
  });

  it('admin gốc: so với ADMIN_PASSWORD, chỉ khi tên đăng nhập vẫn là ADMIN_USERNAME', async () => {
    const mark = ownerPasswordMark('admin');
    expect(await verifyPassword(mark, 'Mật khẩu gốc', owner)).toBe(true);
    expect(await verifyPassword(mark, 'Mật khẩu gốc'.normalize('NFD'), owner)).toBe(true);
    expect(await verifyPassword(mark, 'mat khau goc', owner)).toBe(false);
    expect(await verifyPassword(mark, 'Mật khẩu gốc', { ...owner, username: 'khac' })).toBe(false);
    expect(await verifyPassword(mark, 'Mật khẩu gốc', null)).toBe(false);
    expect(await verifyPassword(mark, '', { ...owner, password: '' })).toBe(false);
  });
});
