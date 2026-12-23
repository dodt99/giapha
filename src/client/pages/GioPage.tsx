import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { gioAnchorOf } from '../../shared/gio';
import { branchMembers, formatSolar, gioEntriesBetween } from '../../shared/gio-list';
import { formatIsoDate, solarToJd, solarToLunar, type SolarDate } from '../../shared/lunar';
import type { TreeIndex } from '../../shared/tree-index';
import type { Person } from '../../shared/types';
import { CalendarLinkCard } from '../components/CalendarLinkCard';
import { Dialog, Segmented } from '../components/form';
import { GioDayList } from '../components/GioList';
import { ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon, CloseIcon } from '../components/icons';
import { PersonPicker } from '../components/PersonPicker';
import { PersonNameLink, TreeGate } from '../components/tree';
import { Button, Card, PageHeader } from '../components/ui';
import { todaySolar, uncapitalize } from '../format';
import {
  fullDateText,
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
    // Đổi bộ lọc thì giữ nguyên chỗ đang xem, không cuộn lên đầu trang
    setParams(next, { replace: true, preventScrollReset: true });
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
    <section className="mx-auto max-w-3xl space-y-6">
      <PageHeader title="Ngày giỗ" sub={`Hôm nay là ${uncapitalize(fullDateText(today, index.calendar))}`} />

      <div className="flex flex-wrap items-center gap-3">
        <Segmented<GioView>
          label="Khoảng thời gian"
          value={view.view}
          options={VIEW_OPTIONS}
          onChange={(v) => update({ xem: v === '30' ? null : v, thang: null })}
        />
        {head ? (
          <span className="inline-flex min-h-11 animate-fade items-center gap-1 rounded-xl bg-brand-100 py-1 pr-1.5 pl-4 text-brand-900">
            <span>
              Chi <strong className="font-semibold">{head.fullName}</strong>
            </span>
            <button
              type="button"
              onClick={() => update({ chi: null })}
              className="flex size-8 items-center justify-center rounded-lg transition-colors hover:bg-brand-200"
              aria-label="Bỏ lọc theo chi"
            >
              <CloseIcon className="size-4" />
            </button>
          </span>
        ) : (
          <Button variant="secondary" onClick={() => setChoosingBranch(true)}>
            Lọc theo chi…
          </Button>
        )}
      </div>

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
            <p className="mb-4 text-sm text-stone-500">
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
  const navButton =
    'flex size-10 items-center justify-center rounded-full text-stone-600 transition hover:bg-stone-100 hover:text-stone-900 active:scale-90 focus-visible:outline-2 focus-visible:outline-stone-900';

  return (
    <Card className="space-y-3 p-3 sm:p-5" padded={false}>
      <div className="flex items-center justify-between gap-2">
        <button type="button" className={navButton} onClick={() => onMonth(shiftMonth(month, -1))} aria-label="Tháng trước">
          <ChevronLeftIcon />
        </button>
        <div className="text-center">
          <h2 className="text-lg font-semibold tracking-tight">
            Tháng {month.m}/{month.y}
          </h2>
          {!isCurrent && (
            <button type="button" className="text-sm text-stone-600 underline underline-offset-4 hover:text-stone-900" onClick={() => onMonth({ y: today.y, m: today.m })}>
              Về tháng này
            </button>
          )}
        </div>
        <button type="button" className={navButton} onClick={() => onMonth(shiftMonth(month, 1))} aria-label="Tháng sau">
          <ChevronRightIcon />
        </button>
      </div>
      <table className="w-full table-fixed border-collapse text-center tabular-nums">
        <thead>
          <tr className="text-xs text-stone-500">
            {WEEKDAY_HEADERS.map((d) => (
              <th key={d} scope="col" className="py-1.5 font-medium">
                {d}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {monthGrid(month.y, month.m).map((week, w) => (
            <tr key={w}>
              {week.map((date, i) => {
                if (!date) return <td key={i} />;
                const key = formatIsoDate(date);
                const n = counts.get(key) ?? 0;
                const lunar = solarToLunar(date, index.calendar);
                const lunarText = lunar ? (lunar.d === 1 ? `${lunar.d}/${lunar.m}${lunar.leap ? 'n' : ''}` : String(lunar.d)) : '';
                const isToday = solarToJd(date) === todayJd;
                const content = (
                  <>
                    <span className="block font-medium">{date.d}</span>
                    <span
                      className={`block text-[11px] leading-4 ${
                        isToday ? 'text-white/80' : lunar?.d === 1 ? 'font-semibold text-brand-700' : 'text-stone-500'
                      }`}
                    >
                      {lunarText}
                    </span>
                    <span className="mt-1 flex h-1.5 items-center justify-center gap-0.5" aria-hidden="true">
                      {Array.from({ length: n > 4 ? 1 : n }, (_, k) => (
                        <span key={k} className={`size-1.5 rounded-full ${isToday ? 'bg-white' : 'bg-brand-700'}`} />
                      ))}
                      {n > 4 && (
                        <span className={`text-[11px] leading-none font-semibold ${isToday ? '' : 'text-brand-700'}`}>×{n}</span>
                      )}
                    </span>
                  </>
                );
                const base = `block h-full w-full rounded-xl px-0.5 py-1.5 ${isToday ? 'bg-stone-900 text-white' : ''}`;
                return (
                  <td key={i} className="h-16 p-0.5 align-top">
                    {n > 0 ? (
                      <button
                        type="button"
                        className={`${base} transition active:scale-95 ${isToday ? 'hover:bg-stone-700' : 'bg-brand-50 hover:bg-brand-100'}`}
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
      <p className="px-1 text-xs text-stone-500">Số nhỏ là ngày âm lịch; mỗi chấm đỏ là một người có giỗ. Bấm vào ngày để xem.</p>
    </Card>
  );
}

function MissingDeaths({ persons }: { persons: Person[] }) {
  return (
    <details className="group rounded-2xl bg-white ring-1 ring-stone-950/6">
      <summary className="flex cursor-pointer items-center gap-3 rounded-2xl px-5 py-4 text-stone-600 transition-colors hover:text-stone-900 focus-visible:outline-2 focus-visible:outline-stone-900 sm:px-6">
        <span className="flex-1">
          {persons.length} người đã mất chưa đủ ngày, tháng mất nên chưa tính được ngày giỗ
        </span>
        <ChevronDownIcon className="size-4 transition-transform duration-200 group-open:rotate-180" />
      </summary>
      <ul className="flex flex-wrap gap-x-5 gap-y-2.5 px-5 pb-5 sm:px-6">
        {persons.slice(0, 200).map((p) => (
          <li key={p.id}>
            <PersonNameLink person={p} />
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
      <p className="text-stone-600">
        Chọn người đứng đầu chi. Danh sách gồm người đó, con cháu và vợ/chồng của họ.
      </p>
      {suggestions.length > 0 && (
        <div className="space-y-2">
          <p className="text-sm font-medium">Các con của thủy tổ</p>
          <div className="flex flex-wrap gap-2">
            {suggestions.map((p) => (
              <Button key={p.id} variant="secondary" size="sm" onClick={() => onPick(p.id)}>
                {p.fullName}
              </Button>
            ))}
          </div>
        </div>
      )}
      <div className="space-y-2">
        <p className="text-sm font-medium">Hoặc tìm người khác</p>
        <PersonPicker index={index} value={null} onChange={(id) => id && onPick(id)} />
      </div>
      <div className="flex justify-end">
        <Button variant="quiet" onClick={onClose}>
          Hủy
        </Button>
      </div>
    </Dialog>
  );
}
