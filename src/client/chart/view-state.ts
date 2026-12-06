/**
 * Trạng thái xem phả đồ dòng họ được nhớ trên máy (localStorage): chỉ dòng nam,
 * các nhánh người xem đã tự mở/thu gọn.
 */
import type { ChartBox, ChartModel } from './model';
import { pathTo } from './model';

/** auto: mở sẵn vài hàng đầu; open: mở tất cả; closed: chỉ mở thủy tổ. */
export type OpenBase = 'auto' | 'open' | 'closed';

export interface ClanViewState {
  patrilineal: boolean;
  base: OpenBase;
  /** Khóa hộp → đang mở hay không, khi khác với mặc định. */
  overrides: Record<string, boolean>;
}

export const DEFAULT_CLAN_VIEW: ClanViewState = { patrilineal: false, base: 'auto', overrides: {} };

const KEY = 'giapha:pha-do';
/** Không nhớ quá nhiều nhánh (giữ những nhánh mới thao tác). */
const MAX_OVERRIDES = 3000;

export function parseClanView(raw: string | null): ClanViewState {
  if (!raw) return DEFAULT_CLAN_VIEW;
  try {
    const v = JSON.parse(raw) as Partial<ClanViewState>;
    const overrides: Record<string, boolean> = {};
    if (v.overrides && typeof v.overrides === 'object') {
      for (const [k, open] of Object.entries(v.overrides)) if (typeof open === 'boolean') overrides[k] = open;
    }
    return {
      patrilineal: v.patrilineal === true,
      base: v.base === 'open' || v.base === 'closed' ? v.base : 'auto',
      overrides,
    };
  } catch {
    return DEFAULT_CLAN_VIEW;
  }
}

export function loadClanView(): ClanViewState {
  try {
    return parseClanView(localStorage.getItem(KEY));
  } catch {
    return DEFAULT_CLAN_VIEW;
  }
}

export function saveClanView(state: ClanViewState) {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // Hết chỗ hoặc trình duyệt chặn: chỉ là không nhớ được, không sao.
  }
}

/** Hộp có đang mở không, theo trạng thái người xem. */
export function openChecker(model: ChartModel, base: OpenBase, overrides: Record<string, boolean>) {
  return (box: ChartBox): boolean => {
    const o = overrides[box.key];
    if (o !== undefined) return o;
    if (base === 'open') return true;
    if (base === 'closed') return box === model.root;
    return model.defaultOpen(box);
  };
}

/** Ghi đè trạng thái mở/thu gọn một hộp (hộp vừa thao tác được đưa xuống cuối để giữ lại lâu nhất). */
export function withOverride(overrides: Record<string, boolean>, key: string, open: boolean): Record<string, boolean> {
  const next = { ...overrides };
  delete next[key];
  next[key] = open;
  const keys = Object.keys(next);
  for (let i = 0; i < keys.length - MAX_OVERRIDES; i++) delete next[keys[i]!];
  return next;
}

/** Mở mọi nhánh phía trên một hộp để hộp đó hiện ra. */
export function revealBox(
  model: ChartModel,
  box: ChartBox,
  base: OpenBase,
  overrides: Record<string, boolean>,
): Record<string, boolean> {
  const isOpen = openChecker(model, base, overrides);
  let next = overrides;
  for (const b of pathTo(box)) if (!isOpen(b)) next = withOverride(next, b.key, true);
  return next;
}
