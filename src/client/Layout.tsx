import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState, type ComponentType } from 'react';
import { Link, NavLink, Outlet, ScrollRestoration, useMatches } from 'react-router';
import { errorMessage } from './api';
import { CurrentUserContext, meQueryKey, ROLE_LABELS, signOut, useMe, type CurrentUser } from './auth';
import { CalendarIcon, ChevronDownIcon, HomeIcon, PeopleIcon, TreeIcon } from './components/icons';
import { LogoMark } from './components/Logo';
import { Button, CenteredPage, ErrorBox, Loading } from './components/ui';
import { formatDateTime, initialOf } from './format';
import { useOffline } from './offline/network';
import { LoginPage } from './pages/LoginPage';
import { treeQueryKey, useTree } from './queries';

/** Trang chiếm trọn phần dưới thanh trên cùng (phả đồ): khai báo `handle: { fullBleed: true }` ở route. */
function useFullBleed(): boolean {
  return useMatches().some((m) => (m.handle as { fullBleed?: boolean } | undefined)?.fullBleed);
}

/** Khung chung: chỉ hiện nội dung khi đã đăng nhập. */
export function Layout() {
  const me = useMe();
  const fullBleed = useFullBleed();

  // Có dữ liệu (kể cả bản lưu offline) thì dùng luôn, dù lần hỏi lại máy chủ vừa lỗi mạng
  if (!me.data) {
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
    return (
      <CenteredPage>
        <div className="flex justify-center">
          <Loading />
        </div>
      </CenteredPage>
    );
  }

  const current = me.data.user;
  if (!current) return <LoginPage />;

  return (
    <CurrentUserContext value={current}>
      <div data-full-bleed={fullBleed || undefined} className={`flex flex-col ${fullBleed ? 'h-dvh' : 'min-h-dvh'}`}>
        <Header user={current} />
        <OfflineBanner isAdmin={current.role === 'admin'} />
        <main className={fullBleed ? 'flex min-h-0 flex-1 flex-col' : 'gutter mx-auto w-full max-w-5xl flex-1 pt-6 pb-12 sm:pt-10'}>
          <Outlet />
        </main>
        <TabBar />
      </div>
      <ScrollRestoration />
    </CurrentUserContext>
  );
}

/** Dòng báo khi không có mạng: đang xem bản lưu lúc nào, chưa sửa được dữ liệu. */
function OfflineBanner({ isAdmin }: { isAdmin: boolean }) {
  const offline = useOffline();
  const queryClient = useQueryClient();
  const tree = useTree();
  if (!offline) return null;

  const retry = () => {
    void queryClient.refetchQueries({ queryKey: meQueryKey });
    void queryClient.refetchQueries({ queryKey: treeQueryKey });
  };
  return (
    <div role="status" className="bg-amber-100 text-amber-950">
      <div className="gutter mx-auto flex max-w-5xl flex-wrap items-center gap-x-3 gap-y-1 py-2 text-sm">
        <span className="font-medium">Không có mạng.</span>
        <span>
          {tree.data ? `Đang xem bản lưu lúc ${formatDateTime(tree.dataUpdatedAt)}.` : 'Chưa có bản lưu trên máy này.'}
          {isAdmin && ' Chưa sửa được dữ liệu cho tới khi có mạng lại.'}
        </span>
        <button type="button" onClick={retry} className="ml-auto rounded-lg px-2.5 py-1 font-medium underline underline-offset-4 transition-colors hover:bg-amber-200">
          Thử lại
        </button>
      </div>
    </div>
  );
}

const TABS: { to: string; label: string; icon: ComponentType<{ className?: string }>; end?: boolean }[] = [
  { to: '/', label: 'Trang chủ', icon: HomeIcon, end: true },
  { to: '/pha-do', label: 'Phả đồ', icon: TreeIcon },
  { to: '/ngay-gio', label: 'Ngày giỗ', icon: CalendarIcon },
  { to: '/nguoi', label: 'Danh sách', icon: PeopleIcon },
];

/** Thanh trên cùng: logo, các trang chính (máy tính), menu tài khoản. */
function Header({ user }: { user: CurrentUser }) {
  return (
    <header className="vt-header sticky top-0 z-40 border-b border-stone-950/6 bg-stone-50/90 backdrop-blur-md">
      <div className="gutter mx-auto flex h-14 max-w-5xl items-center gap-8">
        <Link
          to="/"
          viewTransition
          className="flex items-center gap-2.5 rounded-lg font-semibold tracking-tight focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-stone-900"
        >
          <LogoMark className="h-7 text-brand-700" />
          Gia phả
        </Link>
        <nav aria-label="Trang chính" className="hidden gap-1 sm:flex">
          {TABS.map((tab) => (
            <NavLink
              key={tab.to}
              to={tab.to}
              end={tab.end}
              viewTransition
              className="relative rounded-full px-3.5 py-1.5 text-sm font-medium text-stone-500 transition-colors hover:text-stone-900 focus-visible:outline-2 focus-visible:outline-stone-900 aria-[current=page]:text-stone-900"
            >
              {({ isActive }) => (
                <>
                  {isActive && <span className="vt-nav-pill absolute inset-0 rounded-full bg-stone-950/6" />}
                  <span className="relative">{tab.label}</span>
                </>
              )}
            </NavLink>
          ))}
        </nav>
        <AccountMenu user={user} />
      </div>
    </header>
  );
}

