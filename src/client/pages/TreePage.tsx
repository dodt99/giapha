import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router';
import type { TreeIndex } from '../../shared/tree-index';
import { useCurrentUser } from '../auth';
import { ChartSearch } from '../chart/ChartSearch';
import { ChartView } from '../chart/ChartView';
import { layoutChart } from '../chart/layout';
import { buildClanModel, type ChartBox } from '../chart/model';
import { PersonSheet, SheetButton } from '../chart/PersonSheet';
import { useChartFocus } from '../chart/useChartFocus';
import { loadClanView, openChecker, revealBox, saveClanView, withOverride, type ClanViewState } from '../chart/view-state';
import { ChartGate, ChartLegend, ChartNotice, ToolButton } from './chart-common';

export function TreePage() {
  return <ChartGate>{(index) => <ClanChart index={index} />}</ChartGate>;
}

function ClanChart({ index }: { index: TreeIndex }) {
  const isAdmin = useCurrentUser().role === 'admin';
  const location = useLocation();
  const [view, setView] = useState<ClanViewState>(loadClanView);
  useEffect(() => saveClanView(view), [view]);
  const [flash, setFlash] = useState((location.state as { flash?: string } | null)?.flash ?? null);

  // Mở sẵn các hàng sao cho phả đồ không rộng quá khoảng 2,5 lần màn hình.
  const [autoOpenWidth] = useState(() => Math.max(1200, Math.round(window.innerWidth * 2.5)));
  const model = useMemo(
    () => buildClanModel(index, { patrilineal: view.patrilineal, autoOpenWidth }),
    [index, view.patrilineal, autoOpenWidth],
  );
  const isOpen = useMemo(
    () => (model ? openChecker(model, view.base, view.overrides) : null),
    [model, view.base, view.overrides],
  );
  const layout = useMemo(() => (model && isOpen ? layoutChart(model, isOpen) : null), [model, isOpen]);

  const reveal = useCallback(
    (box: ChartBox) => {
      if (!model) return;
      const overrides = revealBox(model, box, view.base, view.overrides);
      if (overrides !== view.overrides) setView({ ...view, overrides });
    },
    [model, view],
  );
  const { selected, focus, missing, request, onSelect, clear } = useChartFocus(model, reveal);

  const onToggle = useCallback(
    (box: ChartBox) => {
      if (!isOpen) return;
      setView((v) => ({ ...v, overrides: withOverride(v.overrides, box.key, !isOpen(box)) }));
    },
    [isOpen],
  );

  if (!model || !layout) return <NoRoot index={index} isAdmin={isAdmin} />;

  const selectedHome = selected ? model.home.get(selected.personId) : undefined;
  const missingPerson = missing ? index.person(missing) : undefined;
  const { clanName } = index.tree.settings;

  return (
    <>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-stone-200 bg-white px-3 py-2">
        <h1 className="sr-only">Phả đồ {clanName}</h1>
        <ChartSearch index={index} onPick={request} className="w-full sm:w-80" />
        <label className="inline-flex cursor-pointer items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="size-4 accent-brand-700"
            checked={view.patrilineal}
            onChange={(e) => setView((v) => ({ ...v, patrilineal: e.target.checked }))}
          />
          Chỉ dòng nam
        </label>
        <div className="flex gap-1.5">
          <ToolButton onClick={() => setView((v) => ({ ...v, base: 'open', overrides: {} }))}>Mở tất cả</ToolButton>
          <ToolButton onClick={() => setView((v) => ({ ...v, base: 'closed', overrides: {} }))}>Thu gọn</ToolButton>
        </div>
        <p className="ml-auto hidden text-sm text-stone-500 lg:block">
          {clanName ? `${clanName} · ` : ''}
          {model.home.size} người trong họ
        </p>
      </div>
      <div className="relative min-h-0 flex-1">
        <ChartView
          layout={layout}
          index={index}
          rootKey={model.root.key}
          homeCardKey={`${model.root.key}#0`}
          homeLabel="Về thủy tổ"
          homePlacement="top"
          selectedKey={selected?.cardKey ?? null}
          focus={focus}
          rowLabel={(depth) => `Đời ${depth + 1}`}
          onSelect={onSelect}
          onToggle={onToggle}
        >
          {flash && <ChartNotice onClose={() => setFlash(null)}>{flash}</ChartNotice>}
          {missingPerson && (
            <ChartNotice tone="info" onClose={clear}>
              <strong>{missingPerson.fullName}</strong> không có trên phả đồ dòng họ
              {view.patrilineal ? ' khi chỉ xem dòng nam' : ' (chưa nối được với thủy tổ)'}.{' '}
              <span className="mt-2 flex flex-wrap gap-2">
                {view.patrilineal && (
                  <ToolButton
                    onClick={() => {
                      setView((v) => ({ ...v, patrilineal: false }));
                      request(missingPerson.id);
                    }}
                  >
                    Hiện cả bên ngoại
                  </ToolButton>
                )}
                <Link to={`/pha-do/${missingPerson.id}`} className="text-brand-800 underline">
                  Xem quanh người này
                </Link>
              </span>
            </ChartNotice>
          )}
          {selected ? (
            <PersonSheet key={selected.personId} index={index} personId={selected.personId} returnTo="/pha-do" onClose={clear}>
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

function NoRoot({ index, isAdmin }: { index: TreeIndex; isAdmin: boolean }): ReactNode {
  const empty = index.tree.persons.length === 0;
  return (
    <div className="mx-auto w-full max-w-xl space-y-3 px-4 py-8">
      <h1 className="text-2xl font-bold text-brand-900">Phả đồ</h1>
      {empty ? (
        <p>Gia phả chưa có ai.</p>
      ) : (
        <p>Chưa chọn thủy tổ nên chưa vẽ được phả đồ dòng họ. Vẫn có thể xem phả đồ quanh từng người từ trang hồ sơ.</p>
      )}
      {isAdmin && (
        <Link
          to={empty ? '/nguoi/moi?thuy-to=1' : '/cai-dat'}
          className="inline-block rounded-lg bg-brand-700 px-4 py-2.5 font-medium text-white hover:bg-brand-800"
        >
          {empty ? 'Thêm thủy tổ' : 'Chọn thủy tổ'}
        </Link>
      )}
    </div>
  );
}
