export type ButtonVariant = 'primary' | 'secondary' | 'quiet' | 'danger' | 'destructive';
export type ButtonSize = 'md' | 'sm';

const VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-stone-900 text-white hover:bg-stone-700',
  secondary: 'bg-white text-stone-800 ring-1 ring-inset ring-stone-950/12 hover:bg-stone-100',
  quiet: 'text-stone-600 hover:bg-stone-950/5 hover:text-stone-900',
  danger: 'text-red-700 hover:bg-red-50',
  /** Nút xác nhận xóa trong hộp thoại. */
  destructive: 'bg-red-700 text-white hover:bg-red-800',
};

const SIZES: Record<ButtonSize, string> = {
  md: 'min-h-11 rounded-xl px-5 py-2',
  sm: 'min-h-9 rounded-[10px] px-3.5 py-1.5 text-sm',
};

/** Kiểu nút dùng chung cho <button> và các liên kết trông như nút. */
export function buttonClass(variant: ButtonVariant = 'primary', size: ButtonSize = 'md'): string {
  return `inline-flex items-center justify-center gap-2 text-center font-medium transition duration-150 ease-out active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-900 disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100 ${SIZES[size]} ${VARIANTS[variant]}`;
}
