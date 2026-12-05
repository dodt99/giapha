import type { ChildKind, UnionStatus } from '../shared/types';

export const STATUS_OPTIONS: { value: UnionStatus; label: string }[] = [
  { value: 'married', label: 'Vợ chồng' },
  { value: 'widowed', label: 'Góa' },
  { value: 'divorced', label: 'Đã ly hôn' },
  { value: 'unknown', label: 'Không rõ' },
];

export const KIND_OPTIONS: { value: ChildKind; label: string }[] = [
  { value: 'biological', label: 'Con ruột' },
  { value: 'adopted', label: 'Con nuôi' },
  { value: 'step', label: 'Con riêng' },
];

/** "3" → 3, "" → null, sai → undefined. */
export function parseOrder(text: string): number | null | undefined {
  const t = text.trim();
  if (!t) return null;
  if (!/^\d+$/.test(t)) return undefined;
  const n = Number(t);
  return n >= 1 && n <= 99 ? n : undefined;
}
