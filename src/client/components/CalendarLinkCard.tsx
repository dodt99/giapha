import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import type { CalendarLinkResponse } from '../../shared/api';
import type { Person } from '../../shared/types';
import { apiFetch, errorMessage } from '../api';
import { formatDateTime } from '../format';
import { calendarFeedUrl, googleCalendarUrl, webcalUrl } from '../gio-view';
import { useOffline } from '../offline/network';
import { Checkbox, Dialog } from './form';
import { Button, Card, ErrorBox } from './ui';

const calendarLinkKey = ['calendar-link'] as const;

const linkClass =
  'inline-flex items-center justify-center rounded-lg bg-white px-4 py-2.5 font-medium text-stone-800 ring-1 ring-inset ring-stone-300 hover:bg-stone-50';

/**
 * Link lịch iCal riêng của người đang đăng nhập: thêm ngày giỗ vào Google
 * Calendar, lịch iPhone… Mỗi người có link riêng, đổi hoặc tắt được.
 */
export function CalendarLinkCard({ branchHead }: { branchHead?: Person }) {
  const queryClient = useQueryClient();
  const link = useQuery({
    queryKey: calendarLinkKey,
    queryFn: () => apiFetch<CalendarLinkResponse>('/me/calendar-token'),
  });
  const save = (data: CalendarLinkResponse) => queryClient.setQueryData(calendarLinkKey, data);
  const renew = useMutation({
    mutationFn: () => apiFetch<CalendarLinkResponse>('/me/calendar-token', { method: 'POST' }),
    onSuccess: save,
  });
  const remove = useMutation({
    mutationFn: () => apiFetch<CalendarLinkResponse>('/me/calendar-token', { method: 'DELETE' }),
    onSuccess: save,
  });
  const offline = useOffline();
  const [onlyBranch, setOnlyBranch] = useState(true);
  const [copied, setCopied] = useState(false);
  const [confirm, setConfirm] = useState<'renew' | 'remove' | null>(null);

  const calendar = link.data?.calendar;
  const chi = branchHead && onlyBranch ? branchHead.id : null;
  const feedUrl = calendar ? calendarFeedUrl(window.location.origin, calendar.token, chi) : '';
  const error = link.error ?? renew.error ?? remove.error;

  async function copy() {
    try {
      await navigator.clipboard.writeText(feedUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      // Trình duyệt không cho ghi bộ nhớ tạm: chọn sẵn chữ để người dùng tự sao chép.
      (document.getElementById('calendar-feed-url') as HTMLInputElement | null)?.select();
    }
  }

  return (
    <Card className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold text-brand-900">Thêm ngày giỗ vào lịch điện thoại</h2>
        <p className="mt-1 text-stone-700">
          Đăng ký link lịch này trong Google Calendar hoặc lịch iPhone để ngày giỗ hiện cùng lịch của bạn (kèm lời nhắc
          trước 7 ngày và trước 1 ngày với ứng dụng lịch hỗ trợ). Lịch gồm các ngày giỗ từ đầu tháng trước đến 12 tháng tới và tự cập nhật khi gia phả thay đổi.
        </p>
      </div>

      {error && <ErrorBox>{errorMessage(error)}</ErrorBox>}

      {link.isPending && offline ? (
        <p className="text-stone-600">Cần có mạng để xem và tạo link lịch.</p>
      ) : link.isPending ? (
        <p className="text-stone-500">Đang tải…</p>
      ) : !calendar ? (
        <Button onClick={() => renew.mutate()} disabled={renew.isPending}>
          {renew.isPending ? 'Đang tạo…' : 'Tạo link lịch của tôi'}
        </Button>
      ) : (
        <>
          {branchHead && (
            <Checkbox
              label={`Chỉ gồm ngày giỗ trong chi ${branchHead.fullName}`}
              checked={onlyBranch}
              onChange={(e) => setOnlyBranch(e.target.checked)}
            />
          )}
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              id="calendar-feed-url"
              readOnly
              value={feedUrl}
              aria-label="Link lịch"
              onFocus={(e) => e.target.select()}
              className="min-w-0 flex-1 rounded-lg border-0 bg-stone-50 px-3 py-2.5 font-mono text-sm text-stone-800 ring-1 ring-inset ring-stone-300"
            />
            <Button onClick={copy} className="shrink-0">
              {copied ? 'Đã sao chép' : 'Sao chép link'}
            </Button>
          </div>
          <div className="flex flex-wrap gap-2">
            <a href={googleCalendarUrl(feedUrl)} target="_blank" rel="noreferrer" className={linkClass}>
              Thêm vào Google Calendar
            </a>
            <a href={webcalUrl(feedUrl)} className={linkClass}>
              Mở bằng ứng dụng lịch (iPhone, máy Mac)
            </a>
          </div>
          <p className="text-sm text-stone-600">
            {calendar.lastUsedAt
              ? `Ứng dụng lịch tải lịch lần gần nhất lúc ${formatDateTime(calendar.lastUsedAt)}.`
              : 'Chưa có ứng dụng lịch nào tải link này.'}{' '}
            Link này là của riêng bạn, ai có link đều xem được tên và ngày giỗ, nên đừng chia sẻ công khai.
          </p>
          <details className="text-sm text-stone-700">
            <summary className="cursor-pointer font-medium text-brand-800">Hướng dẫn thêm vào lịch</summary>
            <ul className="mt-2 list-disc space-y-1.5 pl-5">
              <li>
                <strong>Google Calendar trên máy tính:</strong> bấm “Thêm vào Google Calendar”, hoặc vào Cài đặt → Thêm lịch →
                Từ URL rồi dán link. Lịch sẽ hiện trên cả điện thoại đăng nhập cùng tài khoản. Google có thể mất vài giờ đến
                một ngày mới cập nhật thay đổi.
              </li>
              <li>
                <strong>Lời nhắc:</strong> Google Calendar thường bỏ qua lời nhắc có sẵn trong lịch đăng ký bằng link, nên có
                thể không báo trước. Lịch iPhone và máy Mac giữ được lời nhắc nếu khi đăng ký bạn tắt mục “Xóa cảnh báo”
                (Remove Alerts). Ngày giỗ sắp tới cũng luôn hiện ở trang chủ của gia phả.
              </li>
              <li>
                <strong>iPhone, iPad:</strong> bấm “Mở bằng ứng dụng lịch” rồi chọn Đăng ký; hoặc vào Cài đặt → Lịch → Tài
                khoản → Thêm tài khoản → Khác → Thêm lịch đã đăng ký, dán link.
              </li>
            </ul>
          </details>
          <div className="flex flex-wrap gap-2 border-t border-stone-200 pt-4">
            <Button variant="secondary" onClick={() => setConfirm('renew')}>
              Đổi link mới
            </Button>
            <Button variant="danger" onClick={() => setConfirm('remove')}>
              Tắt link
            </Button>
          </div>
        </>
      )}

      <Dialog
        open={confirm !== null}
        onClose={() => setConfirm(null)}
        title={confirm === 'remove' ? 'Tắt link lịch?' : 'Đổi sang link mới?'}
      >
        <p>
          {confirm === 'remove'
            ? 'Link hiện tại sẽ ngừng hoạt động. Lịch đã thêm vào điện thoại sẽ không còn cập nhật ngày giỗ.'
            : 'Link hiện tại sẽ ngừng hoạt động. Nơi nào đã thêm link cũ cần thêm lại bằng link mới.'}
        </p>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setConfirm(null)}>
            Hủy
          </Button>
          <Button
            variant={confirm === 'remove' ? 'danger' : 'primary'}
            onClick={() => {
              if (confirm === 'remove') remove.mutate();
              else renew.mutate();
              setConfirm(null);
            }}
          >
            {confirm === 'remove' ? 'Tắt link' : 'Đổi link'}
          </Button>
        </div>
      </Dialog>
    </Card>
  );
}
