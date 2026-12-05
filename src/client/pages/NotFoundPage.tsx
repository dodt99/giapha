import { Link } from 'react-router';

export function NotFoundPage() {
  return (
    <section className="space-y-2">
      <h1 className="text-xl font-bold">Không tìm thấy trang</h1>
      <Link to="/" className="text-brand-700 underline">
        Về trang chủ
      </Link>
    </section>
  );
}
