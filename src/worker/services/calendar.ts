/**
 * Lịch ngày giỗ dạng iCal: mỗi người dùng có một link riêng /cal/<token>.ics
 * để thêm vào Google Calendar, lịch iPhone…
 */
import { eq } from 'drizzle-orm';
import type { CalendarLink, TreeData } from '../../shared/api';
import {
  anchorShortText,
  anniversaryText,
  branchMembers,
  formatSolar,
  gioEntriesBetween,
  weekdayOf,
} from '../../shared/gio-list';
import { canChiOfYear, daysInSolarMonth, type SolarDate } from '../../shared/lunar';
import type { TreeIndex } from '../../shared/tree-index';
import type { Db } from '../db/client';
import { calendarTokens, meta, persons, settings, unionChildren, unions } from '../db/schema';
import { buildIcs, type IcsEvent } from '../ical';
import { settingsFromRows } from './settings';

/**
 * Khoảng thời gian của lịch: từ đầu tháng trước đến hết tháng thứ 12 sau tháng
 * này. Ứng dụng lịch tải lại mỗi 12 giờ nên khoảng này tự trượt theo thời gian.
 * Không liệt kê nhiều năm vì gói miễn phí của Workers chỉ cho khoảng 10 ms CPU
 * mỗi lần gọi.
 */
export function calendarWindow(today: SolarDate): { from: SolarDate; to: SolarDate } {
  const from = today.m === 1 ? { y: today.y - 1, m: 12, d: 1 } : { y: today.y, m: today.m - 1, d: 1 };
  const y = today.y + 1;
  return { from, to: { y, m: today.m, d: daysInSolarMonth(y, today.m) } };
}

/** Ngày hôm nay theo giờ Việt Nam (Worker chạy theo giờ UTC). */
export function vietnamToday(now: Date): SolarDate {
  const t = new Date(now.getTime() + 7 * 3600_000);
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() };
}

// ---------- Token ----------

function newToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Token hợp lệ có dạng base64url, 32 ký tự. */
export const TOKEN_PATTERN = /^[A-Za-z0-9_-]{32}$/;

const toLink = (row: typeof calendarTokens.$inferSelect): CalendarLink => ({
  token: row.token,
  createdAt: row.createdAt,
  lastUsedAt: row.lastUsedAt,
});

export async function getCalendarLink(db: Db, username: string): Promise<CalendarLink | null> {
  const row = await db.select().from(calendarTokens).where(eq(calendarTokens.username, username)).get();
  return row ? toLink(row) : null;
}

/** Tạo link lịch, hoặc đổi sang token mới (link cũ hết dùng được). */
export async function renewCalendarLink(db: Db, username: string): Promise<CalendarLink> {
  const row = { token: newToken(), username, createdAt: Date.now(), lastUsedAt: null };
  await db
    .insert(calendarTokens)
    .values(row)
    .onConflictDoUpdate({ target: calendarTokens.username, set: { token: row.token, createdAt: row.createdAt, lastUsedAt: null } });
  return toLink(row);
}

export async function deleteCalendarLink(db: Db, username: string): Promise<void> {
  await db.delete(calendarTokens).where(eq(calendarTokens.username, username));
}

/** Tên đăng nhập của chủ token; ghi lại thời điểm dùng (tối đa mỗi giờ một lần để đỡ tốn lượt ghi). */
export async function useCalendarToken(db: Db, token: string, now: number): Promise<string | null> {
  const row = await db.select().from(calendarTokens).where(eq(calendarTokens.token, token)).get();
  if (!row) return null;
  if (row.lastUsedAt === null || now - row.lastUsedAt > 3600_000) {
    await db.update(calendarTokens).set({ lastUsedAt: now }).where(eq(calendarTokens.token, token));
  }
  return row.username;
}

// ---------- Nội dung lịch ----------

