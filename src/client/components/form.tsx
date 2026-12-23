import {
  createContext,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import { SearchIcon } from './icons';

/** Kiểu ô nhập, chưa có độ rộng. */
export const inputBaseClass =
  'min-h-11 rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-base transition-[border-color,box-shadow] duration-150 placeholder:text-stone-500 hover:border-stone-400 focus:border-stone-900 focus:ring-3 focus:ring-stone-900/10 focus:outline-none disabled:bg-stone-100 disabled:text-stone-500';

const widthClass = (className: string) => (/(^|\s)w-/.test(className) ? '' : 'w-full');

interface FieldIds {
  id: string;
  describedBy: string | undefined;
}

/** Field cấp id cho ô nhập bên trong để nhãn và dòng gợi ý gắn đúng với ô. */
const FieldContext = createContext<FieldIds | null>(null);

function useFieldProps<T extends { id?: string; 'aria-describedby'?: string }>(props: T): T {
  const field = useContext(FieldContext);
  if (!field) return props;
  return { id: field.id, 'aria-describedby': field.describedBy, ...props };
}

/**
 * Nhãn + ô nhập + dòng gợi ý/lỗi. Mặc định nhãn gắn với ô nhập (TextInput,
 * Select, TextArea) bên trong; với nhóm lựa chọn (Segmented, RadioList) dùng
 * `group` để nhãn là tên của cả nhóm.
 */
export function Field({
  label,
  hint,
  error,
  children,
  className = '',
  group = false,
}: {
  label: ReactNode;
  hint?: ReactNode;
  error?: string | null;
  children: ReactNode;
  className?: string;
  group?: boolean;
}) {
  const id = useId();
  const noteId = `${id}-note`;
  const note = error || hint;
  const labelClass = 'block text-sm font-medium text-stone-800';
  return (
    <div className={`space-y-1.5 ${className}`} role={group ? 'group' : undefined} aria-labelledby={group ? `${id}-label` : undefined}>
      {group ? (
        <div id={`${id}-label`} className={labelClass}>
          {label}
        </div>
      ) : (
        <label htmlFor={id} className={labelClass}>
          {label}
        </label>
      )}
      <FieldContext value={{ id, describedBy: note ? noteId : undefined }}>{children}</FieldContext>
      {note && (
        <p id={noteId} className={`text-sm ${error ? 'text-red-700' : 'text-stone-500'}`}>
          {note}
        </p>
      )}
    </div>
  );
}

export function TextInput({ className = '', ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...useFieldProps(props)} className={`${inputBaseClass} ${widthClass(className)} ${className}`} />;
}

export function TextArea({ className = '', ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea rows={4} {...useFieldProps(props)} className={`${inputBaseClass} w-full ${className}`} />;
}

export function Select({ className = '', ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...useFieldProps(props)} className={`${inputBaseClass} select-arrow pr-9 ${widthClass(className)} ${className}`} />;
}

/** Ô tìm kiếm có biểu tượng kính lúp. */
export function SearchInput({ className = '', ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className={`relative ${className}`}>
      <SearchIcon className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-stone-500" />
      <input type="search" autoComplete="off" {...props} className={`${inputBaseClass} w-full pl-11`} />
    </div>
  );
}

/** Nhóm nút chọn một (radio) to, dễ bấm trên điện thoại; nền trắng trượt theo lựa chọn. */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
  label: string;
}) {
  const name = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const thumbRef = useRef<HTMLSpanElement>(null);

  // Đặt nền trắng đúng chỗ lựa chọn hiện tại (các nút có thể xuống dòng trên màn hình hẹp).
  useLayoutEffect(() => {
    const root = rootRef.current;
    const thumb = thumbRef.current;
    if (!root || !thumb) return;
    const place = () => {
      const active = root.querySelector<HTMLElement>('[data-active="true"]');
      if (!active?.offsetWidth) return;
      thumb.style.width = `${active.offsetWidth}px`;
      thumb.style.height = `${active.offsetHeight}px`;
      thumb.style.transform = `translate(${active.offsetLeft}px, ${active.offsetTop}px)`;
      // Lần đặt đầu tiên không trượt
      requestAnimationFrame(() => (thumb.dataset.ready = 'true'));
    };
    place();
    const ro = new ResizeObserver(place);
    ro.observe(root);
    return () => ro.disconnect();
  }, [value]);

  return (
    <div
      ref={rootRef}
      role="radiogroup"
      aria-label={label}
      className="relative inline-flex flex-wrap gap-1 rounded-xl bg-stone-200/60 p-1"
    >
      <span
        ref={thumbRef}
        aria-hidden="true"
        className="absolute top-0 left-0 rounded-lg bg-white shadow-sm ring-1 ring-stone-950/5 data-[ready=true]:transition-[transform,width,height] data-[ready=true]:duration-300 data-[ready=true]:ease-smooth"
      />
      {options.map((o) => (
        <label key={o.value} data-active={value === o.value} className="relative cursor-pointer">
          <input
            type="radio"
            name={name}
            value={o.value}
            checked={value === o.value}
            onChange={() => onChange(o.value)}
            className="peer sr-only"
          />
          <span className="flex min-h-9 items-center rounded-lg px-3.5 text-[15px] text-stone-600 transition-colors duration-200 peer-checked:text-stone-900 peer-focus-visible:outline-2 peer-focus-visible:outline-stone-900 hover:text-stone-900">
            {o.label}
          </span>
        </label>
      ))}
    </div>
  );
}

