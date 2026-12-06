import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, NavLink, Outlet, useMatches } from 'react-router';
import { errorMessage } from './api';
import { CurrentUserContext, signOut, useMe, type CurrentUser } from './auth';
import { Button, CenteredPage, ErrorBox, Loading } from './components/ui';
import { LoginPage } from './pages/LoginPage';
import { NotInvitedPage } from './pages/NotInvitedPage';

/** Khung chung: chỉ hiện nội dung khi đã đăng nhập và được mời. */
/** Trang chiếm trọn phần dưới thanh trên cùng (phả đồ): khai báo `handle: { fullBleed: true }` ở route. */
function useFullBleed(): boolean {
  return useMatches().some((m) => (m.handle as { fullBleed?: boolean } | undefined)?.fullBleed);
}

export function Layout() {
  const me = useMe();
  const fullBleed = useFullBleed();

  if (me.isPending) {
    return (
      <CenteredPage>
        <div className="flex justify-center">
          <Loading />
        </div>
      </CenteredPage>
    );
  }
  if (me.isError) {
    return (
      <CenteredPage>
        <ErrorBox>{errorMessage(me.error)}</ErrorBox>
        <div className="flex justify-center">
          <Button onClick={() => me.refetch()}>Thử lại</Button>
        </div>
      </CenteredPage>
    );
  }

  const { user } = me.data;
  if (!user) return <LoginPage />;
  if (!user.role) return <NotInvitedPage email={user.email} />;

  const current: CurrentUser = { ...user, role: user.role };
  return (
    <CurrentUserContext value={current}>
      <div className={`bg-brand-50 text-stone-900 ${fullBleed ? 'flex h-dvh flex-col' : 'min-h-dvh'}`}>
        <Header user={current} />
        <main className={fullBleed ? 'flex min-h-0 flex-1 flex-col' : 'mx-auto max-w-5xl px-4 py-6'}>
          <Outlet />
        </main>
      </div>
    </CurrentUserContext>
  );
}

const navClass = ({ isActive }: { isActive: boolean }) =>
  `shrink-0 rounded-md px-3 py-1.5 ${isActive ? 'bg-brand-900/60 text-white' : 'text-amber-100 hover:bg-brand-900/40'}`;

function Header({ user }: { user: CurrentUser }) {
  const queryClient = useQueryClient();
  const [pending, setPending] = useState(false);

  async function logout() {
    setPending(true);
    try {
      await signOut(queryClient);
    } catch (err) {
      window.alert(errorMessage(err));
      setPending(false);
    }
  }

  return (
    <header className="bg-brand-800 text-amber-50">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
        <Link to="/" className="flex items-center gap-2 text-lg font-semibold">
          <img src="/favicon.svg" alt="" className="size-8" />
          Gia phả
        </Link>
        <nav className="order-last -mx-1 flex w-full gap-1 overflow-x-auto text-sm sm:order-none sm:w-auto">
          <NavLink to="/" end className={navClass}>
            Trang chủ
          </NavLink>
          <NavLink to="/pha-do" className={navClass}>
            Phả đồ
          </NavLink>
          <NavLink to="/ngay-gio" className={navClass}>
            Ngày giỗ
          </NavLink>
          <NavLink to="/nguoi" className={navClass}>
            Danh sách
          </NavLink>
          {user.role === 'admin' && (
            <>
              <NavLink to="/cai-dat" className={navClass}>
                Cài đặt
              </NavLink>
              <NavLink to="/nguoi-dung" className={navClass}>
                Người dùng
              </NavLink>
            </>
          )}
        </nav>
        <div className="ml-auto flex items-center gap-3 text-sm">
          {user.image && (
            <img
              src={user.image}
              alt=""
              referrerPolicy="no-referrer"
              className="size-8 rounded-full ring-2 ring-amber-100/40"
            />
          )}
          <span className="hidden max-w-48 truncate sm:inline" title={user.email}>
            {user.name || user.email}
          </span>
          <button
            type="button"
            onClick={logout}
            disabled={pending}
            className="rounded-md px-3 py-1.5 text-amber-100 ring-1 ring-amber-100/40 hover:bg-brand-900/40 disabled:opacity-60"
          >
            Đăng xuất
          </button>
        </div>
      </div>
    </header>
  );
}
