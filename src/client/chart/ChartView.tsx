import { memo, useCallback, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { lifeSpan, type TreeIndex } from '../../shared/tree-index';
import type { Person } from '../../shared/types';
import { intersects, ROW_GAP, ROW_H, type ChartLayout, type PlacedBox, type PlacedCard, type Rect } from './layout';
import type { ChartBox } from './model';
import { usePanZoom } from './usePanZoom';
import { centerOn, containsRect, expandRect, fitTransform, visibleRect, type Transform } from './viewport';

/** Yêu cầu đưa một thẻ vào giữa màn hình (mỗi lần yêu cầu một `nonce` mới). */
export interface FocusRequest {
  cardKey: string;
  nonce: number;
}

interface ChartViewProps {
  layout: ChartLayout;
  index: TreeIndex;
  /** Hộp giữ nguyên vị trí trên màn hình khi phả đồ thay đổi (thường là gốc). */
  rootKey: string;
  /** Thẻ "nhà": vị trí ban đầu và nút quay về. */
  homeCardKey: string;
  homeLabel: string;
  /** Vị trí ban đầu khi phả đồ quá lớn: thẻ nhà ở sát mép trên hay giữa màn hình. */
  homePlacement: 'top' | 'center';
  selectedKey: string | null;
  /** Thẻ đánh dấu cố định (người đang xem). */
  markedKey?: string | null;
  focus: FocusRequest | null;
  rowLabel: (depth: number) => string | null;
  onSelect: (card: PlacedCard | null) => void;
  onToggle: (box: ChartBox) => void;
  /** Nội dung nổi trên phả đồ (bảng thông tin, chú thích…). */
  children?: ReactNode;
}

/** Tỉ lệ dễ đọc khi đưa một người vào giữa. */
const readableScale = (w: number) => (w < 640 ? 0.8 : 1);

export function ChartView({
  layout,
  index,
  rootKey,
  homeCardKey,
  homeLabel,
  homePlacement,
  selectedKey,
  markedKey = null,
  focus,
  rowLabel,
  onSelect,
  onToggle,
  children,
}: ChartViewProps) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const worldRef = useRef<HTMLDivElement>(null);
  const rulerRef = useRef<HTMLDivElement>(null);
  /** Vùng (tọa độ phả đồ) đang được vẽ; rộng hơn màn hình để kéo không bị trống. */
  const [win, setWin] = useState<Rect | null>(null);
  const winRef = useRef<Rect | null>(null);

  const onChange = useCallback((t: Transform) => {
    const vp = viewportRef.current;
    if (!vp) return;
    const w = vp.clientWidth;
    const h = vp.clientHeight;
    const v = visibleRect(t, w, h);
    const win = winRef.current;
    // Vẽ lại vùng mới khi kéo ra ngoài vùng đã vẽ, hoặc khi vừa phóng to lại sau khi
    // thu nhỏ (vùng đã vẽ quá lớn so với màn hình, vẽ thừa nhiều thẻ).
    if (!win || !containsRect(win, v) || win.w * win.h > 16 * v.w * v.h) {
      winRef.current = expandRect(v, 0.75);
      setWin(winRef.current);
    }
    // Nhãn hàng (đời) bám theo phả đồ theo chiều dọc, luôn nằm sát mép trái, ở khoảng
    // trống phía trên hàng để không che thẻ.
    const crowded = ROW_H * t.k < 24;
    for (const el of rulerRef.current?.children ?? []) {
      const y = (Number((el as HTMLElement).dataset.y) - ROW_GAP / 2) * t.k + t.y - 9;
      (el as HTMLElement).style.transform = `translateY(${y}px)`;
      (el as HTMLElement).style.visibility = crowded || y < -2 || y > h ? 'hidden' : 'visible';
    }
  }, []);

  const pz = usePanZoom({ viewport: viewportRef, world: worldRef, bounds: layout.bounds, onChange });

  const shown = useRef<ChartLayout | null>(null);
  const handledFocus = useRef(0);
  /** Hộp vừa bấm mở/thu gọn: giữ nguyên chỗ trên màn hình để không bị "nhảy". */
  const anchorRef = useRef<string | null>(null);

  const placeHome = useCallback(
    (w: number, h: number) => {
      const fit = fitTransform(layout.bounds, w, h, 1);
      const home = layout.cardByKey.get(homeCardKey);
      if (fit.k >= 0.55 || !home) return fit;
      return centerOn(home, w, h, readableScale(w), homePlacement === 'top' ? 24 : undefined);
    },
    [layout, homeCardKey, homePlacement],
  );

  const sync = useCallback(() => {
    const { w, h } = pz.size();
    if (!w || !h) return;
    const prev = shown.current;
    if (prev !== layout) {
      shown.current = layout;
      if (!prev) {
        pz.set(placeHome(w, h));
      } else {
        // Giữ hộp neo đứng yên: dời khung nhìn đúng bằng độ dời của hộp.
        const key = anchorRef.current ?? rootKey;
        anchorRef.current = null;
        const a = prev.boxByKey.get(key);
        const b = layout.boxByKey.get(key);
        const t = pz.get();
        pz.set(a && b ? { ...t, x: t.x + (a.x - b.x) * t.k, y: t.y + (a.y - b.y) * t.k } : t);
      }
    }
    if (focus && focus.nonce !== handledFocus.current) {
      const card = layout.cardByKey.get(focus.cardKey);
      if (card) {
        handledFocus.current = focus.nonce;
        const k = Math.max(pz.get().k, readableScale(w));
        pz.set(centerOn(card, w, h, Math.min(k, 1.25)), prev !== null);
      }
    }
  }, [layout, focus, pz, placeHome, rootKey]);

  useLayoutEffect(sync, [sync]);

  // Khung nhìn đổi kích thước (xoay điện thoại, đổi cỡ cửa sổ): vẽ lần đầu nếu
  // trước đó chưa đo được, và giữ phả đồ trong màn hình.
  const syncRef = useRef(sync);
  useLayoutEffect(() => {
    syncRef.current = sync;
  });
  useLayoutEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    let last = { w: vp.clientWidth, h: vp.clientHeight };
    const ro = new ResizeObserver(() => {
      const size = { w: vp.clientWidth, h: vp.clientHeight };
      if (size.w === last.w && size.h === last.h) return;
      last = size;
      syncRef.current();
      pz.set(pz.get());
    });
    ro.observe(vp);
    return () => ro.disconnect();
  }, [pz]);

  function handleClick(e: MouseEvent) {
    const target = e.target as HTMLElement;
    const toggle = target.closest<HTMLElement>('[data-toggle]');
    if (toggle) {
      const box = layout.boxByKey.get(toggle.dataset.toggle!)?.box;
      if (box) {
        anchorRef.current = box.key;
        onToggle(box);
      }
      return;
    }
    const cardEl = target.closest<HTMLElement>('[data-card]');
    onSelect(cardEl ? (layout.cardByKey.get(cardEl.dataset.card!) ?? null) : null);
  }

  const goHome = () => {
    const { w, h } = pz.size();
    const home = layout.cardByKey.get(homeCardKey);
    if (home) pz.set(centerOn(home, w, h, readableScale(w), homePlacement === 'top' ? 24 : undefined), true);
  };
  const fitAll = () => {
    const { w, h } = pz.size();
    pz.set(fitTransform(layout.bounds, w, h, 1), true);
  };

  const visible = win ?? layout.bounds;
  const boxes = layout.boxes.filter((b) => intersects(b, visible));
  const cards = layout.cards.filter((c) => intersects(c, visible));
  const paths = layout.paths.filter((p) => intersects(p.bbox, visible));

  return (
    <div className="relative h-full w-full overflow-hidden bg-stone-50">
      <div
        ref={viewportRef}
        tabIndex={0}
        role="region"
        aria-label="Phả đồ. Kéo để di chuyển, cuộn hoặc chụm hai ngón để phóng to, thu nhỏ; phím mũi tên để di chuyển, phím + và − để phóng to, thu nhỏ."
        onClick={handleClick}
        className="absolute inset-0 cursor-grab touch-none select-none outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-700 data-[dragging=true]:cursor-grabbing"
      >
        <div ref={worldRef} className="absolute left-0 top-0 origin-top-left will-change-transform">
          <svg className="absolute left-0 top-0 overflow-visible" width="1" height="1" aria-hidden="true">
            {paths.map((p) => (
              <path
                key={p.key}
                d={p.d}
                fill="none"
                stroke="#a8a29e"
                strokeWidth={1.5}
                strokeDasharray={p.dashed ? '5 4' : undefined}
              />
            ))}
          </svg>
          {boxes.map((b) => (
            <BoxFrame key={b.box.key} placed={b} />
          ))}
          {cards.map((c) => (
            <Card
              key={c.key}
              card={c}
              person={index.person(c.personId)}
              refOwner={c.box.ref === 'children' ? index.person(c.personId)?.fullName : undefined}
              span={lifeSpanOf(index, c.personId)}
              selected={c.key === selectedKey}
              marked={c.key === markedKey}
              flash={focus?.cardKey === c.key ? focus.nonce : 0}
            />
          ))}
          {boxes.map((b) => (
            <BoxExtras key={b.box.key} placed={b} name={index.person(b.box.cards[0]!.personId)?.fullName ?? ''} />
          ))}
        </div>
      </div>

      <div ref={rulerRef} aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0">
        {layout.rows.map((r) => {
          const label = rowLabel(r.depth);
          return (
            label && (
              <div
                key={r.depth}
                data-y={r.y}
                className="absolute left-1.5 top-0 rounded-md bg-brand-800/80 px-1.5 py-px text-[11px] font-medium text-white shadow-sm"
              >
                {label}
              </div>
            )
          );
        })}
      </div>

      <div className="absolute bottom-3 right-3 z-10 flex flex-col overflow-hidden rounded-lg bg-white shadow-md ring-1 ring-stone-300">
        <ZoomButton label="Phóng to" onClick={() => pz.zoomBy(1.3)}>
          <path d="M12 5v14M5 12h14" />
        </ZoomButton>
        <ZoomButton label="Thu nhỏ" onClick={() => pz.zoomBy(1 / 1.3)}>
          <path d="M5 12h14" />
        </ZoomButton>
        <ZoomButton label="Xem toàn bộ phả đồ" onClick={fitAll}>
          <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
        </ZoomButton>
        <ZoomButton label={homeLabel} onClick={goHome}>
          <path d="M4 11l8-7 8 7M6 9.5V20h12V9.5" />
        </ZoomButton>
      </div>

      {children}
    </div>
  );
}

