import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { BackupInfo, BackupList, BackupRunResult } from '../../shared/api';
import { apiFetch, errorMessage } from '../api';
import { formatDateTime } from '../format';
import { useOffline } from '../offline/network';
import { Button, Card, ErrorBox, Notice } from './ui';

const backupsKey = ['backups'] as const;

const linkClass =
  'inline-flex items-center justify-center rounded-lg bg-white px-4 py-2.5 font-medium text-stone-800 ring-1 ring-inset ring-stone-300 hover:bg-stone-50';

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} byte`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toLocaleString('vi-VN', { maximumFractionDigits: 0 })} KB`;
  return `${(bytes / 1024 / 1024).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} MB`;
}

const describe = (b: BackupInfo) =>
  `${b.persons} người · ${formatSize(b.size)} · ${b.reason === 'manual' ? 'sao lưu thủ công' : 'tự động hằng tuần'}`;

/** Sao lưu (trang Cài đặt): bản gần nhất, sao lưu ngay, tải từng bản về máy, cách khôi phục. */
export function BackupCard() {
  const offline = useOffline();
  const queryClient = useQueryClient();
  const list = useQuery({ queryKey: backupsKey, queryFn: () => apiFetch<BackupList>('/backups') });
  const run = useMutation({
    mutationFn: () => apiFetch<BackupRunResult>('/backups', { method: 'POST' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: backupsKey }),
  });

  const data = list.data;
  const latest = data?.backups[0];

  return (
    <Card className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold text-brand-900">Sao lưu</h2>
        <p className="mt-1 text-stone-700">
          Mỗi tuần một lần (khoảng 2 giờ sáng Chủ nhật, giờ Việt Nam) app tự lưu toàn bộ gia phả thành một file JSON
          trong kho lưu trữ R2 của Cloudflare và giữ {data?.keep ?? 52} bản gần nhất (khoảng một năm). Tuần nào không có
          thay đổi thì không tạo bản mới.
        </p>
      </div>

      {list.isPending && offline ? (
        <p className="text-stone-600">Cần có mạng để xem các bản sao lưu.</p>
      ) : list.isPending ? (
        <p className="text-stone-500">Đang tải…</p>
      ) : list.isError ? (
        <ErrorBox>{errorMessage(list.error)}</ErrorBox>
      ) : !data!.enabled ? (
        <div className="rounded-lg bg-amber-50 px-4 py-3 text-amber-900 ring-1 ring-inset ring-amber-200">
          Chưa bật sao lưu tự động: Worker chưa được gắn kho R2 (xem mục “Sao lưu và khôi phục” trong README). Trong lúc
          đó vẫn tải được toàn bộ dữ liệu về máy bằng nút bên dưới.
        </div>
      ) : latest ? (
        <div className="space-y-1">
          <p>
            Bản gần nhất: <span className="font-medium">{formatDateTime(latest.createdAt)}</span>
            <span className="text-stone-600"> · {describe(latest)}</span>
          </p>
          <p className={data!.upToDate ? 'text-emerald-800' : 'text-stone-600'}>
            {data!.upToDate
              ? 'Dữ liệu hiện tại đã có trong bản này.'
              : 'Có thay đổi sau bản này; lần sao lưu tới sẽ lưu lại.'}
          </p>
        </div>
      ) : (
        <p className="text-stone-600">Chưa có bản sao lưu nào.</p>
      )}

      {run.isError && <ErrorBox>{errorMessage(run.error)}</ErrorBox>}
      {run.isSuccess && (
        <Notice>
          {run.data.created
            ? `Đã sao lưu (${describe(run.data.backup)}).`
            : 'Không có thay đổi nào từ bản gần nhất nên không tạo bản mới.'}
        </Notice>
      )}

      <div className="flex flex-wrap gap-3">
        {data?.enabled && (
          <Button onClick={() => run.mutate()} disabled={run.isPending || offline}>
            {run.isPending ? 'Đang sao lưu…' : 'Sao lưu ngay'}
          </Button>
        )}
        <a href="/api/export.json" download className={linkClass}>
          Tải dữ liệu hiện tại (JSON)
        </a>
      </div>

      {data && data.backups.length > 0 && (
        <details className="rounded-lg ring-1 ring-stone-200">
          <summary className="cursor-pointer px-4 py-2.5 font-medium text-brand-800">
            Tất cả {data.backups.length} bản sao lưu
          </summary>
          <ul className="divide-y divide-stone-200 border-t border-stone-200">
            {data.backups.map((b) => (
              <li key={b.name} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-2.5">
                <span>
                  <span className="font-medium">{formatDateTime(b.createdAt)}</span>
                  <span className="text-sm text-stone-600"> · {describe(b)}</span>
                </span>
                <a
                  href={`/api/backups/${encodeURIComponent(b.name)}`}
                  download={b.name}
                  className="text-sm text-brand-800 underline"
                >
                  Tải về
                </a>
              </li>
            ))}
          </ul>
        </details>
      )}

      <p className="text-sm text-stone-600">
        Khôi phục: lỡ sửa hoặc xóa nhầm trong vòng 7 ngày thì đưa cả cơ sở dữ liệu về một thời điểm trước bằng D1 Time
        Travel; lâu hơn thì nạp lại một file sao lưu bằng lệnh <code>scripts/restore-backup.ts</code>. Cách làm từng
        bước có trong README, mục “Sao lưu và khôi phục”.
      </p>
    </Card>
  );
}
