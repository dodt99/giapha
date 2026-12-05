import { useState } from 'react';
import { useLocation, useSearchParams } from 'react-router';
import { errorMessage } from '../api';
import { signInWithGoogle } from '../auth';
import { Button, Card, CenteredPage, ErrorBox, GoogleLogo, Spinner } from '../components/ui';
import { loginErrorMessage, returnPath } from '../login';

/** Hiện khi chưa đăng nhập, ở bất kỳ đường dẫn nào; đăng nhập xong quay lại đúng trang đó. */
export function LoginPage() {
  const location = useLocation();
  const [params] = useSearchParams();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const callbackError = params.get('error');
  const shownError = error ?? (callbackError ? loginErrorMessage(callbackError) : null);

  async function handleSignIn() {
    setPending(true);
    setError(null);
    try {
      await signInWithGoogle(returnPath(location.pathname, location.search));
      // Trình duyệt đang chuyển sang Google, giữ nút ở trạng thái chờ
    } catch (err) {
      setError(errorMessage(err));
      setPending(false);
    }
  }

  return (
    <CenteredPage>
      <Card className="space-y-5 text-center">
        <div className="space-y-2">
          <h1 className="text-xl font-semibold">Đăng nhập để xem gia phả</h1>
          <p className="text-stone-600">Dùng tài khoản Google có email đã được admin của dòng họ mời.</p>
        </div>
        {shownError && <ErrorBox>{shownError}</ErrorBox>}
        <Button variant="secondary" className="w-full py-3 text-lg" onClick={handleSignIn} disabled={pending}>
          {pending ? <Spinner /> : <GoogleLogo />}
          Đăng nhập bằng Google
        </Button>
      </Card>
    </CenteredPage>
  );
}
