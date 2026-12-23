/**
 * Kéo và phóng to/thu nhỏ phả đồ bằng chuột, con lăn, ngón tay (chụm hai ngón)
 * và bàn phím. Thả tay khi đang vuốt thì phả đồ trượt thêm một đoạn rồi dừng.
 * Phép biến đổi được gán thẳng vào style của lớp phả đồ, không qua
 * React, để kéo mượt cả khi phả đồ rất lớn.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from 'react';
import type { Rect } from './layout';
import { clampTransform, lerpTransform, zoomAt, type Transform } from './viewport';

export interface PanZoom {
  get(): Transform;
  /** Đặt phép biến đổi; `animate`: di chuyển dần tới đó (true, hoặc số mili giây). */
  set(t: Transform, animate?: boolean | number): void;
  /** Phóng to/thu nhỏ quanh giữa khung nhìn. */
  zoomBy(factor: number): void;
  size(): { w: number; h: number };
}

/** Di chuyển quá chừng này (px) mới tính là kéo, không phải bấm. */
const DRAG_THRESHOLD = 6;
const ANIMATION_MS = 380;
/** Mỗi nấc con lăn chuột phóng dần trong chừng này, thay vì nhảy một phát. */
const WHEEL_MS = 180;
/** Quán tính khi thả tay: thời gian để tốc độ giảm còn ~1/3, và tốc độ tối thiểu (px/ms) để trượt. */
const GLIDE_MS = 280;
const GLIDE_MIN_SPEED = 0.12;
/** Chỉ tính tốc độ từ các lần di chuyển trong chừng này trước khi thả. */
const VELOCITY_WINDOW_MS = 90;

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

