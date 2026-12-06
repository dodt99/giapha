/**
 * Phép biến đổi khung nhìn phả đồ: điểm (wx, wy) trên phả đồ hiện ở
 * (wx * k + x, wy * k + y) trên màn hình.
 */
import type { Rect } from './layout';

export interface Transform {
  x: number;
  y: number;
  k: number;
}

export const MIN_SCALE = 0.1;
export const MAX_SCALE = 2.5;

const clampScale = (k: number) => Math.min(MAX_SCALE, Math.max(MIN_SCALE, k));

/** Phóng to/thu nhỏ quanh điểm (px, py) trên màn hình (điểm đó đứng yên). */
export function zoomAt(t: Transform, factor: number, px: number, py: number): Transform {
  const k = clampScale(t.k * factor);
  const f = k / t.k;
  return { k, x: px - (px - t.x) * f, y: py - (py - t.y) * f };
}

/** Vừa khít cả khung `r` trong khung nhìn w × h (không phóng quá `maxK`). */
export function fitTransform(r: Rect, w: number, h: number, maxK = 1): Transform {
  const k = clampScale(Math.min(maxK, w / r.w, h / r.h));
  return { k, x: (w - r.w * k) / 2 - r.x * k, y: (h - r.h * k) / 2 - r.y * k };
}

/** Đặt khung `r` vào giữa khung nhìn với tỉ lệ `k` (hoặc cách mép trên `top` px nếu có). */
export function centerOn(r: Rect, w: number, h: number, k: number, top?: number): Transform {
  k = clampScale(k);
  const x = w / 2 - (r.x + r.w / 2) * k;
  const y = top !== undefined ? top - r.y * k : h / 2 - (r.y + r.h / 2) * k;
  return { k, x, y };
}

/** Không cho kéo phả đồ ra hẳn ngoài màn hình: luôn chừa ít nhất `margin` px. */
export function clampTransform(t: Transform, bounds: Rect, w: number, h: number, margin = 80): Transform {
  const minX = margin - (bounds.x + bounds.w) * t.k;
  const maxX = w - margin - bounds.x * t.k;
  const minY = margin - (bounds.y + bounds.h) * t.k;
  const maxY = h - margin - bounds.y * t.k;
  return {
    k: t.k,
    x: Math.min(maxX, Math.max(minX, t.x)),
    y: Math.min(maxY, Math.max(minY, t.y)),
  };
}

/** Phần phả đồ đang thấy trên màn hình (tọa độ phả đồ). */
export function visibleRect(t: Transform, w: number, h: number): Rect {
  return { x: -t.x / t.k, y: -t.y / t.k, w: w / t.k, h: h / t.k };
}

/** Nới khung ra mỗi phía một phần `ratio` kích thước. */
export function expandRect(r: Rect, ratio: number): Rect {
  return { x: r.x - r.w * ratio, y: r.y - r.h * ratio, w: r.w * (1 + 2 * ratio), h: r.h * (1 + 2 * ratio) };
}

export function containsRect(outer: Rect, inner: Rect): boolean {
  return (
    inner.x >= outer.x && inner.y >= outer.y && inner.x + inner.w <= outer.x + outer.w && inner.y + inner.h <= outer.y + outer.h
  );
}

/** Nội suy giữa hai phép biến đổi (dùng cho hiệu ứng di chuyển). */
export function lerpTransform(a: Transform, b: Transform, p: number): Transform {
  return { x: a.x + (b.x - a.x) * p, y: a.y + (b.y - a.y) * p, k: a.k + (b.k - a.k) * p };
}
