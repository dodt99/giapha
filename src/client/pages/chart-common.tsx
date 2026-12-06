import type { ReactNode } from 'react';
import type { TreeIndex } from '../../shared/tree-index';
import { errorMessage } from '../api';
import { ErrorBox, Loading } from '../components/ui';
import { useTreeIndex } from '../queries';

/** Chờ tải gia phả (trang phả đồ chiếm cả màn hình nên cần lề riêng khi chờ/lỗi). */
export function ChartGate({ children }: { children: (index: TreeIndex) => ReactNode }) {
  const { index, isPending, error } = useTreeIndex();
  if (isPending || !index) {
    return (
      <div className="px-4 py-6">{isPending ? <Loading /> : <ErrorBox>{errorMessage(error)}</ErrorBox>}</div>
    );
  }
  return <>{children(index)}</>;
}

export function ToolButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-lg bg-white px-3 py-1.5 text-sm font-medium text-stone-800 ring-1 ring-inset ring-stone-300 hover:bg-stone-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
    >
      {children}
    </button>
  );
}

/** Thông báo nổi ở đầu phả đồ. */
export function ChartNotice({
  children,
  tone = 'success',
  onClose,
}: {
  children: ReactNode;
  tone?: 'success' | 'info';
  onClose: () => void;
}) {
  const tones = {
    success: 'bg-emerald-50 text-emerald-900 ring-emerald-200',
    info: 'bg-white text-stone-800 ring-stone-300',
  };
  return (
    <div
      role="status"
      className={`absolute inset-x-2 top-2 z-20 flex items-start gap-3 rounded-lg px-4 py-3 shadow-md ring-1 sm:left-1/2 sm:right-auto sm:w-[28rem] sm:-translate-x-1/2 ${tones[tone]}`}
    >
      <div className="min-w-0 flex-1">{children}</div>
      <button type="button" onClick={onClose} aria-label="Đóng thông báo" className="-mr-1 rounded p-1 opacity-70 hover:opacity-100">
        <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      </button>
    </div>
  );
}

/** Chú thích màu và nét vẽ. */
export function ChartLegend() {
  const swatch = 'inline-block h-3.5 w-5 rounded-sm border border-stone-300 border-l-4 align-[-2px]';
  return (
    <div className="pointer-events-none absolute bottom-3 left-3 z-10 hidden flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-white/95 px-3 py-2 text-xs text-stone-700 shadow ring-1 ring-stone-200 sm:flex">
      <span>
        <span className={`${swatch} border-l-sky-600 bg-white`} /> Nam
      </span>
      <span>
        <span className={`${swatch} border-l-rose-500 bg-white`} /> Nữ
      </span>
      <span>
        <span className={`${swatch} border-l-stone-400 bg-stone-200`} /> Đã mất
      </span>
      <span className="inline-flex items-center gap-1">
        <svg width="22" height="8" aria-hidden="true">
          <path d="M1 4H21" stroke="#a8a29e" strokeWidth="1.5" strokeDasharray="5 4" />
        </svg>
        Con nuôi, con riêng
      </span>
    </div>
  );
}