interface PanZoomInternal extends PanZoom {
  glide(vx: number, vy: number): void;
  stop(): void;
  /** Đích của hiệu ứng đang chạy (null nếu đứng yên). */
  moving(): Transform | null;
  /** Đang trượt theo đà sau cú vuốt. */
  gliding(): boolean;
}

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
  /** Đích của hiệu ứng đang chạy (null: đang đứng yên). */
  const targetRef = useRef<Transform | null>(null);
  const glidingRef = useRef(false);
  const settleRef = useRef(0);
  useLayoutEffect(() => {
    boundsRef.current = bounds;
    onChangeRef.current = onChange;
  });

  const api = useMemo<PanZoomInternal>(() => {
    const size = () => ({ w: viewport.current?.clientWidth ?? 0, h: viewport.current?.clientHeight ?? 0 });
    const apply = (t: Transform) => {
      const { w, h } = size();
      const c = clampTransform(t, boundsRef.current, w, h);
      tRef.current = c;
      const el = world.current;
      if (el) {
        el.style.setProperty('transform', `translate3d(${c.x}px, ${c.y}px, 0) scale(${c.k})`);
        // Chỉ giữ lớp vẽ riêng trong lúc di chuyển: dừng lại thì trình duyệt vẽ lại chữ cho nét.
        el.style.setProperty('will-change', 'transform');
        window.clearTimeout(settleRef.current);
        settleRef.current = window.setTimeout(() => el.style.removeProperty('will-change'), 200);
      }
      onChangeRef.current(c);
    };
    const stop = () => {
      cancelAnimationFrame(animRef.current);
      targetRef.current = null;
      glidingRef.current = false;
    };
    const set = (target: Transform, animate: boolean | number = false) => {
      stop();
      if (!animate || reducedMotion()) return apply(target);
      const { w, h } = size();
      const to = clampTransform(target, boundsRef.current, w, h);
      const ms = animate === true ? ANIMATION_MS : animate;
      const from = tRef.current;
      const start = performance.now();
      targetRef.current = to;
      const step = (now: number) => {
        // Mốc thời gian của khung hình có thể sớm hơn lúc bắt đầu một chút: kẹp về [0, 1].
        const p = Math.min(1, Math.max(0, (now - start) / ms));
        apply(lerpTransform(from, to, 1 - (1 - p) ** 3));
        if (p < 1) animRef.current = requestAnimationFrame(step);
        else targetRef.current = null;
      };
      animRef.current = requestAnimationFrame(step);
    };
    /** Trượt thêm theo tốc độ lúc thả tay (px/ms), chậm dần rồi dừng. */
    const glide = (vx: number, vy: number) => {
      stop();
      if (reducedMotion()) return;
      const from = tRef.current;
      const start = performance.now();
      glidingRef.current = true;
      const step = (now: number) => {
        const t = Math.max(0, now - start);
        const f = GLIDE_MS * (1 - Math.exp(-t / GLIDE_MS));
        const want = { ...from, x: from.x + vx * f, y: from.y + vy * f };
        apply(want);
        // Dừng khi còn dưới nửa px mỗi khung hình, hoặc đã chạm mép ở mọi hướng đang trượt
        const at = tRef.current;
        const stuck = (v: number, w: number, a: number) => Math.abs(v) < 0.03 || Math.abs(w - a) > 0.5;
        const blocked = stuck(vx, want.x, at.x) && stuck(vy, want.y, at.y);
        if (!blocked && Math.hypot(vx, vy) * Math.exp(-t / GLIDE_MS) > 0.03) animRef.current = requestAnimationFrame(step);
        else glidingRef.current = false;
      };
      animRef.current = requestAnimationFrame(step);
    };
    const zoomBy = (factor: number) => {
      const { w, h } = size();
      set(zoomAt(targetRef.current ?? tRef.current, factor, w / 2, h / 2), true);
    };
    return { get: () => tRef.current, size, set, zoomBy, glide, stop, moving: () => targetRef.current, gliding: () => glidingRef.current };
  }, [viewport, world]);

  useEffect(() => {
    const el = viewport.current;
    if (!el) return;
    const pointers = new Map<number, { x: number; y: number }>();
    let start = { x: 0, y: 0 };
    let dragging = false;
    let suppressClick = false;
    let pinch: { dist: number; mid: { x: number; y: number } } | null = null;
    /** Vị trí gần đây của ngón tay/chuột khi kéo, để tính tốc độ lúc thả. */
    let trail: { x: number; y: number; at: number }[] = [];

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
      // Chạm vào lúc phả đồ đang trượt theo đà chỉ để dừng lại, không tính là bấm vào thẻ
      const wasGliding = api.gliding();
      api.stop();
      pointers.set(e.pointerId, local(e));
      trail = [];
      if (pointers.size === 1) {
        start = local(e);
        dragging = false;
        suppressClick = wasGliding;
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
        trail.push({ ...cur, at: e.timeStamp });
        if (trail.length > 12) trail.shift();
      } else if (pointers.size === 2 && pinch) {
        const next = pinchState();
        const z = zoomAt(t, next.dist / pinch.dist, next.mid.x, next.mid.y);
        apply({ ...z, x: z.x + next.mid.x - pinch.mid.x, y: z.y + next.mid.y - pinch.mid.y });
        pinch = next;
      }
    };
    const onUp = (e: PointerEvent) => {
      if (!pointers.delete(e.pointerId)) return;
      if (pointers.size < 2) pinch = null;
      if (pointers.size === 1) {
        start = [...pointers.values()][0]!;
        trail = [];
      }
      if (pointers.size > 0) return;
      delete el.dataset.dragging;
      const recent = trail.filter((p) => e.timeStamp - p.at < VELOCITY_WINDOW_MS);
      const first = recent[0];
      const last = recent.at(-1);
      trail = [];
      if (e.type !== 'pointerup' || !first || !last || last.at - first.at < 8) return;
      const vx = (last.x - first.x) / (last.at - first.at);
      const vy = (last.y - first.y) / (last.at - first.at);
      if (Math.hypot(vx, vy) > GLIDE_MIN_SPEED) api.glide(vx, vy);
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
      const unit = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1;
      // ctrlKey: chụm hai ngón trên touchpad (bước nhỏ hơn con lăn chuột)
      const factor = Math.exp(-e.deltaY * unit * (e.ctrlKey ? 0.01 : 0.0015));
      const p = local(e);
      // Con lăn chuột nhảy từng nấc lớn: phóng dần, các nấc liên tiếp cộng dồn vào đích.
      // Touchpad gửi nhiều bước nhỏ sẵn rồi thì áp thẳng.
      const notched = !e.ctrlKey && Math.abs(e.deltaY * unit) >= 50;
      if (notched) api.set(zoomAt(api.moving() ?? api.get(), factor, p.x, p.y), WHEEL_MS);
      else apply(zoomAt(api.get(), factor, p.x, p.y));
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.target !== el || e.altKey || e.metaKey || e.ctrlKey) return;
      const t = api.moving() ?? api.get();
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
