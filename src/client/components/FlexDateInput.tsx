import { flexDateWarning, formatFlexDateWithEquivalent, type FlexDate } from '../../shared/flexdate';
import { canChiOfYear, type CalendarOptions } from '../../shared/lunar';
import { parseDraft, type FlexDateDraft } from '../flexdate-draft';
import { Checkbox, Segmented, Select, inputBaseClass } from './form';

const CAL_OPTIONS = [
  { value: 'solar', label: 'Dương lịch' },
  { value: 'lunar', label: 'Âm lịch' },
] as const;

const QUAL_LABELS: Record<FlexDateDraft['qual'], string> = {
  exact: 'Chính xác',
  about: 'Khoảng',
  before: 'Trước',
  after: 'Sau',
};

/**
 * Ô nhập ngày tháng kiểu gia phả: âm hoặc dương lịch, được bỏ trống ngày/tháng/năm,
 * ghi "khoảng", "trước", "sau". Hiện ngay ngày quy đổi sang lịch còn lại.
 */
export function FlexDateInput({
  label,
  value,
  onChange,
  calendar,
  extra,
}: {
  label: string;
  value: FlexDateDraft;
  onChange: (value: FlexDateDraft) => void;
  calendar: CalendarOptions;
  /** Thêm một dòng dưới phần xem trước, ví dụ ngày giỗ. */
  extra?: (date: FlexDate) => string | null;
}) {
  const parsed = parseDraft(value);
  const set = (patch: Partial<FlexDateDraft>) => onChange({ ...value, ...patch });
  const year = Number(value.y);
  const canChi = value.cal === 'lunar' && /^\d{3,4}$/.test(value.y.trim()) ? canChiOfYear(year) : null;
  const numberInput = (key: 'd' | 'm' | 'y', placeholder: string, width: string) => (
    <input
      inputMode="numeric"
      autoComplete="off"
      aria-label={`${label}: ${placeholder}`}
      placeholder={placeholder}
      value={value[key]}
      onChange={(e) => set({ [key]: e.target.value })}
      className={`${inputBaseClass} ${width} text-center`}
    />
  );

  return (
    <fieldset className="space-y-2">
      <legend className="mb-1.5 text-sm font-medium text-stone-800">{label}</legend>
      <Segmented label={`${label}: loại lịch`} value={value.cal} options={CAL_OPTIONS} onChange={(cal) => set({ cal })} />
      <div className="flex flex-wrap items-center gap-2">
        {numberInput('d', 'ngày', 'w-20')}
        <span className="text-stone-400">/</span>
        {numberInput('m', 'tháng', 'w-20')}
        <span className="text-stone-400">/</span>
        {numberInput('y', 'năm', 'w-24')}
        <Select
          aria-label={`${label}: độ chắc chắn`}
          value={value.qual}
          onChange={(e) => set({ qual: e.target.value as FlexDateDraft['qual'] })}
          className="w-auto"
        >
          {Object.entries(QUAL_LABELS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Select>
      </div>
      {value.cal === 'lunar' && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <Checkbox label="Tháng nhuận" checked={value.leap} onChange={(e) => set({ leap: e.target.checked })} />
          {canChi && <span className="text-sm text-stone-600">Năm {canChi}</span>}
        </div>
      )}
      {parsed.ok ? (
        parsed.value && (
          <div className="animate-fade text-sm text-stone-600">
            <p>{formatFlexDateWithEquivalent(parsed.value, calendar)}</p>
            {flexDateWarning(parsed.value, calendar) && (
              <p className="text-amber-800">{flexDateWarning(parsed.value, calendar)}. Hãy kiểm tra lại.</p>
            )}
            {extra?.(parsed.value) && <p>{extra(parsed.value)}</p>}
          </div>
        )
      ) : (
        <p className="text-sm text-red-700">{parsed.error}</p>
      )}
    </fieldset>
  );
}
