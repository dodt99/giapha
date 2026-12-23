import { useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { errorMessage } from '../api';
import { signIn } from '../auth';
import { Checkbox, Field, TextInput } from '../components/form';
import { Button, CenteredPage, ErrorBox, Spinner } from '../components/ui';

/** Hiện khi chưa đăng nhập, ở bất kỳ đường dẫn nào; đăng nhập xong ở lại đúng trang đó. */
export function LoginPage() {
  const queryClient = useQueryClient();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!username.trim() || !password) {
      setError('Hãy nhập tên đăng nhập và mật khẩu.');
      return;
    }
    setPending(true);
    setError(null);
    try {
      await signIn(queryClient, username, password);
      // Đăng nhập xong Layout tự hiện trang đang mở
    } catch (err) {
      setError(errorMessage(err));
      setPending(false);
    }
  }

  return (
    <CenteredPage>
      <div className="space-y-7">
        <div className="space-y-2 text-center">
          <h1 className="text-2xl font-semibold tracking-tight">Đăng nhập để xem gia phả</h1>
          <p className="text-stone-600">Dùng tên đăng nhập và mật khẩu admin của dòng họ đã tạo cho bạn.</p>
        </div>
        <form onSubmit={submit} className="space-y-4" noValidate>
          <Field label="Tên đăng nhập">
            <TextInput
              name="username"
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              disabled={pending}
            />
          </Field>
          <Field label="Mật khẩu">
            <TextInput
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={pending}
            />
          </Field>
          <Checkbox label="Hiện mật khẩu" checked={showPassword} onChange={(e) => setShowPassword(e.target.checked)} />
          {error && <ErrorBox>{error}</ErrorBox>}
          <Button type="submit" className="w-full" disabled={pending}>
            {pending && <Spinner />}
            Đăng nhập
          </Button>
        </form>
        <p className="text-center text-sm text-stone-500">Quên mật khẩu? Nhờ admin của dòng họ đặt lại mật khẩu mới.</p>
      </div>
    </CenteredPage>
  );
}
