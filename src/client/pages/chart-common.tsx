import type { ReactNode } from 'react';
import type { TreeIndex } from '../../shared/tree-index';
import { errorMessage } from '../api';
import { CloseIcon } from '../components/icons';
import { Button, ErrorBox, Loading } from '../components/ui';
import { useTreeIndex } from '../queries';

/** Chờ tải gia phả (trang phả đồ chiếm cả màn hình nên cần lề riêng khi chờ/lỗi). */
export function ChartGate({ children }: { children: (index: TreeIndex) => ReactNode }) {
  const { index, isPending, error } = useTreeIndex();
  if (isPending || !index) {
    return (
      <div className="gutter py-6">{isPending ? <Loading /> : <ErrorBox>{errorMessage(error)}</ErrorBox>}</div>
    );
  }
  return <>{children(index)}</>;
}

export function ToolButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <Button variant="secondary" size="sm" onClick={onClick}>
      {children}
    </Button>
  );
}

/** Thanh công cụ phía trên phả đồ. */
export function ChartToolbar({ children }: { children: ReactNode }) {
  return (
    <div className="gutter relative z-30 flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-stone-950/6 bg-white py-2.5">
      {children}
    </div>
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
    success: 'bg-emerald-50 text-emerald-900 ring-emerald-900/10',
    info: 'bg-white ring-stone-950/8',
  };
  return (
    <div
      role="status"
      className={`absolute inset-x-3 top-3 z-20 mx-auto flex max-w-md animate-pop items-start gap-3 rounded-2xl px-4 py-3 shadow-lg shadow-stone-950/5 ring-1 ${tones[tone]}`}
    >
      <div className="min-w-0 flex-1">{children}</div>
      <button type="button" onClick={onClose} aria-label="Đóng thông báo" className="-mr-1.5 rounded-full p-1 opacity-70 transition hover:bg-stone-950/5 hover:opacity-100">
        <CloseIcon className="size-4" />
      </button>
    </div>
  );
}

/** Chú thích màu và nét vẽ. */
export function ChartLegend() {
  const bar = 'inline-block h-3.5 w-[3px] rounded-full';
  const item = 'inline-flex items-center gap-1.5';
  return (
    <div className="pointer-events-none absolute bottom-3 left-3 z-10 hidden items-center gap-x-4 rounded-full bg-white/95 px-4 py-2 text-xs text-stone-600 ring-1 ring-stone-950/8 sm:flex">
      <span className={item}>
        <span className={`${bar} bg-nam`} /> Nam
      </span>
      <span className={item}>
        <span className={`${bar} bg-nu`} /> Nữ
      </span>
      <span className={item}>
        <span className="inline-block h-3.5 w-5 rounded bg-stone-200" /> Đã mất
      </span>
      <span className={item}>
        <svg width="22" height="8" aria-hidden="true">
          <path d="M1 4H21" stroke="#a8a29e" strokeWidth="1.5" strokeDasharray="5 4" />
        </svg>
        Con nuôi, con riêng
      </span>
    </div>
  );
}
