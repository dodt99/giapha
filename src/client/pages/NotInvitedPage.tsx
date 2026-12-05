import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { errorMessage } from '../api';
import { signInWithGoogle, signOut } from '../auth';
import { Button, Card, CenteredPage, ErrorBox } from '../components/ui';

/** Đã đăng nhập Google nhưng email chưa có trong danh sách mời. */
export function NotInvitedPage({ email }: { email: string }) {
  const queryClient = useQueryClient();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(action: () => Promise<void>) {
    setPending(true);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(errorMessage(err));
      setPending(false);
    }
  }

  const logout = () => run(() => signOut(queryClient));

  const switchAccount = () =>
    run(async () => {
      await signOut(queryClient);
      await signInWithGoogle('/');
    });

  return (
    <CenteredPage>
      <Card className="space-y-5">
        <div className="space-y-2">
          <h1 className="text-xl font-semibold">Tài khoản chưa được mời</h1>
          <p className="text-stone-700">
            Bạn đang đăng nhập bằng <strong className="break-all">{email}</strong>. Email này chưa có trong danh sách
            được xem gia phả.
          </p>
          <p className="text-stone-700">
            Hãy nhắn admin của dòng họ thêm email này, hoặc đăng nhập bằng tài khoản Google khác.
          </p>
        </div>
        {error && <ErrorBox>{error}</ErrorBox>}
        <div className="flex flex-col gap-3 sm:flex-row">
          <Button className="flex-1" onClick={switchAccount} disabled={pending}>
            Dùng tài khoản khác
          </Button>
          <Button variant="secondary" className="flex-1" onClick={logout} disabled={pending}>
            Đăng xuất
          </Button>
        </div>
      </Card>
    </CenteredPage>
  );
}
