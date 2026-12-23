import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Link, type LinkProps } from 'react-router';
import { buttonClass, type ButtonSize, type ButtonVariant } from './button-class';
import { LogoMark } from './Logo';

export function Button({
  variant = 'primary',
  size = 'md',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; size?: ButtonSize }) {
  return <button type="button" {...props} className={`${buttonClass(variant, size)} ${className}`} />;
}

/** Liên kết trông như nút. */
export function ButtonLink({
  variant = 'primary',
  size = 'md',
  className = '',
  ...props
}: Omit<LinkProps, 'className'> & { variant?: ButtonVariant; size?: ButtonSize; className?: string }) {
  return <Link viewTransition {...props} className={`${buttonClass(variant, size)} ${className}`} />;
}

/** Đầu trang: tên trang, dòng mô tả và các nút chính. */
export function PageHeader({ title, sub, children }: { title: ReactNode; sub?: ReactNode; children?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-4 gap-y-4">
      <div className="min-w-0 space-y-1.5">
        <h1 className="text-[1.75rem] leading-tight font-semibold tracking-tight">{title}</h1>
        {sub && <p className="max-w-prose text-pretty text-stone-600">{sub}</p>}
      </div>
      {children}
    </header>
  );
}

export function Card({
  children,
  className = '',
  padded = true,
}: {
  children: ReactNode;
  className?: string;
  /** false: nội dung tự lo khoảng đệm (ví dụ danh sách kẻ dòng sát mép). */
  padded?: boolean;
}) {
  return (
    <div className={`rounded-2xl bg-white ring-1 ring-stone-950/6 ${padded ? 'p-5 sm:p-6' : ''} ${className}`}>
      {children}
    </div>
  );
}

export function CardTitle({ children }: { children: ReactNode }) {
  return <h2 className="text-lg leading-snug font-semibold tracking-tight">{children}</h2>;
}

export function ErrorBox({ children }: { children: ReactNode }) {
  return (
    <div role="alert" className="animate-fade rounded-xl bg-red-50 px-4 py-3 text-red-800">
      {children}
    </div>
  );
}

export function Notice({ children }: { children: ReactNode }) {
  return (
    <div role="status" className="animate-fade rounded-xl bg-emerald-50 px-4 py-3 text-emerald-900">
      {children}
    </div>
  );
}

export function Spinner({ className = 'size-5' }: { className?: string }) {
  return (
    <svg className={`animate-spin ${className}`} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9.5" stroke="currentColor" strokeOpacity="0.2" strokeWidth="2.5" />
      <path d="M21.5 12A9.5 9.5 0 0 0 12 2.5" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

/** Chờ tải. Hiện chậm một nhịp: tải xong ngay thì không nháy chữ "Đang tải…". */
export function Loading({ label = 'Đang tải…' }: { label?: string }) {
  return (
    <p className="flex animate-late items-center gap-2.5 text-stone-500" role="status">
      <Spinner /> {label}
    </p>
  );
}

/** Khung giữa màn hình cho trang đăng nhập, chờ tải, lỗi… (chưa có thanh trên cùng). */
export function CenteredPage({ children }: { children: ReactNode }) {
  return (
    <div className="gutter flex min-h-dvh flex-col items-center justify-center py-10">
      <div className="w-full max-w-sm space-y-8">
        <LogoMark className="mx-auto h-16 text-brand-700" />
        {children}
      </div>
    </div>
  );
}
