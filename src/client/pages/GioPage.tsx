import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { gioAnchorOf } from '../../shared/gio';
import { branchMembers, formatSolar, gioEntriesBetween, weekdayOf } from '../../shared/gio-list';
import { canChiOfYear, formatIsoDate, solarToJd, solarToLunar, type SolarDate } from '../../shared/lunar';
import type { TreeIndex } from '../../shared/tree-index';
import type { Person } from '../../shared/types';
import { CalendarLinkCard } from '../components/CalendarLinkCard';
import { Dialog, Segmented } from '../components/form';
import { GioDayList } from '../components/GioList';
import { PersonPicker } from '../components/PersonPicker';
import { GenderDot, TreeGate } from '../components/tree';
import { Button, Card, ErrorBox } from '../components/ui';
import { todaySolar } from '../format';
import {
  gioRange,
  groupByDay,
  monthGrid,
  monthParam,
  readGioParams,
  shiftMonth,
  type GioDay,
  type GioView,
} from '../gio-view';

export function GioPage() {
  return <TreeGate>{(index) => <GioOverview index={index} />}</TreeGate>;
}

const VIEW_OPTIONS = [
  { value: '30', label: '30 ngày tới' },
  { value: '90', label: '90 ngày tới' },
  { value: 'thang', label: 'Theo tháng' },
] as const;

function lunarTodayText(today: SolarDate, index: TreeIndex): string {
  const l = solarToLunar(today, index.calendar);
  if (!l) return '';
  return ` · ngày ${l.d} tháng ${l.m}${l.leap ? ' nhuận' : ''} năm ${canChiOfYear(l.y)} âm lịch`;
}

function GioOverview({ index }: { index: TreeIndex }) {
  const [params, setParams] = useSearchParams();
  const [today] = useState(todaySolar);
  const view = readGioParams(params, today);
  const head = view.chi ? index.person(view.chi) : undefined;
  const [choosingBranch, setChoosingBranch] = useState(false);

  const update = (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes)) {
      if (value === null) next.delete(key);
      else next.set(key, value);
    }
    setParams(next, { replace: true });
  };

  const members = useMemo(() => (head ? branchMembers(index, head.id) : undefined), [index, head]);
  const { y: monthY, m: monthM } = view.month;
  const days = useMemo(() => {
    const { from, to } = gioRange({ view: view.view, month: { y: monthY, m: monthM }, chi: null }, today);
    return groupByDay(gioEntriesBetween(index, from, to, members));
  }, [index, view.view, monthY, monthM, today, members]);
  const count = days.reduce((n, d) => n + d.entries.length, 0);

  // Người đã mất nhưng chưa đủ ngày, tháng mất để tính giỗ.
  const missing = useMemo(
    () =>
      index.tree.persons.filter(
        (p) =>
          (p.living === 'deceased' || p.death) &&
          (!members || members.has(p.id)) &&
          !gioAnchorOf(p.death, index.calendar),
      ),
    [index, members],
  );

  const emptyText =
    view.view === 'thang'
      ? `Không có ngày giỗ nào trong tháng ${view.month.m}/${view.month.y}.`
      : `Không có ngày giỗ nào trong ${view.view} ngày tới.`;

  return (
    <section className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-brand-900">Ngày giỗ</h1>
        <p className="mt-1 text-stone-600">
          Hôm nay {weekdayOf(today).toLowerCase()}, {formatSolar(today)}
          {lunarTodayText(today, index)}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Segmented<GioView>
          label="Khoảng thời gian"
          value={view.view}
          options={VIEW_OPTIONS}
          onChange={(v) => update({ xem: v === '30' ? null : v, thang: null })}
        />
        {head ? (
          <span className="inline-flex items-center gap-2 rounded-lg bg-brand-50 py-1.5 pl-3 pr-1.5 ring-1 ring-brand-100">
            <span>
              Chi <strong>{head.fullName}</strong>
            </span>
            <button
              type="button"
              onClick={() => update({ chi: null })}
              className="rounded-md px-2 py-0.5 text-brand-800 hover:bg-brand-100"
              aria-label="Bỏ lọc theo chi"
            >
              ✕
            </button>
          </span>
        ) : (
          <Button variant="secondary" className="py-2" onClick={() => setChoosingBranch(true)}>
            Lọc theo chi…
          </Button>
        )}
      </div>

      {view.chi && !head && (
        <ErrorBox>
          Không tìm thấy người đứng đầu chi này, có thể đã bị xóa khỏi gia phả. Đang hiện ngày giỗ của cả họ.
        </ErrorBox>
      )}

      {view.view === 'thang' && (
        <MonthCalendar
          month={view.month}
          days={days}
          today={today}
          index={index}
          onMonth={(m) => update({ thang: monthParam(m) })}
        />
      )}

      <Card>
        {count === 0 ? (
          <p className="text-stone-600">{emptyText}</p>
        ) : (
          <>
            <p className="mb-3 text-sm text-stone-500">
              {count} lần giỗ{head ? ` trong chi ${head.fullName}` : ''}
            </p>
            <GioDayList days={days} index={index} today={today} />
          </>
        )}
      </Card>

      {missing.length > 0 && <MissingDeaths persons={missing} />}

      <CalendarLinkCard branchHead={head} />

      {choosingBranch && (
        <BranchDialog
          index={index}
          onClose={() => setChoosingBranch(false)}
          onPick={(id) => {
            setChoosingBranch(false);
            update({ chi: id });
          }}
        />
      )}
    </section>
  );
}

