import { Link } from 'react-router';
import { anchorShortText, anniversaryText, formatSolar, weekdayOf, type GioEntry } from '../../shared/gio-list';
import { canChiOfYear, solarToJd, solarToLunar, type SolarDate } from '../../shared/lunar';
import type { TreeIndex } from '../../shared/tree-index';
import { relativeDayText, type GioDay } from '../gio-view';
import { Badge, GenderDot } from './tree';

/** "ngày 29/10 âm lịch" (ngày âm của chính ngày giỗ). */
function lunarDayText(date: SolarDate, index: TreeIndex): string | null {
  const l = solarToLunar(date, index.calendar);
  return l ? `${l.d}/${l.m}${l.leap ? ' nhuận' : ''} âm lịch` : null;
}

function EntryRow({ entry, compact }: { entry: GioEntry; compact: boolean }) {
  const { person, anchor, generation, relation, yearsSinceDeath, tienThuong } = entry;
  const nth = anniversaryText(yearsSinceDeath);
  const special = yearsSinceDeath === 1 || yearsSinceDeath === 2;
  const deathYear = anchor.deathYear !== undefined ? ` năm ${canChiOfYear(anchor.deathYear)} (${anchor.deathYear})` : '';
  const details = compact
    ? [relation]
    : [
        relation,
        `mất ${anchorShortText(anchor)}${deathYear}`,
        nth && !special ? nth : null,
        `tiên thường ${weekdayOf(tienThuong).toLowerCase()} ${formatSolar(tienThuong)}`,
      ];
  const detailText = details.filter(Boolean).join(' · ');
  return (
    <li className="py-1.5">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <Link to={`/nguoi/${person.id}`} className="inline-flex items-center gap-1.5 font-medium text-brand-800 hover:underline">
          <GenderDot gender={person.gender} />
          {person.fullName}
        </Link>
        {generation !== undefined && <span className="text-sm text-stone-500">đời {generation}</span>}
        {special && <Badge tone="amber">{nth}</Badge>}
      </div>
      {detailText && <p className="text-sm text-stone-600">{detailText}</p>}
    </li>
  );
}

/** Danh sách ngày giỗ gom theo ngày. */
export function GioDayList({
  days,
  index,
  today,
  compact = false,
}: {
  days: readonly GioDay[];
  index: TreeIndex;
  today: SolarDate;
  /** Bản gọn cho trang chủ: không có ngày mất, tiên thường. */
  compact?: boolean;
}) {
  return (
    <ol className="divide-y divide-stone-200">
      {days.map((day) => {
        const isToday = solarToJd(day.date) === solarToJd(today);
        const lunar = lunarDayText(day.date, index);
        return (
          <li key={day.key} id={`ngay-${day.key}`} className="scroll-mt-20 py-3 first:pt-0 last:pb-0">
            <div className="flex flex-wrap items-baseline gap-x-2">
              <h3 className={`font-semibold ${isToday ? 'text-brand-800' : 'text-stone-900'}`}>
                {weekdayOf(day.date)}, {formatSolar(day.date)}
              </h3>
              {lunar && <span className="text-sm text-stone-600">{lunar} ·</span>}
              <span className={`text-sm ${isToday ? 'font-medium text-brand-800' : 'text-stone-500'}`}>
                {relativeDayText(day.date, today)}
              </span>
            </div>
            <ul className="mt-1 pl-1">
              {day.entries.map((entry) => (
                <EntryRow key={`${entry.person.id}-${entry.lunarYear}`} entry={entry} compact={compact} />
              ))}
            </ul>
          </li>
        );
      })}
    </ol>
  );
}
