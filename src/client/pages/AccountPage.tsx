import { useState, type FormEvent } from 'react';
import { passwordSchema } from '../../shared/api';
import { errorMessage } from '../api';
import { changePassword, ROLE_LABELS, useCurrentUser } from '../auth';
import { Field, TextInput } from '../components/form';
import { Button, Card, ErrorBox, Notice } from '../components/ui';

/** Thông tin tài khoản của người đang đăng nhập, đổi mật khẩu. */
export function AccountPage() {
  const user = useCurrentUser();
  return (
    <section className="space-y-6">
      <h1 className="text-2xl font-bold text-brand-900">Tài khoản</h1>
      <Card>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
          <dt className="text-stone-600">Tên đăng nhập</dt>
          <dd className="break-all font-medium">{user.username}</dd>
          <dt className="text-stone-600">Tên hiển thị</dt>
          <dd className="font-medium">{user.name}</dd>
          <dt className="text-stone-600">Quyền</dt>
          <dd className="font-medium">{user.owner ? 'Admin gốc' : ROLE_LABELS[user.role]}</dd>
        </dl>
      </Card>
      {user.owner ? (
        <Card className="space-y-2">
          <h2 className="text-lg font-semibold">Mật khẩu</h2>
          <p className="text-stone-700">
            Mật khẩu của admin gốc được khai báo khi cài đặt (secret <code>ADMIN_PASSWORD</code>), không đổi ở đây. Muốn
            đổi, chạy <code className="break-all">npx wrangler secret put ADMIN_PASSWORD</code> trên máy đã dùng để triển
            khai app.
          </p>
        </Card>
      ) : (
        <ChangePasswordForm username={user.username} />
      )}
    </section>
  );
}

function ChangePasswordForm({ username }: { username: string }) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setDone(false);
    if (!current) return setError('Hãy nhập mật khẩu hiện tại.');
    const parsed = passwordSchema.safeParse(next);
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? 'Mật khẩu mới không hợp lệ.');
    if (next !== confirm) return setError('Hai lần nhập mật khẩu mới không giống nhau.');
    setPending(true);
    try {
      await changePassword(current, next);
      setCurrent('');
      setNext('');
      setConfirm('');
      setDone(true);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <Card>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <h2 className="text-lg font-semibold">Đổi mật khẩu</h2>
        {/* Cho trình quản lý mật khẩu biết mật khẩu này của tài khoản nào */}
        <input type="text" name="username" autoComplete="username" value={username} readOnly hidden />
        <Field label="Mật khẩu hiện tại">
          <TextInput
            type="password"
            autoComplete="current-password"
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
          />
        </Field>
        <Field label="Mật khẩu mới" hint="Ít nhất 8 ký tự.">
          <TextInput type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
        </Field>
        <Field label="Nhập lại mật khẩu mới">
          <TextInput
            type="password"
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
          />
        </Field>
        {error && <ErrorBox>{error}</ErrorBox>}
        {done && <Notice>Đã đổi mật khẩu. Các máy khác đang đăng nhập tài khoản này đã bị đăng xuất.</Notice>}
        <Button type="submit" disabled={pending}>
          Đổi mật khẩu
        </Button>
      </form>
    </Card>
  );
}
