import { errorMessage } from '../api';
import { useCurrentUser } from '../auth';
import { Card, ErrorBox, Loading } from '../components/ui';
import { useTree } from '../queries';

export function HomePage() {
  const user = useCurrentUser();
  const tree = useTree();

  if (tree.isPending) return <Loading />;
  if (tree.isError) return <ErrorBox>{errorMessage(tree.error)}</ErrorBox>;

  const { persons, unions, settings } = tree.data;
  return (
    <section className="space-y-6">
      <h1 className="text-2xl font-bold text-brand-900">{settings.clanName || 'Gia phả dòng họ'}</h1>
      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <p className="text-sm text-stone-600">Số người trong gia phả</p>
          <p className="text-3xl font-semibold">{persons.length}</p>
        </Card>
        <Card>
          <p className="text-sm text-stone-600">Số cặp vợ chồng</p>
          <p className="text-3xl font-semibold">{unions.length}</p>
        </Card>
      </div>
      {persons.length === 0 && (
        <p className="text-stone-700">
          {user.role === 'admin'
            ? 'Gia phả chưa có ai. Màn hình nhập người và phả đồ đang được làm tiếp.'
            : 'Gia phả chưa có dữ liệu. Admin của dòng họ sẽ nhập dần.'}
        </p>
      )}
    </section>
  );
}
