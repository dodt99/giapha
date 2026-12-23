import { anchorShortText, anniversaryText, formatSolar, weekdayOf, type GioEntry } from '../../shared/gio-list';
import { canChiOfYear, solarToJd, solarToLunar, type SolarDate } from '../../shared/lunar';
import type { TreeIndex } from '../../shared/tree-index';
import { relativeDayText, type GioDay } from '../gio-view';
import { Badge, PersonNameLink } from './tree';

/** Tờ lịch nhỏ ghi ngày âm (giỗ nhớ theo ngày âm); hôm nay thì nền đỏ son. */
function LunarTile({ date, index, isToday }: { date: SolarDate; index: TreeIndex; isToday: boolean }) {
  const lunar = solarToLunar(date, index.calendar);
  return (
    <div
      className={`flex h-14 w-16 shrink-0 flex-col items-center justify-center rounded-xl tabular-nums ${
        isToday ? 'bg-brand-700 text-white' : 'bg-stone-100'
      }`}
    >
      <span className="text-lg leading-6 font-semibold">{lunar ? `${lunar.d}/${lunar.m}` : `${date.d}/${date.m}`}</span>
      <span className={`text-xs ${isToday ? 'text-white/85' : 'text-stone-500'}`}>
        {lunar ? (lunar.leap ? 'âm, nhuận' : 'âm lịch') : 'dương lịch'}
      </span>
    </div>
  );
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
    <li>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <PersonNameLink person={person} />
        {generation !== undefined && <span className="text-sm text-stone-500">đời {generation}</span>}
        {special && <Badge tone="amber">{nth}</Badge>}
      </div>
      {detailText && <p className="pl-4 text-sm text-stone-500">{detailText}</p>}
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
    <ol className="divide-y divide-stone-950/6">
      {days.map((day) => {
        const isToday = solarToJd(day.date) === solarToJd(today);
        return (
          <li key={day.key} id={`ngay-${day.key}`} className="flex scroll-mt-20 gap-4 py-4 first:pt-0 last:pb-0">
            <LunarTile date={day.date} index={index} isToday={isToday} />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
                <h3 className="text-stone-600">
                  {weekdayOf(day.date)}, {formatSolar(day.date)}
                </h3>
                <span className={isToday ? 'font-medium text-brand-700' : 'text-stone-500'}>
                  {relativeDayText(day.date, today)}
                </span>
              </div>
              <ul className="mt-1.5 space-y-2.5">
                {day.entries.map((entry) => (
                  <EntryRow key={`${entry.person.id}-${entry.lunarYear}`} entry={entry} compact={compact} />
                ))}
              </ul>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