const spanCache = new WeakMap<TreeIndex, Map<string, string>>();
function lifeSpanOf(index: TreeIndex, personId: string): string {
  let cache = spanCache.get(index);
  if (!cache) spanCache.set(index, (cache = new Map()));
  let s = cache.get(personId);
  if (s === undefined) {
    const p = index.person(personId);
    s = p ? lifeSpan(p, index.calendar) : '';
    cache.set(personId, s);
  }
  return s;
}

function ZoomButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="flex size-10 items-center justify-center text-stone-700 hover:bg-brand-50 focus-visible:bg-brand-50 focus-visible:outline-none [&+&]:border-t [&+&]:border-stone-200"
    >
      <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {children}
      </svg>
    </button>
  );
}

const BoxFrame = memo(function BoxFrame({ placed }: { placed: PlacedBox }) {
  if (placed.box.type === 'ref') return null;
  return (
    <div
      className="absolute rounded-xl bg-amber-100/80 ring-1 ring-amber-300/70"
      style={{ left: placed.x, top: placed.y, width: placed.w, height: placed.h }}
    />
  );
});

/** Nút mở/thu gọn và ghi chú dưới hộp. */
const BoxExtras = memo(function BoxExtras({ placed, name }: { placed: PlacedBox; name: string }) {
  const { toggle, box } = placed;
  return (
    <>
      {toggle && (
        <button
          type="button"
          data-toggle={box.key}
          aria-expanded={toggle.open}
          aria-label={toggle.open ? `Thu gọn nhánh của ${name}` : `Mở nhánh của ${name} (${toggle.count} con)`}
          className="absolute flex h-[22px] min-w-[30px] items-center justify-center rounded-full bg-white px-1.5 text-xs font-semibold text-brand-800 shadow ring-1 ring-stone-300 hover:bg-brand-50 focus-visible:outline-2 focus-visible:outline-brand-700"
          style={{ left: placed.x + placed.w - 34, top: placed.y + placed.h - 11 }}
        >
          {toggle.open ? '−' : `+${toggle.count}`}
        </button>
      )}
      {box.note && (
        <p
          className="absolute truncate text-center text-[11px] text-stone-500"
          style={{ left: placed.x, top: placed.y + placed.h + 4, width: placed.w }}
        >
          {box.note}
        </p>
      )}
    </>
  );
});

