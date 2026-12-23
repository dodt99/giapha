import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router';
import type { TreeIndex } from '../../shared/tree-index';
import { useCanEdit } from '../auth';
import { ChartSearch } from '../chart/ChartSearch';
import { ChartView } from '../chart/ChartView';
import { layoutChart } from '../chart/layout';
import { buildClanModel, type ChartBox } from '../chart/model';
import { PersonSheet, SheetButton } from '../chart/PersonSheet';
import { useChartFocus } from '../chart/useChartFocus';
import { loadClanView, openChecker, revealBox, saveClanView, withOverride, type ClanViewState } from '../chart/view-state';
import { Switch } from '../components/form';
import { ButtonLink, PageHeader } from '../components/ui';
import { ChartGate, ChartLegend, ChartNotice, ChartToolbar, ToolButton } from './chart-common';

export function TreePage() {
  return <ChartGate>{(index) => <ClanChart index={index} />}</ChartGate>;
}

function ClanChart({ index }: { index: TreeIndex }) {
  const isAdmin = useCanEdit();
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
      <ChartToolbar>
        <h1 className="sr-only">Phả đồ {clanName}</h1>
        <ChartSearch index={index} onPick={request} className="w-full sm:w-80" />
        <Switch
          label="Chỉ dòng nam"
          checked={view.patrilineal}
          onChange={(patrilineal) => setView((v) => ({ ...v, patrilineal }))}
        />
        <div className="ml-auto flex gap-1.5 sm:ml-0">
          <ToolButton onClick={() => setView((v) => ({ ...v, base: 'open', overrides: {} }))}>Mở tất cả</ToolButton>
          <ToolButton onClick={() => setView((v) => ({ ...v, base: 'closed', overrides: {} }))}>Thu gọn</ToolButton>
        </div>
        <p className="ml-auto hidden text-sm text-stone-500 lg:block">
          {clanName ? `${clanName} · ` : ''}
          {model.home.size} người trong họ
        </p>
      </ChartToolbar>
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
                <Link to={`/pha-do/${missingPerson.id}`} viewTransition className="font-medium underline underline-offset-4">
                  Xem quanh người này
                </Link>
              </span>
            </ChartNotice>
          )}
          {selected ? (
            <PersonSheet index={index} personId={selected.personId} returnTo="/pha-do" onClose={clear}>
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
    <div className="gutter mx-auto w-full max-w-xl space-y-6 py-10">
      <PageHeader
        title="Phả đồ"
        sub={
          empty
            ? 'Gia phả chưa có ai.'
            : 'Chưa chọn thủy tổ nên chưa vẽ được phả đồ dòng họ. Vẫn có thể xem phả đồ quanh từng người từ trang hồ sơ.'
        }
      />
      {isAdmin && (
        <ButtonLink to={empty ? '/nguoi/moi?thuy-to=1' : '/cai-dat'}>{empty ? 'Thêm thủy tổ' : 'Chọn thủy tổ'}</ButtonLink>
      )}
    </div>
  );
}
