/**
 * Kéo và phóng to/thu nhỏ phả đồ bằng chuột, con lăn, ngón tay (chụm hai ngón)
 * và bàn phím. Phép biến đổi được gán thẳng vào style của lớp phả đồ, không qua
 * React, để kéo mượt cả khi phả đồ rất lớn.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from 'react';
import type { Rect } from './layout';
import { clampTransform, lerpTransform, zoomAt, type Transform } from './viewport';

export interface PanZoom {
  get(): Transform;
  /** Đặt phép biến đổi (có hiệu ứng di chuyển nếu `animate`). */
  set(t: Transform, animate?: boolean): void;
  /** Phóng to/thu nhỏ quanh giữa khung nhìn. */
  zoomBy(factor: number): void;
  size(): { w: number; h: number };
}

/** Di chuyển quá chừng này (px) mới tính là kéo, không phải bấm. */
const DRAG_THRESHOLD = 6;
const ANIMATION_MS = 320;

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

export function usePanZoom({
  viewport,
  world,
  bounds,
  onChange,
}: {
  viewport: RefObject<HTMLDivElement | null>;
  world: RefObject<HTMLDivElement | null>;
  bounds: Rect;
  onChange: (t: Transform) => void;
}): PanZoom {
  const tRef = useRef<Transform>({ x: 0, y: 0, k: 1 });
  const boundsRef = useRef(bounds);
  const onChangeRef = useRef(onChange);
  const animRef = useRef(0);
  useLayoutEffect(() => {
    boundsRef.current = bounds;
    onChangeRef.current = onChange;
  });

  const api = useMemo<PanZoom>(() => {
    const size = () => ({ w: viewport.current?.clientWidth ?? 0, h: viewport.current?.clientHeight ?? 0 });
    const apply = (t: Transform) => {
      const { w, h } = size();
      const c = clampTransform(t, boundsRef.current, w, h);
      tRef.current = c;
      world.current?.style.setProperty('transform', `translate3d(${c.x}px, ${c.y}px, 0) scale(${c.k})`);
      onChangeRef.current(c);
    };
    const set = (target: Transform, animate = false) => {
      cancelAnimationFrame(animRef.current);
      if (!animate || reducedMotion()) return apply(target);
      const from = tRef.current;
      const start = performance.now();
      const step = (now: number) => {
        // Mốc thời gian của khung hình có thể sớm hơn lúc bắt đầu một chút: kẹp về [0, 1].
        const p = Math.min(1, Math.max(0, (now - start) / ANIMATION_MS));
        apply(lerpTransform(from, target, 1 - (1 - p) ** 3));
        if (p < 1) animRef.current = requestAnimationFrame(step);
      };
      animRef.current = requestAnimationFrame(step);
    };
    const zoomBy = (factor: number) => {
      const { w, h } = size();
      set(zoomAt(tRef.current, factor, w / 2, h / 2), true);
    };
    return { get: () => tRef.current, size, set, zoomBy };
  }, [viewport, world]);

  useEffect(() => {
    const el = viewport.current;
    if (!el) return;
    const pointers = new Map<number, { x: number; y: number }>();
    let start = { x: 0, y: 0 };
    let dragging = false;
    let suppressClick = false;
    let pinch: { dist: number; mid: { x: number; y: number } } | null = null;

    const local = (e: PointerEvent | WheelEvent) => {
      const r = el.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const pinchState = () => {
      const [a, b] = [...pointers.values()] as [{ x: number; y: number }, { x: number; y: number }];
      return { dist: Math.hypot(a.x - b.x, a.y - b.y) || 1, mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
    };
    const apply = (t: Transform) => api.set(t);

    const onDown = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      cancelAnimationFrame(animRef.current);
      pointers.set(e.pointerId, local(e));
      if (pointers.size === 1) {
        start = local(e);
        dragging = false;
        suppressClick = false;
      } else if (pointers.size === 2) {
        pinch = pinchState();
        dragging = true;
        suppressClick = true;
      }
    };
    const onMove = (e: PointerEvent) => {
      const prev = pointers.get(e.pointerId);
      if (!prev) return;
      const cur = local(e);
      pointers.set(e.pointerId, cur);
      const t = api.get();
      if (pointers.size === 1) {
        if (!dragging) {
          if (Math.hypot(cur.x - start.x, cur.y - start.y) < DRAG_THRESHOLD) return;
          dragging = true;
          suppressClick = true;
          try {
            el.setPointerCapture(e.pointerId);
          } catch {
            // Con trỏ đã được thả (hiếm gặp): vẫn kéo được, chỉ không giữ con trỏ ngoài khung.
          }
          el.dataset.dragging = 'true';
        }
        apply({ ...t, x: t.x + cur.x - prev.x, y: t.y + cur.y - prev.y });
      } else if (pointers.size === 2 && pinch) {
        const next = pinchState();
        const z = zoomAt(t, next.dist / pinch.dist, next.mid.x, next.mid.y);
        apply({ ...z, x: z.x + next.mid.x - pinch.mid.x, y: z.y + next.mid.y - pinch.mid.y });
        pinch = next;
      }
    };
    const onUp = (e: PointerEvent) => {
      pointers.delete(e.pointerId);
      if (pointers.size < 2) pinch = null;
      if (pointers.size === 1) start = [...pointers.values()][0]!;
      if (pointers.size === 0) delete el.dataset.dragging;
    };
    const onClickCapture = (e: MouseEvent) => {
      if (suppressClick) {
        e.stopPropagation();
        e.preventDefault();
        suppressClick = false;
      }
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      cancelAnimationFrame(animRef.current);
      const unit = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1;
      // ctrlKey: chụm hai ngón trên touchpad (bước nhỏ hơn con lăn chuột)
      const factor = Math.exp(-e.deltaY * unit * (e.ctrlKey ? 0.01 : 0.0015));
      const p = local(e);
      apply(zoomAt(api.get(), factor, p.x, p.y));
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.target !== el || e.altKey || e.metaKey || e.ctrlKey) return;
      const t = api.get();
      const step = 80;
      const moves: Record<string, [number, number]> = {
        ArrowLeft: [step, 0],
        ArrowRight: [-step, 0],
        ArrowUp: [0, step],
        ArrowDown: [0, -step],
      };
      const move = moves[e.key];
      if (move) api.set({ ...t, x: t.x + move[0], y: t.y + move[1] }, true);
      else if (e.key === '+' || e.key === '=') api.zoomBy(1.25);
      else if (e.key === '-' || e.key === '_') api.zoomBy(0.8);
      else return;
      e.preventDefault();
    };

    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointercancel', onUp);
    el.addEventListener('click', onClickCapture, true);
    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('keydown', onKey);
    return () => {
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerup', onUp);
      el.removeEventListener('pointercancel', onUp);
      el.removeEventListener('click', onClickCapture, true);
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('keydown', onKey);
      cancelAnimationFrame(animRef.current);
    };
  }, [api, viewport]);

  return api;
}