const GENDER_EDGE: Record<Person['gender'], string> = {
  male: 'border-l-sky-600',
  female: 'border-l-rose-500',
  unknown: 'border-l-stone-400',
};

const Card = memo(function Card({
  card,
  person,
  refOwner,
  span,
  selected,
  marked,
  flash,
}: {
  card: PlacedCard;
  person: Person | undefined;
  refOwner: string | undefined;
  span: string;
  selected: boolean;
  marked: boolean;
  /** Khác 0: nháy sáng để chỉ chỗ (mỗi lần tìm thấy một số mới). */
  flash: number;
}) {
  if (!person) return null;
  const label = card.box.cards[card.index]!.label;
  const isRef = card.box.ref !== null;
  const style = { left: card.x, top: card.y, width: card.w, height: card.h };
  const ring = selected
    ? 'ring-2 ring-brand-700 ring-offset-1'
    : marked
      ? 'ring-2 ring-amber-500 ring-offset-1'
      : '';

  if (isRef) {
    return (
      <button
        type="button"
        data-card={card.key}
        style={style}
        className={`absolute flex flex-col justify-center rounded-lg border border-dashed border-stone-400 bg-white/90 px-2 text-left hover:bg-brand-50 ${ring}`}
      >
        {card.box.ref === 'children' ? (
          <>
            <span className="text-[11px] leading-[14px] text-stone-500">Các con của cặp này</span>
            <span className="line-clamp-2 text-[12px] leading-4 text-brand-800">↪ xem ở nhánh {refOwner}</span>
          </>
        ) : (
          <>
            <span className="text-[11px] leading-[14px] text-stone-500">{label ?? 'Xem ở nhánh khác'}</span>
            <span className="line-clamp-2 text-[12px] font-semibold leading-4 text-brand-800">↪ {person.fullName}</span>
          </>
        )}
      </button>
    );
  }

  return (
    <button
      type="button"
      data-card={card.key}
      key={flash || undefined}
      style={style}
      className={`absolute flex flex-col justify-center rounded-lg border border-l-4 border-stone-300 px-2 text-left shadow-sm hover:border-stone-400 ${
        GENDER_EDGE[person.gender]
      } ${person.living === 'deceased' ? 'bg-stone-200/80' : 'bg-white'} ${ring} ${flash ? 'chart-flash' : ''}`}
    >
      {label && <span className="truncate text-[11px] leading-[14px] text-stone-500">{label}</span>}
      <span className="line-clamp-2 text-[13px] font-semibold leading-4 text-stone-900">{person.fullName}</span>
      {(span || person.commonName) && (
        <span className="truncate text-[11px] leading-[14px] text-stone-600">{span || person.commonName}</span>
      )}
    </button>
  );
});
