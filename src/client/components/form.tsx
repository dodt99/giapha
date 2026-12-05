import { createContext, useContext, useEffect, useId, useRef, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';

/** Kiểu ô nhập, chưa có độ rộng. */
export const inputBaseClass =
  'rounded-lg border border-stone-300 bg-white px-3 py-2.5 text-base focus:border-brand-700 focus:ring-1 focus:ring-brand-700 focus:outline-none disabled:bg-stone-100';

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
  const labelClass = 'block text-sm font-medium text-stone-700';
  return (
    <div className={`space-y-1 ${className}`} role={group ? 'group' : undefined} aria-labelledby={group ? `${id}-label` : undefined}>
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
  return <select {...useFieldProps(props)} className={`${inputBaseClass} ${widthClass(className)} ${className}`} />;
}

/** Nhóm nút chọn một (radio) to, dễ bấm trên điện thoại. */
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
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex flex-wrap gap-1 rounded-lg bg-stone-100 p-1">
      {options.map((o) => (
        <label key={o.value} className="cursor-pointer">
          <input
            type="radio"
            name={name}
            value={o.value}
            checked={value === o.value}
            onChange={() => onChange(o.value)}
            className="peer sr-only"
          />
          <span className="block rounded-md px-3 py-1.5 text-stone-700 peer-checked:bg-white peer-checked:font-medium peer-checked:text-brand-800 peer-checked:shadow-sm peer-focus-visible:outline-2 peer-focus-visible:outline-brand-700">
            {o.label}
          </span>
        </label>
      ))}
    </div>
  );
}

export function Checkbox({ label, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: ReactNode }) {
  return (
    <label className="inline-flex cursor-pointer items-center gap-2">
      <input type="checkbox" {...props} className="size-5 rounded border-stone-300 accent-brand-700" />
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
      className="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-xl p-0 shadow-xl backdrop:bg-stone-900/40"
    >
      {open && (
        <div className="space-y-4 p-5">
          <h2 className="text-lg font-semibold">{title}</h2>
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
    <div role="radiogroup" aria-label={label} className="space-y-2">
      {options.map((o) => (
        <label key={String(o.value)} className="flex cursor-pointer items-start gap-3">
          <input
            type="radio"
            name={name}
            checked={value === o.value}
            onChange={() => onChange(o.value)}
            className="mt-1 size-4 accent-brand-700"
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
