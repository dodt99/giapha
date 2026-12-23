import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { gioEntriesBetween } from '../../shared/gio-list';
import { addDays } from '../../shared/lunar';
import type { TreeIndex } from '../../shared/tree-index';
import { useCanEdit, useCurrentUser } from '../auth';
import { GioDayList } from '../components/GioList';
import { PersonLink, TreeGate } from '../components/tree';
import { ButtonLink, Card, CardTitle, PageHeader } from '../components/ui';
import { todaySolar } from '../format';
import { fullDateText, groupByDay } from '../gio-view';

export function HomePage() {
  return <TreeGate>{(index) => <Home index={index} />}</TreeGate>;
}

function Stat({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="flex flex-col-reverse px-4 first:pl-0 sm:px-8">
      <dt className="text-sm text-stone-500">{label}</dt>
      <dd className="text-3xl font-semibold tracking-tight sm:text-4xl">{value}</dd>
    </div>
  );
}

const UPCOMING_DAYS = 30;
const UPCOMING_SHOWN = 6;

/** Các ngày giỗ trong 30 ngày tới (tối đa 6 lần giỗ). */
function UpcomingGios({ index }: { index: TreeIndex }) {
  const [today] = useState(todaySolar);
  const entries = useMemo(() => gioEntriesBetween(index, today, addDays(today, UPCOMING_DAYS - 1)), [index, today]);
  const more = entries.length - UPCOMING_SHOWN;
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <CardTitle>Giỗ sắp tới</CardTitle>
        <Link to="/ngay-gio" viewTransition className={textLink}>
          Xem tất cả
        </Link>
      </div>
      <Card>
        {entries.length === 0 ? (
          <p className="text-stone-600">Không có ngày giỗ nào trong {UPCOMING_DAYS} ngày tới.</p>
        ) : (
          <GioDayList days={groupByDay(entries.slice(0, UPCOMING_SHOWN))} index={index} today={today} compact />
        )}
      </Card>
      {more > 0 && (
        <p className="text-sm text-stone-500">
          Và {more} lần giỗ khác trong {UPCOMING_DAYS} ngày tới.
        </p>
      )}
    </section>
  );
}

const textLink = 'font-medium underline decoration-stone-300 underline-offset-4 transition-colors hover:decoration-stone-900';

function Home({ index }: { index: TreeIndex }) {
  const isAdmin = useCurrentUser().role === 'admin';
  const canEdit = useCanEdit();
  const { persons, unions, settings } = index.tree;
  const generations = persons.map((p) => index.generation(p.id)).filter((g): g is number => g !== undefined);
  const deepest = generations.length ? Math.max(...generations) : null;
  const unlinked = index.root ? persons.length - generations.length : 0;

  const [today] = useState(todaySolar);
  const clanName = settings.clanName || 'Gia phả dòng họ';

  if (persons.length === 0) {
    return (
      <section className="mx-auto max-w-2xl space-y-6">
        <PageHeader title={clanName} sub={isAdmin ? 'Gia phả chưa có ai. Vài việc nên làm trước:' : undefined} />
        {isAdmin ? (
          <Card className="space-y-6">
            <ol className="list-decimal space-y-3 pl-5 marker:text-stone-400">
              <li>
                <Link to="/cai-dat" viewTransition className={textLink}>
                  Đặt tên dòng họ
                </Link>{' '}
                và chọn mốc âm lịch (miền Bắc hay miền Nam trước năm 1976) trong Cài đặt.
              </li>
              <li>
                <Link to="/nguoi/moi?thuy-to=1" viewTransition className={textLink}>
                  Thêm thủy tổ
                </Link>{' '}
                (người đứng đầu, đời 1), rồi thêm dần vợ/chồng và con cháu từ hồ sơ của từng người.
              </li>
              <li>
                <Link to="/nguoi-dung" viewTransition className={textLink}>
                  Tạo tài khoản
                </Link>{' '}
                cho người trong họ rồi gửi họ tên đăng nhập và mật khẩu; ai cùng nhập liệu thì cho quyền Quản trị.
              </li>
              <li>
                Cài app lên điện thoại: Android mở menu ⋮ → <span className="font-medium">Cài đặt ứng dụng</span>; iPhone
                bấm Chia sẻ → <span className="font-medium">Thêm vào MH chính</span>.
              </li>
            </ol>
            <ButtonLink to="/nguoi/moi?thuy-to=1">Thêm thủy tổ</ButtonLink>
          </Card>
        ) : (
          <p className="text-stone-600">Gia phả chưa có dữ liệu. Admin của dòng họ sẽ nhập dần.</p>
        )}
      </section>
    );
  }

  return (
    <div className="space-y-12">
      <header className="space-y-6 sm:pt-6">
        <div className="space-y-3">
          <p className="text-sm text-stone-500">{fullDateText(today, index.calendar)}</p>
          <h1 className="text-[2rem] leading-[1.2] font-semibold tracking-tight sm:text-5xl sm:leading-[1.15]">{clanName}</h1>
          {index.root && (
            <p className="text-stone-600">
              Thủy tổ <PersonLink person={index.root} index={index} />
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2.5">
          {index.root ? (
            <ButtonLink to="/pha-do">Xem phả đồ</ButtonLink>
          ) : (
            <ButtonLink to="/nguoi">Xem danh sách người</ButtonLink>
          )}
          {canEdit && (
            <ButtonLink to="/nguoi/moi" variant="secondary">
              Thêm người
            </ButtonLink>
          )}
        </div>
      </header>

      <dl className="flex divide-x divide-stone-950/8">
        <Stat label="Người" value={persons.length} />
        <Stat label="Cặp vợ chồng" value={unions.filter((u) => u.partner2Id !== null).length} />
        <Stat label="Đời" value={deepest ?? '–'} />
      </dl>

      <UpcomingGios index={index} />

      {canEdit && !index.root && (
        <p className="text-stone-600">
          Chưa chọn thủy tổ nên chưa tính được đời.{' '}
          <Link to="/cai-dat" viewTransition className={textLink}>
            Chọn thủy tổ
          </Link>
        </p>
      )}
      {canEdit && unlinked > 0 && (
        <p className="text-stone-600">
          Có {unlinked} người chưa nối được với thủy tổ.{' '}
          <Link to="/nguoi" viewTransition className={textLink}>
            Xem danh sách
          </Link>
        </p>
      )}
    </div>
  );
}
