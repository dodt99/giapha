import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { ConfirmContext, type Confirm, type ConfirmOptions } from './confirm-context';
import { Dialog } from './form';
import { Button } from './ui';

interface Pending {
  options: ConfirmOptions;
  resolve: (ok: boolean) => void;
}

/** Hộp thoại hỏi lại dùng chung cho cả app. */
export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState<Pending | null>(null);
  const confirm = useCallback<Confirm>(
    (options) => new Promise((resolve) => setPending({ options, resolve })),
    [],
  );
  const answer = (ok: boolean) => {
    pending?.resolve(ok);
    setPending(null);
  };

  // Bấm Quay lại của trình duyệt khi đang hỏi cũng là "Hủy": hộp thoại nằm ngoài router
  // nên không tự đóng theo trang.
  useEffect(() => {
    if (!pending) return;
    const cancel = () => {
      pending.resolve(false);
      setPending(null);
    };
    window.addEventListener('popstate', cancel);
    return () => window.removeEventListener('popstate', cancel);
  }, [pending]);

  return (
    <ConfirmContext value={confirm}>
      {children}
      {/* Đóng bằng phím Esc cũng là "Hủy" */}
      <Dialog open={pending !== null} onClose={() => answer(false)} title={pending?.options.title ?? ''}>
        {pending?.options.body && <div className="space-y-2 text-stone-600">{pending.options.body}</div>}
        <div className="flex justify-end gap-2">
          <Button variant="quiet" onClick={() => answer(false)}>
            Hủy
          </Button>
          <Button variant={pending?.options.danger ? 'destructive' : 'primary'} onClick={() => answer(true)}>
            {pending?.options.action}
          </Button>
        </div>
      </Dialog>
    </ConfirmContext>
  );
}
