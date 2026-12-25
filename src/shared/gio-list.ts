/**
 * Danh sách ngày giỗ của cả gia phả trong một khoảng thời gian, kèm đời và
 * quan hệ, dùng cho trang "Ngày giỗ", trang chủ và lịch iCal.
 */
import { gioAnchorOf, gioOccurrencesBetween, type GioAnchor, type GioOccurrence } from './gio';
import { solarToJd, type SolarDate } from './lunar';
import { rankOf, spouseLabel, spouseOf, type TreeIndex } from './tree-index';
import type { Person } from './types';

export interface GioEntry extends GioOccurrence {
  person: Person;
  /** Ngày/tháng âm lịch của ngày mất. */
  anchor: GioAnchor;
  /** Đời thứ mấy (vợ/chồng cùng đời với người trong họ); undefined nếu chưa nối được tới thủy tổ. */
  generation: number | undefined;
  /** Với vợ/chồng của người trong họ: "Vợ cả của Nguyễn Văn A". */
  relation: string | null;
}

/** Người ngoài dòng: là vợ/chồng của ai trong họ. */
export function relationToClan(index: TreeIndex, person: Person): string | null {
  if (!index.root || index.isDescendant(person.id)) return null;
  for (const union of index.unionsOf(person.id)) {
    const spouseId = spouseOf(union, person.id);
    const spouse = spouseId ? index.person(spouseId) : undefined;
    if (!spouse || !index.isDescendant(spouse.id)) continue;
    // Chỉ đếm cặp đủ hai người: nhóm con chưa rõ mẹ/cha không phải một cuộc hôn nhân.
    const coupleCount = index.unionsOf(spouse.id).filter((u) => u.partner2Id !== null).length;
    const label = spouseLabel(person.gender, rankOf(union, spouse.id), coupleCount);
    return `${label} của ${spouse.fullName}`;
  }
  return null;
}

/**
 * Những người thuộc chi của `headId`: người đứng đầu chi, con cháu (ruột và
 * nuôi, không tính con riêng của vợ/chồng) và vợ/chồng của tất cả những người đó.
 */
export function branchMembers(index: TreeIndex, headId: string): Set<string> {
  const members = new Set<string>();
  const line = new Set<string>([headId]);
  const queue = [headId];
  while (queue.length) {
    const id = queue.shift()!;
    members.add(id);
    for (const union of index.unionsOf(id)) {
      const spouseId = spouseOf(union, id);
      if (spouseId) members.add(spouseId);
      for (const link of index.childrenOf(union.id)) {
        if (link.kind === 'step' || line.has(link.childId)) continue;
        line.add(link.childId);
        queue.push(link.childId);
      }
    }
  }
  return members;
}

/**
 * Các lần giỗ trong khoảng [from, to] (tính cả hai đầu) của những người đã mất
 * có đủ ngày, tháng mất; sắp theo ngày, rồi theo đời, rồi theo tên.
 * @param include chỉ lấy những người này (ví dụ một chi)
 */
export function gioEntriesBetween(
  index: TreeIndex,
  from: SolarDate,
  to: SolarDate,
  include?: ReadonlySet<string>,
): GioEntry[] {
  const { gioRules } = index.tree.settings;
  const keyed: { jd: number; entry: GioEntry }[] = [];
  for (const person of index.tree.persons) {
    if (person.living === 'alive' || (include && !include.has(person.id))) continue;
    const anchor = gioAnchorOf(person.death, index.calendar);
    if (!anchor) continue;
    const occurrences = gioOccurrencesBetween(anchor, from, to, gioRules, index.calendar);
    if (occurrences.length === 0) continue;
    const generation = index.generation(person.id);
    const relation = relationToClan(index, person);
    for (const occ of occurrences) {
      keyed.push({ jd: solarToJd(occ.date), entry: { ...occ, person, anchor, generation, relation } });
    }
  }
  keyed.sort(
    (a, b) =>
      a.jd - b.jd ||
      (a.entry.generation ?? 1e9) - (b.entry.generation ?? 1e9) ||
      a.entry.person.fullName.localeCompare(b.entry.person.fullName, 'vi'),
  );
  return keyed.map((k) => k.entry);
}

const WEEKDAYS = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'];

/** "Thứ hai"… "Chủ nhật". Tính theo ngày Julius nên không phụ thuộc múi giờ của máy. */
export const weekdayOf = (s: SolarDate) => WEEKDAYS[(solarToJd(s) + 1) % 7]!;

/** "6/12/2026". */
export const formatSolar = (s: SolarDate) => `${s.d}/${s.m}/${s.y}`;

/** "giỗ đầu", "giỗ hết" (năm thứ 2), "năm thứ 15"; null nếu không biết năm mất. */
export function anniversaryText(yearsSinceDeath: number | undefined): string | null {
  if (yearsSinceDeath === undefined || yearsSinceDeath < 1) return null;
  if (yearsSinceDeath === 1) return 'giỗ đầu';
  if (yearsSinceDeath === 2) return 'giỗ hết';
  return `năm thứ ${yearsSinceDeath}`;
}

/** "12/3 âm lịch", "5/2 nhuận âm lịch": ngày âm của ngày mất, dạng gọn. */
export function anchorShortText(anchor: GioAnchor): string {
  return `${anchor.d}/${anchor.m}${anchor.leap ? ' nhuận' : ''} âm lịch`;
}
