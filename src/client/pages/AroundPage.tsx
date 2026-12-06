import { useCallback, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router';
import type { TreeIndex } from '../../shared/tree-index';
import type { Person } from '../../shared/types';
import { ChartSearch } from '../chart/ChartSearch';
import { ChartView } from '../chart/ChartView';
import { layoutChart } from '../chart/layout';
import { buildAroundModel, relativeRowLabel, type ChartBox } from '../chart/model';
import { PersonSheet, SheetButton } from '../chart/PersonSheet';
import { useChartFocus } from '../chart/useChartFocus';
import { revealBox, withOverride } from '../chart/view-state';
import { NotFoundPage } from './NotFoundPage';
import { ChartGate, ChartLegend, ChartNotice } from './chart-common';

export function AroundPage() {
  const { id } = useParams();
  return (
    <ChartGate>
      {(index) => {
        const person = id ? index.person(id) : undefined;
        if (!person) {
          return (
            <div className="px-4 py-6">
              <NotFoundPage what="người này" />
            </div>
          );
        }
        return <AroundChart key={person.id} index={index} person={person} />;
      }}
    </ChartGate>
  );
}

const UP_CHOICES = [1, 2, 3, 4, 5];
const DOWN_CHOICES = [0, 1, 2, 3, 4, 5];

function readInt(value: string | null, choices: number[], fallback: number): number {
  const n = Number(value);
  return value !== null && choices.includes(n) ? n : fallback;
}

function AroundChart({ index, person }: { index: TreeIndex; person: Person }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const up = readInt(params.get('tren'), UP_CHOICES, 3);
  const down = readInt(params.get('duoi'), DOWN_CHOICES, 2);
  const [overrides, setOverrides] = useState<Record<string, boolean>>({});
  const [flash, setFlash] = useState((location.state as { flash?: string } | null)?.flash ?? null);

  const model = useMemo(() => buildAroundModel(index, person.id, { up, down }), [index, person.id, up, down]);
  const isOpen = useMemo(() => {
    if (!model) return null;
    return (box: ChartBox) => overrides[box.key] ?? model.defaultOpen(box);
  }, [model, overrides]);
  const layout = useMemo(() => (model && isOpen ? layoutChart(model, isOpen) : null), [model, isOpen]);

  const reveal = useCallback(
    (box: ChartBox) => {
      if (!model) return;
      const next = revealBox(model, box, 'auto', overrides);
      if (next !== overrides) setOverrides(next);
    },
    [model, overrides],
  );
  const { selected, focus, missing, request, onSelect, clear } = useChartFocus(model, reveal);

  const onToggle = useCallback(
    (box: ChartBox) => {
      if (isOpen) setOverrides((o) => withOverride(o, box.key, !isOpen(box)));
    },
    [isOpen],
  );

  if (!model || !layout) return null;

  const setDepth = (key: 'tren' | 'duoi', value: string) => {
    const next = new URLSearchParams(params);
    next.set(key, value);
    next.delete('nguoi');
    setParams(next, { replace: true });
  };
  const depthQuery = `?tren=${up}&duoi=${down}`;
  const returnTo = `/pha-do/${person.id}${depthQuery}`;
  const focusCardKey = `${model.home.get(person.id)!.key}#0`;
  const selectedHome = selected ? model.home.get(selected.personId) : undefined;
  const missingPerson = missing ? index.person(missing) : undefined;

  function pick(id: string) {
    if (model?.appearances.has(id)) request(id);
    else navigate(`/pha-do/${id}${depthQuery}`);
  }

  const selectClass = 'rounded-lg border-0 bg-white py-1.5 pl-2 pr-7 text-sm ring-1 ring-inset ring-stone-300';

  return (
    <>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-stone-200 bg-white px-3 py-2">
        <div className="flex w-full items-baseline justify-between gap-3 sm:w-auto">
          <h1 className="text-base font-semibold text-brand-900">
            Quanh{' '}
            <Link to={`/nguoi/${person.id}`} className="underline decoration-brand-700/40 hover:decoration-brand-700">
              {person.fullName}
            </Link>
          </h1>
          {index.root && (
            <Link to={`/pha-do?nguoi=${person.id}`} className="shrink-0 text-sm text-brand-800 underline sm:hidden">
              Phả đồ dòng họ
            </Link>
          )}
        </div>
        <ChartSearch index={index} onPick={pick} className="w-full sm:w-64" />
        <label className="inline-flex items-center gap-1.5 text-sm">
          Phía trên
          <select className={selectClass} value={up} onChange={(e) => setDepth('tren', e.target.value)}>
            {UP_CHOICES.map((n) => (
              <option key={n} value={n}>
                {n} đời
              </option>
            ))}
          </select>
        </label>
        <label className="inline-flex items-center gap-1.5 text-sm">
          Phía dưới
          <select className={selectClass} value={down} onChange={(e) => setDepth('duoi', e.target.value)}>
            {DOWN_CHOICES.map((n) => (
              <option key={n} value={n}>
                {n} đời
              </option>
            ))}
          </select>
        </label>
        {index.root && (
          <Link to={`/pha-do?nguoi=${person.id}`} className="ml-auto hidden text-sm text-brand-800 underline sm:inline">
            Phả đồ dòng họ
          </Link>
        )}
      </div>
      <div className="relative min-h-0 flex-1">
        <ChartView
          layout={layout}
          index={index}
          rootKey={model.root.key}
          homeCardKey={focusCardKey}
          homeLabel={`Về ${person.fullName}`}
          homePlacement="center"
          selectedKey={selected?.cardKey ?? null}
          markedKey={focusCardKey}
          focus={focus}
          rowLabel={(depth) => relativeRowLabel(depth - model.focusDepth)}
          onSelect={onSelect}
          onToggle={onToggle}
        >
          {flash && <ChartNotice onClose={() => setFlash(null)}>{flash}</ChartNotice>}
          {missingPerson && (
            <ChartNotice tone="info" onClose={clear}>
              <strong>{missingPerson.fullName}</strong> không có trên phả đồ này.{' '}
              <Link to={`/pha-do/${missingPerson.id}${depthQuery}`} className="text-brand-800 underline">
                Xem quanh người này
              </Link>
            </ChartNotice>
          )}
          {selected ? (
            <PersonSheet
              key={selected.personId}
              index={index}
              personId={selected.personId}
              returnTo={returnTo}
              showAround={selected.personId !== person.id}
              onClose={clear}
            >
              {selectedHome && selected.cardKey !== `${selectedHome.key}#0` && (
                <SheetButton onClick={() => request(selected.personId)}>Tới nhánh của người này</SheetButton>
              )}
            </PersonSheet>
          ) : (
            <ChartLegend />
          )}
        </ChartView>
      </div>
    </>
  );
}
