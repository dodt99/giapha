/**
 * Hiệu ứng khi phả đồ đổi bố cục (mở/thu gọn nhánh, bật "Chỉ dòng nam"): hộp cũ
 * trượt từ chỗ cũ sang chỗ mới, hộp mới hiện dần. Dùng Web Animations nên không
 * phải vẽ lại React; mỗi phần tử thuộc một hộp có `data-box` là khóa của hộp,
 * mỗi đường nối có `data-path`.
 */
import type { ChartLayout, Rect } from './layout';

const DURATION = 340;
const EASING = 'cubic-bezier(0.22, 1, 0.36, 1)';
/** Nhiều phần tử quá thì đổi ngay, khỏi giật trên máy yếu. */
const MAX_ELEMENTS = 700;

/**
 * @param shift độ dời của hộp neo giữa hai bố cục (khung nhìn đã được bù đúng chừng này)
 */
export function animateLayoutChange(
  world: HTMLElement,
  prev: ChartLayout,
  next: ChartLayout,
  shift: { x: number; y: number },
) {
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  const elements = world.querySelectorAll<HTMLElement | SVGElement>('[data-box], [data-path]');
  if (elements.length > MAX_ELEMENTS) return;

  const slide = (el: Element, from: Rect, to: Rect) => {
    const dx = from.x - to.x + shift.x;
    const dy = from.y - to.y + shift.y;
    if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) return;
    el.animate([{ translate: `${dx}px ${dy}px` }, { translate: '0px 0px' }], { duration: DURATION, easing: EASING });
  };
  const appear = (el: Element, fromY: number) =>
    el.animate(
      [
        { opacity: 0, translate: `0px ${fromY}px` },
        { opacity: 1, translate: '0px 0px' },
      ],
      { duration: DURATION, easing: EASING },
    );

  const prevPaths = new Map(prev.paths.map((p) => [p.key, p.bbox]));
  const nextPaths = new Map(next.paths.map((p) => [p.key, p.bbox]));
  for (const el of elements) {
    if (el.dataset.path !== undefined) {
      const from = prevPaths.get(el.dataset.path);
      const to = nextPaths.get(el.dataset.path);
      // Đường nối giữ nguyên hình thì trượt theo hộp, đổi hình thì hiện dần
      if (from && to && Math.abs(from.w - to.w) < 0.5 && Math.abs(from.h - to.h) < 0.5) slide(el, from, to);
      else appear(el, 0);
      continue;
    }
    const key = el.dataset.box!;
    const from = prev.boxByKey.get(key);
    const to = next.boxByKey.get(key);
    if (from && to) slide(el, from, to);
    else appear(el, -16);
  }
}
