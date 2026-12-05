import type { CalendarOptions } from '../../shared/lunar';
import { gioAnchorOf } from '../../shared/gio';
import type { Gender, Living } from '../../shared/types';
import { gioAnchorText } from '../format';
import type { PersonDraft, PersonErrors } from '../person-draft';
import { FlexDateInput } from './FlexDateInput';
import { Field, Segmented, TextArea, TextInput } from './form';

const GENDER_OPTIONS: { value: Gender; label: string }[] = [
  { value: 'male', label: 'Nam' },
  { value: 'female', label: 'Nữ' },
  { value: 'unknown', label: 'Không rõ' },
];

const LIVING_OPTIONS: { value: Living; label: string }[] = [
  { value: 'alive', label: 'Còn sống' },
  { value: 'deceased', label: 'Đã mất' },
  { value: 'unknown', label: 'Không rõ' },
];

/** Các ô thông tin của một người (dùng cho thêm mới, sửa, thêm người thân). */
export function PersonFields({
  draft,
  onChange,
  errors,
  calendar,
  autoFocus = false,
}: {
  draft: PersonDraft;
  onChange: (draft: PersonDraft) => void;
  errors: PersonErrors;
  calendar: CalendarOptions;
  autoFocus?: boolean;
}) {
  const set = <K extends keyof PersonDraft>(key: K, value: PersonDraft[K]) => onChange({ ...draft, [key]: value });
  const gioPreview = (death: Parameters<typeof gioAnchorOf>[0]) => {
    const anchor = gioAnchorOf(death, calendar);
    return anchor ? `Ngày giỗ: ${gioAnchorText(anchor)}` : 'Chưa đủ để tính ngày giỗ (cần ngày và tháng mất)';
  };

  return (
    <div className="space-y-5">
      <Field label="Họ và tên" error={errors.fullName}>
        <TextInput
          value={draft.fullName}
          onChange={(e) => set('fullName', e.target.value)}
          autoFocus={autoFocus}
          autoComplete="off"
          placeholder="Nguyễn Văn A"
        />
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Tên thường gọi" hint="Ví dụ: ông Cả, cụ Đồ">
          <TextInput value={draft.commonName} onChange={(e) => set('commonName', e.target.value)} autoComplete="off" />
        </Field>
        <Field label="Tên khác" hint="Tên húy, tên tự, thụy hiệu…">
          <TextInput value={draft.otherNames} onChange={(e) => set('otherNames', e.target.value)} autoComplete="off" />
        </Field>
      </div>
      <div className="flex flex-wrap gap-x-8 gap-y-5">
        <Field label="Giới tính" group>
          <Segmented label="Giới tính" value={draft.gender} options={GENDER_OPTIONS} onChange={(v) => set('gender', v)} />
        </Field>
        <Field label="Tình trạng" group>
          <Segmented label="Tình trạng" value={draft.living} options={LIVING_OPTIONS} onChange={(v) => set('living', v)} />
        </Field>
      </div>
      <FlexDateInput label="Ngày sinh" value={draft.birth} onChange={(v) => set('birth', v)} calendar={calendar} />
      {draft.living !== 'alive' && (
        <>
          <FlexDateInput
            label="Ngày mất"
            value={draft.death}
            onChange={(v) => set('death', v)}
            calendar={calendar}
            extra={gioPreview}
          />
          <Field label="Nơi an táng">
            <TextInput value={draft.burialPlace} onChange={(e) => set('burialPlace', e.target.value)} />
          </Field>
        </>
      )}
      <Field label="Ghi chú" hint="Tiểu sử, chức tước, công đức… ">
        <TextArea value={draft.notes} onChange={(e) => set('notes', e.target.value)} />
      </Field>
    </div>
  );
}
