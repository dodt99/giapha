import { Link, Outlet } from 'react-router';

export function Layout() {
  return (
    <div className="min-h-dvh bg-brand-50 text-stone-900">
      <header className="bg-brand-800 text-amber-50">
        <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-3">
          <img src="/favicon.svg" alt="" className="size-8" />
          <Link to="/" className="text-lg font-semibold">
            Gia phả
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-6">
        <Outlet />
      </main>
    </div>
  );
}
