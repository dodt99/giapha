import { useQuery } from '@tanstack/react-query';

async function fetchHealth(): Promise<{ ok: boolean }> {
  const res = await fetch('/api/health');
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export function HomePage() {
  const health = useQuery({ queryKey: ['health'], queryFn: fetchHealth });

  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-bold text-brand-900">Gia phả dòng họ</h1>
      <p>Ứng dụng đang được xây dựng.</p>
      <p className="text-sm text-stone-600">
        Kết nối máy chủ:{' '}
        {health.isPending
          ? 'đang kiểm tra…'
          : health.data?.ok
            ? 'hoạt động bình thường'
            : 'không kết nối được'}
      </p>
    </section>
  );
}