/**
 * Đọc dữ liệu cần cho lịch: bỏ qua ghi chú, nơi an táng… (có thể dài) để đỡ
 * tốn thời gian xử lý của Worker.
 */
export async function loadCalendarTree(db: Db): Promise<TreeData> {
  const [metaRows, personRows, unionRows, childRows, settingRows] = await db.batch([
    db.select().from(meta).where(eq(meta.id, 1)),
    db
      .select({ id: persons.id, fullName: persons.fullName, gender: persons.gender, living: persons.living, death: persons.death })
      .from(persons),
    db.select().from(unions),
    db.select().from(unionChildren),
    db.select().from(settings),
  ]);
  return {
    version: metaRows[0]?.dataVersion ?? 0,
    persons: personRows.map((p) => ({
      ...p,
      death: p.death ?? null,
      commonName: null,
      otherNames: null,
      birth: null,
      burialPlace: null,
      notes: null,
      createdAt: 0,
      updatedAt: 0,
    })),
    unions: unionRows,
    children: childRows,
    settings: settingsFromRows(settingRows),
  };
}

export interface GioCalendarOptions {
  /** Địa chỉ của app (https://…), để gắn link tới hồ sơ. */
  origin: string;
  now: Date;
  /** Chỉ lấy ngày giỗ trong chi của người này. */
  branchHeadId?: string;
}

/** File .ics các ngày giỗ, chỉ gồm tên, đời và ngày giỗ của người đã mất. */
export function gioCalendar(index: TreeIndex, { origin, now, branchHeadId }: GioCalendarOptions): string {
  const { from, to } = calendarWindow(vietnamToday(now));
  const head = branchHeadId ? index.person(branchHeadId) : undefined;
  const include = head ? branchMembers(index, head.id) : undefined;
  const events: IcsEvent[] = gioEntriesBetween(index, from, to, include).map((e) => {
    const name = e.person.fullName;
    const kind = e.yearsSinceDeath === 1 ? 'Giỗ đầu' : e.yearsSinceDeath === 2 ? 'Giỗ hết' : 'Giỗ';
    const gen = e.generation !== undefined ? ` (đời ${e.generation})` : '';
    const deathYear =
      e.anchor.deathYear !== undefined ? ` năm ${canChiOfYear(e.anchor.deathYear)} (${e.anchor.deathYear})` : '';
    const nth = anniversaryText(e.yearsSinceDeath);
    const description = [
      `Ngày mất: ${anchorShortText(e.anchor)}${deathYear}`,
      nth && nth !== 'giỗ đầu' && nth !== 'giỗ hết' ? `Giỗ ${nth} từ khi mất` : null,
      `Tiên thường: ${weekdayOf(e.tienThuong)}, ${formatSolar(e.tienThuong)}`,
      `Hồ sơ: ${origin}/nguoi/${e.person.id}`,
    ];
    return {
      uid: `gio-${e.person.id}-${e.lunarYear}@giapha`,
      date: e.date,
      summary: `${kind} ${name}${gen} – ${anchorShortText(e.anchor)}`,
      description: description.filter(Boolean).join('\n'),
      url: `${origin}/nguoi/${e.person.id}`,
      alarms: [
        // Sự kiện cả ngày bắt đầu lúc 0 giờ: -PT15H là 9 giờ sáng hôm trước.
        { trigger: '-P6DT15H', description: `Còn 7 ngày đến ${kind.toLowerCase()} ${name}` },
        { trigger: '-PT15H', description: `Ngày mai ${kind.toLowerCase()} ${name}` },
      ],
    };
  });
  const clanName = index.tree.settings.clanName;
  const name = head ? `Ngày giỗ – chi ${head.fullName}` : clanName ? `Ngày giỗ – ${clanName}` : 'Ngày giỗ';
  return buildIcs({
    name,
    description: `Ngày giỗ trong gia phả, từ ${formatSolar(from)} đến ${formatSolar(to)}`,
    refreshInterval: 'PT12H',
    events,
    now,
  });
}