/** Công tắc bật/tắt. */
export function Switch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: ReactNode;
}) {
  return (
    <label className="inline-flex min-h-9 cursor-pointer items-center gap-2.5 text-sm font-medium">
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="peer sr-only"
      />
      <span
        aria-hidden="true"
        className="relative h-6 w-10 shrink-0 rounded-full bg-stone-300 transition-colors duration-200 peer-checked:bg-stone-900 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-stone-900 after:absolute after:top-0.5 after:left-0.5 after:size-5 after:rounded-full after:bg-white after:shadow-sm after:transition-transform after:duration-300 after:ease-smooth peer-checked:after:translate-x-4"
      />
      {label}
    </label>
  );
}

export function Checkbox({ label, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: ReactNode }) {
  return (
    <label className="inline-flex min-h-9 cursor-pointer items-center gap-2.5">
      <input type="checkbox" {...props} className="size-5 shrink-0 accent-stone-900" />
      <span>{label}</span>
    </label>
  );
}

/** Hộp thoại (thẻ <dialog> của trình duyệt): đóng bằng Esc hoặc nút Hủy. */
export function Dialog({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      className="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-3xl bg-white p-0 text-stone-900 shadow-2xl backdrop:bg-stone-900/40"
    >
      {open && (
        <div className="space-y-5 p-6">
          <h2 className="text-xl leading-snug font-semibold tracking-tight">{title}</h2>
          {children}
        </div>
      )}
    </dialog>
  );
}

/** Danh sách lựa chọn theo chiều dọc, mỗi lựa chọn có thể kèm mô tả. */
export function RadioList<T extends string | number>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: readonly { value: T; label: string; description?: string }[];
  onChange: (value: T) => void;
  label: string;
}) {
  const name = useId();
  return (
    <div role="radiogroup" aria-label={label} className="space-y-3 pt-1">
      {options.map((o) => (
        <label key={String(o.value)} className="flex cursor-pointer items-start gap-3">
          <input
            type="radio"
            name={name}
            checked={value === o.value}
            onChange={() => onChange(o.value)}
            className="mt-0.5 size-5 shrink-0 accent-stone-900"
          />
          <span>
            {o.label}
            {o.description && <span className="block text-sm text-stone-500">{o.description}</span>}
          </span>
        </label>
      ))}
    </div>
  );
}
