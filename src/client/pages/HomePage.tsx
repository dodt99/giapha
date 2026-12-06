import { Link } from 'react-router';
import type { TreeIndex } from '../../shared/tree-index';
import { useCurrentUser } from '../auth';
import { PersonLink, TreeGate } from '../components/tree';
import { Card } from '../components/ui';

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

const primaryLink = 'inline-block rounded-lg bg-brand-700 px-4 py-2.5 font-medium text-white hover:bg-brand-800';
const secondaryLink =
  'inline-block rounded-lg bg-white px-4 py-2.5 font-medium text-stone-800 ring-1 ring-stone-300 hover:bg-stone-50';

function Home({ index }: { index: TreeIndex }) {
  const isAdmin = useCurrentUser().role === 'admin';
  const { persons, unions, settings } = index.tree;
  const generations = persons.map((p) => index.generation(p.id)).filter((g): g is number => g !== undefined);
  const deepest = generations.length ? Math.max(...generations) : null;
  const unlinked = index.root ? persons.length - generations.length : 0;

  if (persons.length === 0) {
    return (
      <section className="space-y-5">
        <h1 className="text-2xl font-bold text-brand-900">{settings.clanName || 'Gia phả dòng họ'}</h1>
        {isAdmin ? (
          <Card className="space-y-3">
            <p>Gia phả chưa có ai. Hãy bắt đầu bằng thủy tổ (người đứng đầu, đời 1), rồi thêm dần vợ/chồng và con cháu từ hồ sơ của từng người.</p>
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
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Số người trong gia phả" value={persons.length} />
        <Stat label="Số cặp vợ chồng" value={unions.filter((u) => u.partner2Id !== null).length} />
        <Stat label="Số đời" value={deepest ?? '–'} />
      </div>
      <div className="flex flex-wrap gap-3">
        {index.root && (
          <Link to="/pha-do" className={primaryLink}>
            Xem phả đồ
          </Link>
        )}
        <Link to="/nguoi" className={index.root ? secondaryLink : primaryLink}>
          Xem danh sách người
        </Link>
        {isAdmin && (
          <Link to="/nguoi/moi" className={secondaryLink}>
            Thêm người
          </Link>
        )}
      </div>
      {isAdmin && !index.root && (
        <p className="text-stone-700">
          Chưa chọn thủy tổ nên chưa tính được đời.{' '}
          <Link to="/cai-dat" className="text-brand-800 underline">
            Chọn thủy tổ
          </Link>
        </p>
      )}
      {isAdmin && unlinked > 0 && (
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
