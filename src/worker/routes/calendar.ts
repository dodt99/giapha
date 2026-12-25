import { Hono, type Context } from 'hono';
import type { CalendarLinkResponse } from '../../shared/api';
import { buildTreeIndex } from '../../shared/tree-index';
import { roleForUsername, type AppEnv } from '../auth';
import { createDb } from '../db/client';
import { currentVersion } from '../services/commit';
import { formatIsoDate } from '../../shared/lunar';
import {
  calendarWindow,
  deleteCalendarLink,
  getCalendarLink,
  gioCalendar,
  loadCalendarTree,
  renewCalendarLink,
  TOKEN_PATTERN,
  useCalendarToken,
  vietnamToday,
} from '../services/calendar';
import { matchesEtag } from './util';

/** Link lịch của chính người đang đăng nhập (người xem cũng có). Gắn ở /api/me/calendar-token. */
export const calendarLinkRoutes = new Hono<AppEnv>();

calendarLinkRoutes.use(async (c, next) => {
  c.header('Cache-Control', 'private, no-store');
  await next();
});

calendarLinkRoutes.get('/', async (c) => {
  return c.json({ calendar: await getCalendarLink(c.var.db, c.var.user.username) } satisfies CalendarLinkResponse);
});

/** Tạo link, hoặc đổi link mới (link cũ ngừng hoạt động). */
calendarLinkRoutes.post('/', async (c) => {
  return c.json({ calendar: await renewCalendarLink(c.var.db, c.var.user.username) } satisfies CalendarLinkResponse);
});

/** Tắt link lịch. */
calendarLinkRoutes.delete('/', async (c) => {
  await deleteCalendarLink(c.var.db, c.var.user.username);
  return c.json({ calendar: null } satisfies CalendarLinkResponse);
});

/** Đổi định dạng nội dung lịch thì tăng số này để ứng dụng lịch tải lại. */
const FEED_FORMAT = 1;

const notFound = (c: Context<AppEnv>, message = 'Không tìm thấy lịch. Link có thể đã được đổi hoặc tắt.') =>
  c.text(message, 404, { 'Cache-Control': 'no-store' });

/**
 * GET /cal/<token>.ics[?chi=<id>]: không cần đăng nhập, xác thực bằng token. Tài
 * khoản chủ token phải vẫn còn. `chi` chỉ lấy ngày giỗ trong chi của một người;
 * người đó không còn trong gia phả thì trả 404, không trả ngày giỗ của cả họ.
 * Trả 304 nếu dữ liệu và khoảng thời gian của lịch chưa đổi.
 */
export async function calendarFeed(c: Context<AppEnv>) {
  const match = /^(.+)\.ics$/.exec(c.req.param('file') ?? '');
  const token = match?.[1];
  if (!token || !TOKEN_PATTERN.test(token)) return notFound(c);

  const db = createDb(c.env.DB);
  const now = new Date();
  const username = await useCalendarToken(db, token, now.getTime());
  if (!username || !(await roleForUsername(db, c.env, username))) return notFound(c);

  const chi = c.req.query('chi') ?? '';
  const windowStart = formatIsoDate(calendarWindow(vietnamToday(now)).from);
  const etagFor = (version: number) =>
    `"gio${FEED_FORMAT}-v${version}-${windowStart}${chi ? `-${encodeURIComponent(chi)}` : ''}"`;
  c.header('Cache-Control', 'private, no-cache');
  const ifNoneMatch = c.req.header('If-None-Match');
  if (ifNoneMatch) {
    const etag = etagFor(await currentVersion(db));
    if (matchesEtag(ifNoneMatch, etag)) {
      c.header('ETag', etag);
      return c.body(null, 304);
    }
  }

  const tree = await loadCalendarTree(db);
  const index = buildTreeIndex(tree);
  if (chi && !index.person(chi)) {
    return notFound(c, 'Không tìm thấy người đứng đầu chi này. Hãy lấy link mới ở trang Ngày giỗ.');
  }
  const ics = gioCalendar(index, {
    origin: new URL(c.req.url).origin,
    now,
    branchHeadId: chi || undefined,
  });
  c.header('ETag', etagFor(tree.version));
  c.header('Content-Type', 'text/calendar; charset=utf-8');
  c.header('Content-Disposition', 'inline; filename="ngay-gio.ics"');
  return c.body(ics);
}