/** Thanh dưới cùng trên điện thoại: bốn trang chính trong tầm ngón cái. */
function TabBar() {
  return (
    <nav
      aria-label="Trang chính"
      className="vt-tabbar sticky bottom-0 z-30 border-t border-stone-950/6 bg-stone-50/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md sm:hidden"
    >
      <div className="gutter mx-auto grid max-w-md grid-cols-4">
        {TABS.map(({ icon: TabIcon, ...tab }) => (
          <NavLink
            key={tab.to}
            to={tab.to}
            end={tab.end}
            viewTransition
            className="group flex flex-col items-center gap-0.5 py-1.5 text-xs font-medium text-stone-500 transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-stone-900 aria-[current=page]:text-stone-900"
          >
            {({ isActive }) => (
              <>
                <span className="relative flex h-7 w-14 items-center justify-center transition-transform duration-150 group-active:scale-90">
                  {isActive && <span className="vt-nav-pill absolute inset-0 rounded-full bg-brand-100" />}
                  <TabIcon className={`relative size-[22px] ${isActive ? 'text-brand-700' : ''}`} />
                </span>
                {tab.label}
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}

const menuItem =
  'block w-full rounded-lg px-3 py-2.5 text-left transition-colors hover:bg-stone-100 focus-visible:bg-stone-100 focus-visible:outline-none aria-[current=page]:font-medium disabled:opacity-50';

/** Bấm vào tên mình: tài khoản, các trang quản trị (admin), đăng xuất. */
function AccountMenu({ user }: { user: CurrentUser }) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const name = user.name || user.username;
  const close = () => setOpen(false);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      buttonRef.current?.focus();
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  async function logout() {
    setPending(true);
    setError(null);
    try {
      await signOut(queryClient);
    } catch (err) {
      setError(errorMessage(err));
      setPending(false);
    }
  }

  return (
    <div
      ref={rootRef}
      className="relative ml-auto"
      // Chuyển ra ngoài bằng phím Tab thì đóng menu
      onBlur={(e) => {
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) close();
      }}
    >
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-label={`Tài khoản: ${name}`}
        onClick={() => {
          setError(null);
          setOpen(!open);
        }}
        className="flex items-center gap-1.5 rounded-full py-1 pr-2 pl-1 text-sm font-medium transition-colors hover:bg-stone-950/5 focus-visible:outline-2 focus-visible:outline-stone-900 aria-expanded:bg-stone-950/5"
      >
        <span className="flex size-8 items-center justify-center rounded-full bg-stone-900 text-white">{initialOf(name)}</span>
        <span className="hidden max-w-40 truncate pl-1 sm:block">{name}</span>
        <ChevronDownIcon className={`size-4 text-stone-500 transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="absolute top-full right-0 mt-2 w-60 origin-top-right animate-pop rounded-2xl bg-white p-1.5 shadow-xl ring-1 ring-stone-950/8">
          <div className="px-3 pt-2 pb-2.5">
            <p className="truncate font-medium">{name}</p>
            <p className="truncate text-sm text-stone-500">{user.owner ? 'Admin gốc' : ROLE_LABELS[user.role]}</p>
          </div>
          <nav aria-label="Tài khoản và quản trị" className="border-t border-stone-950/6 pt-1.5">
            <NavLink to="/tai-khoan" viewTransition onClick={close} className={menuItem}>
              Tài khoản
            </NavLink>
            {user.role === 'admin' && (
              <>
                <NavLink to="/cai-dat" viewTransition onClick={close} className={menuItem}>
                  Cài đặt
                </NavLink>
                <NavLink to="/nguoi-dung" viewTransition onClick={close} className={menuItem}>
                  Người dùng
                </NavLink>
              </>
            )}
          </nav>
          <div className="mt-1.5 border-t border-stone-950/6 pt-1.5">
            <button type="button" onClick={logout} disabled={pending} className={menuItem}>
              {pending ? 'Đang đăng xuất…' : 'Đăng xuất'}
            </button>
            {error && (
              <p role="alert" className="px-3 pb-2 text-sm text-red-700">
                {error}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
