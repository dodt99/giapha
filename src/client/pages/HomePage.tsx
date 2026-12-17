import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { gioEntriesBetween } from '../../shared/gio-list';
import { addDays } from '../../shared/lunar';
import type { TreeIndex } from '../../shared/tree-index';
import { useCanEdit, useCurrentUser } from '../auth';
import { GioDayList } from '../components/GioList';
import { PersonLink, TreeGate } from '../components/tree';
import { Card } from '../components/ui';
import { todaySolar } from '../format';
import { groupByDay } from '../gio-view';

export function HomePage() {
  return <TreeGate>{(index) => <Home index={index} />}</TreeGate>;
}

function Stat({ label, value }: { label: string; value: number | string }) {
  return (
    <Card>
      <p className="text-sm text-stone-600">{label}</p>
      <p className="text-3xl font-semibold">{value}</p>
    </Card>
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
    <Card className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold text-brand-900">Giỗ sắp tới</h2>
        <Link to="/ngay-gio" className="text-sm text-brand-800 underline">
          Xem tất cả ngày giỗ
        </Link>
      </div>
      {entries.length === 0 ? (
        <p className="text-stone-600">Không có ngày giỗ nào trong {UPCOMING_DAYS} ngày tới.</p>
      ) : (
        <>
          <GioDayList days={groupByDay(entries.slice(0, UPCOMING_SHOWN))} index={index} today={today} compact />
          {more > 0 && (
            <p className="text-sm text-stone-600">
              Và {more} lần giỗ khác trong {UPCOMING_DAYS} ngày tới.
            </p>
          )}
        </>
      )}
    </Card>
  );
}

const primaryLink = 'inline-block rounded-lg bg-brand-700 px-4 py-2.5 font-medium text-white hover:bg-brand-800';
const secondaryLink =
  'inline-block rounded-lg bg-white px-4 py-2.5 font-medium text-stone-800 ring-1 ring-stone-300 hover:bg-stone-50';

function Home({ index }: { index: TreeIndex }) {
  const isAdmin = useCurrentUser().role === 'admin';
  const canEdit = useCanEdit();
  const { persons, unions, settings } = index.tree;
  const generations = persons.map((p) => index.generation(p.id)).filter((g): g is number => g !== undefined);
  const deepest = generations.length ? Math.max(...generations) : null;
  const unlinked = index.root ? persons.length - generations.length : 0;

  if (persons.length === 0) {
    return (
      <section className="space-y-5">
        <h1 className="text-2xl font-bold text-brand-900">{settings.clanName || 'Gia phả dòng họ'}</h1>
        {isAdmin ? (
          <Card className="space-y-4">
            <div>
              <h2 className="text-lg font-semibold text-brand-900">Bắt đầu</h2>
              <p className="mt-1 text-stone-700">Gia phả chưa có ai. Vài việc nên làm trước:</p>
            </div>
            <ol className="list-decimal space-y-2 pl-5 text-stone-800">
              <li>
                <Link to="/cai-dat" className="font-medium text-brand-800 underline">
                  Đặt tên dòng họ
                </Link>{' '}
                và chọn mốc âm lịch (miền Bắc hay miền Nam trước năm 1976) trong Cài đặt.
              </li>
              <li>
                <Link to="/nguoi/moi?thuy-to=1" className="font-medium text-brand-800 underline">
                  Thêm thủy tổ
                </Link>{' '}
                (người đứng đầu, đời 1), rồi thêm dần vợ/chồng và con cháu từ hồ sơ của từng người.
              </li>
              <li>
                <Link to="/nguoi-dung" className="font-medium text-brand-800 underline">
                  Tạo tài khoản
                </Link>{' '}
                cho người trong họ rồi gửi họ tên đăng nhập và mật khẩu; ai cùng nhập liệu thì cho quyền Quản trị.
              </li>
              <li>
                Cài app lên điện thoại: Android mở menu ⋮ → <span className="font-medium">Cài đặt ứng dụng</span>; iPhone
                bấm Chia sẻ → <span className="font-medium">Thêm vào MH chính</span>.
              </li>
            </ol>
            <Link to="/nguoi/moi?thuy-to=1" className={primaryLink}>
              Thêm thủy tổ
            </Link>
          </Card>
        ) : (
          <p className="text-stone-700">Gia phả chưa có dữ liệu. Admin của dòng họ sẽ nhập dần.</p>
        )}
      </section>
    );
  }

  return (
    <section className="space-y-6">
      <h1 className="text-2xl font-bold text-brand-900">{settings.clanName || 'Gia phả dòng họ'}</h1>
      {index.root && (
        <p className="text-stone-700">
          Thủy tổ: <PersonLink person={index.root} index={index} />
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        {index.root && (
          <Link to="/pha-do" className={primaryLink}>
            Xem phả đồ
          </Link>
        )}
        <Link to="/nguoi" className={index.root ? secondaryLink : primaryLink}>
          Xem danh sách người
        </Link>
        {canEdit && (
          <Link to="/nguoi/moi" className={secondaryLink}>
            Thêm người
          </Link>
        )}
      </div>
      <UpcomingGios index={index} />
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Số người trong gia phả" value={persons.length} />
        <Stat label="Số cặp vợ chồng" value={unions.filter((u) => u.partner2Id !== null).length} />
        <Stat label="Số đời" value={deepest ?? '–'} />
      </div>
      {canEdit && !index.root && (
        <p className="text-stone-700">
          Chưa chọn thủy tổ nên chưa tính được đời.{' '}
          <Link to="/cai-dat" className="text-brand-800 underline">
            Chọn thủy tổ
          </Link>
        </p>
      )}
      {canEdit && unlinked > 0 && (
        <p className="text-stone-700">
          Có {unlinked} người chưa nối được với thủy tổ.{' '}
          <Link to="/nguoi" className="text-brand-800 underline">
            Xem danh sách
          </Link>
        </p>
      )}
    </section>
  );
}