const WEEKDAY_HEADERS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

/** Lịch một tháng: ngày dương, ngày âm, đánh dấu ngày có giỗ; bấm để cuộn tới ngày đó. */
function MonthCalendar({
  month,
  days,
  today,
  index,
  onMonth,
}: {
  month: { y: number; m: number };
  days: readonly GioDay[];
  today: SolarDate;
  index: TreeIndex;
  onMonth: (m: { y: number; m: number }) => void;
}) {
  const counts = new Map(days.map((d) => [d.key, d.entries.length]));
  const todayJd = solarToJd(today);
  const isCurrent = month.y === today.y && month.m === today.m;
  const navButton = 'rounded-lg px-3 py-1.5 text-brand-800 ring-1 ring-inset ring-stone-300 hover:bg-stone-50';

  return (
    <Card className="space-y-3" padded={false}>
      <div className="flex items-center justify-between gap-2 px-4 pt-4">
        <button type="button" className={navButton} onClick={() => onMonth(shiftMonth(month, -1))} aria-label="Tháng trước">
          ‹
        </button>
        <div className="text-center">
          <h2 className="font-semibold text-brand-900">
            Tháng {month.m}/{month.y}
          </h2>
          {!isCurrent && (
            <button type="button" className="text-sm text-brand-800 underline" onClick={() => onMonth({ y: today.y, m: today.m })}>
              Về tháng này
            </button>
          )}
        </div>
        <button type="button" className={navButton} onClick={() => onMonth(shiftMonth(month, 1))} aria-label="Tháng sau">
          ›
        </button>
      </div>
      <table className="w-full table-fixed border-collapse text-center">
        <thead>
          <tr className="text-xs text-stone-500">
            {WEEKDAY_HEADERS.map((d) => (
              <th key={d} scope="col" className="pb-1 font-medium">
                {d}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {monthGrid(month.y, month.m).map((week, w) => (
            <tr key={w}>
              {week.map((date, i) => {
                if (!date) return <td key={i} className="border-t border-stone-100" />;
                const key = formatIsoDate(date);
                const n = counts.get(key) ?? 0;
                const lunar = solarToLunar(date, index.calendar);
                const lunarText = lunar ? (lunar.d === 1 ? `${lunar.d}/${lunar.m}${lunar.leap ? 'n' : ''}` : String(lunar.d)) : '';
                const isToday = solarToJd(date) === todayJd;
                const content = (
                  <>
                    <span className={`block font-medium ${isToday ? 'text-brand-800' : 'text-stone-900'}`}>{date.d}</span>
                    <span className={`block text-[11px] ${lunar?.d === 1 ? 'font-semibold text-brand-700' : 'text-stone-500'}`}>
                      {lunarText}
                    </span>
                    {n > 0 && (
                      <span className="mx-auto mt-0.5 block w-fit rounded-full bg-amber-500 px-1.5 text-[11px] font-semibold leading-4 text-white">
                        {n}
                      </span>
                    )}
                  </>
                );
                const base = `block h-full w-full rounded-lg px-0.5 py-1.5 ${isToday ? 'ring-2 ring-inset ring-brand-600' : ''}`;
                return (
                  <td key={i} className="h-16 border-t border-stone-100 p-0.5 align-top">
                    {n > 0 ? (
                      <button
                        type="button"
                        className={`${base} bg-amber-50 hover:bg-amber-100`}
                        aria-label={`${formatSolar(date)}: ${n} ngày giỗ`}
                        onClick={() => document.getElementById(`ngay-${key}`)?.scrollIntoView({ behavior: 'smooth' })}
                      >
                        {content}
                      </button>
                    ) : (
                      <div className={base}>{content}</div>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="px-4 pb-3 text-xs text-stone-500">Số nhỏ là ngày âm lịch; số trong ô màu cam là số người có giỗ.</p>
    </Card>
  );
}

function MissingDeaths({ persons }: { persons: Person[] }) {
  return (
    <details className="rounded-xl bg-white px-5 py-4 shadow-sm ring-1 ring-stone-200">
      <summary className="cursor-pointer text-stone-700">
        {persons.length} người đã mất chưa đủ ngày, tháng mất nên chưa tính được ngày giỗ
      </summary>
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5">
        {persons.slice(0, 200).map((p) => (
          <li key={p.id}>
            <Link to={`/nguoi/${p.id}`} className="inline-flex items-center gap-1.5 text-brand-800 hover:underline">
              <GenderDot gender={p.gender} />
              {p.fullName}
            </Link>
          </li>
        ))}
        {persons.length > 200 && <li className="text-stone-500">và {persons.length - 200} người khác</li>}
      </ul>
    </details>
  );
}

/** Chọn người đứng đầu chi: gợi ý các con của thủy tổ, hoặc tìm bất kỳ ai. */
function BranchDialog({
  index,
  onClose,
  onPick,
}: {
  index: TreeIndex;
  onClose: () => void;
  onPick: (id: string) => void;
}) {
  const suggestions: Person[] = [];
  if (index.root) {
    for (const union of index.unionsOf(index.root.id)) {
      for (const link of index.childrenOf(union.id)) {
        const child = index.person(link.childId);
        if (child && link.kind !== 'step' && !suggestions.includes(child)) suggestions.push(child);
      }
    }
  }
  return (
    <Dialog open onClose={onClose} title="Xem ngày giỗ của một chi">
      <p className="text-stone-700">
        Chọn người đứng đầu chi. Danh sách gồm người đó, con cháu và vợ/chồng của họ.
      </p>
      {suggestions.length > 0 && (
        <div className="space-y-2">
          <p className="text-sm font-medium text-stone-600">Các con của thủy tổ</p>
          <div className="flex flex-wrap gap-2">
            {suggestions.map((p) => (
              <Button key={p.id} variant="secondary" className="py-1.5" onClick={() => onPick(p.id)}>
                {p.fullName}
              </Button>
            ))}
          </div>
        </div>
      )}
      <div className="space-y-2">
        <p className="text-sm font-medium text-stone-600">Hoặc tìm người khác</p>
        <PersonPicker index={index} value={null} onChange={(id) => id && onPick(id)} />
      </div>
      <div className="flex justify-end">
        <Button variant="secondary" onClick={onClose}>
          Hủy
        </Button>
      </div>
    </Dialog>
  );
}
