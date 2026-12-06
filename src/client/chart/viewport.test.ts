import { describe, expect, it } from 'vitest';
import {
  centerOn,
  clampTransform,
  containsRect,
  expandRect,
  fitTransform,
  MAX_SCALE,
  visibleRect,
  zoomAt,
} from './viewport';

const screen = (t: { x: number; y: number; k: number }, wx: number, wy: number) => [wx * t.k + t.x, wy * t.k + t.y];

describe('khung nhìn', () => {
  it('phóng quanh một điểm: điểm đó đứng yên', () => {
    const t = { x: 30, y: -20, k: 1 };
    const z = zoomAt(t, 2, 100, 50);
    expect(z.k).toBe(2);
    // điểm phả đồ đang ở (100, 50) màn hình vẫn ở đó
    const wx = (100 - t.x) / t.k;
    const wy = (50 - t.y) / t.k;
    expect(screen(z, wx, wy)).toEqual([100, 50]);
    expect(zoomAt(t, 100, 0, 0).k).toBe(MAX_SCALE);
  });

  it('vừa khít và đặt vào giữa', () => {
    const r = { x: -100, y: 0, w: 2000, h: 500 };
    const f = fitTransform(r, 1000, 800);
    expect(f.k).toBe(0.5);
    expect(screen(f, r.x, r.y)[0]).toBe(0);
    expect(screen(f, r.x + r.w, 0)[0]).toBe(1000);
    // nhỏ hơn khung nhìn thì không phóng quá 1
    expect(fitTransform({ x: 0, y: 0, w: 100, h: 100 }, 1000, 800).k).toBe(1);

    const c = centerOn({ x: 10, y: 20, w: 100, h: 40 }, 800, 600, 1);
    expect(screen(c, 60, 40)).toEqual([400, 300]);
    const top = centerOn({ x: 10, y: 20, w: 100, h: 40 }, 800, 600, 1, 24);
    expect(screen(top, 60, 20)).toEqual([400, 24]);
  });

  it('không kéo phả đồ ra khỏi màn hình', () => {
    const bounds = { x: 0, y: 0, w: 500, h: 300 };
    expect(clampTransform({ x: -5000, y: 5000, k: 1 }, bounds, 800, 600)).toEqual({ x: 80 - 500, y: 600 - 80, k: 1 });
    expect(clampTransform({ x: 10, y: 10, k: 1 }, bounds, 800, 600)).toEqual({ x: 10, y: 10, k: 1 });
  });

  it('vùng đang thấy', () => {
    const v = visibleRect({ x: -100, y: -50, k: 2 }, 800, 600);
    expect(v).toEqual({ x: 50, y: 25, w: 400, h: 300 });
    expect(containsRect(expandRect(v, 0.5), v)).toBe(true);
    expect(containsRect(v, expandRect(v, 0.1))).toBe(false);
  });
});
