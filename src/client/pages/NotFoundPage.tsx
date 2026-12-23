import { ButtonLink } from '../components/ui';

export function NotFoundPage({ what = 'trang' }: { what?: string }) {
  return (
    <section className="mx-auto max-w-sm space-y-5 py-16 text-center">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">Không tìm thấy {what}</h1>
        <p className="text-stone-600">Có thể đường dẫn đã sai hoặc dữ liệu đã bị xóa.</p>
      </div>
      <ButtonLink to="/" variant="secondary">
        Về trang chủ
      </ButtonLink>
    </section>
  );
}
