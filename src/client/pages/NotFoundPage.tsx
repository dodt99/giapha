import { Link } from 'react-router';

export function NotFoundPage({ what = 'trang' }: { what?: string }) {
  return (
    <section className="space-y-2">
      <h1 className="text-xl font-bold">Không tìm thấy {what}</h1>
      <p className="text-stone-600">Có thể đường dẫn đã sai hoặc dữ liệu đã bị xóa.</p>
      <Link to="/" className="text-brand-700 underline">
        Về trang chủ
      </Link>
    </section>
  );
}
