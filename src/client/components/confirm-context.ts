import { createContext, useContext, type ReactNode } from 'react';

export interface ConfirmOptions {
  title: string;
  body?: ReactNode;
  /** Chữ trên nút đồng ý, ví dụ "Xóa". */
  action: string;
  /** Thao tác xóa, gỡ: nút đồng ý màu đỏ. */
  danger?: boolean;
}

export type Confirm = (options: ConfirmOptions) => Promise<boolean>;

export const ConfirmContext = createContext<Confirm | null>(null);

/** Hỏi lại trước khi làm: `if (await confirm({ title, action })) …` (thay cho window.confirm). */
export function useConfirm(): Confirm {
  const confirm = useContext(ConfirmContext);
  if (!confirm) throw new Error('useConfirm chỉ dùng bên trong ConfirmProvider');
  return confirm;
}
