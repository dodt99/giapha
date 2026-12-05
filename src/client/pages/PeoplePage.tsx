import { useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { searchByText } from '../../shared/search';
import { comparePersons, lifeSpan, type TreeIndex } from '../../shared/tree-index';
import { useCurrentUser } from '../auth';
import { Segmented, TextInput } from '../components/form';
import { Badge, GenderDot, TreeGate } from '../components/tree';
import { Card, Notice } from '../components/ui';

const PAGE_SIZE = 100;

type Filter = 'all' | 'unlinked';

export function PeoplePage() {
  return <TreeGate>{(index) => <PeopleList index={index} />}</TreeGate>;
}

function PeopleList({ index }: { index: TreeIndex }) {
  const user = useCurrentUser();
  const flash = (useLocation().state as { flash?: string } | null)?.flash;
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [limit, setLimit] = useState(PAGE_SIZE);

  const sorted = useMemo(() => [...index.tree.persons].sort(comparePersons(index)), [index]);
  const filtered = filter === 'unlinked' ? sorted.filter((p) => index.generation(p.id) === undefined) : sorted;
  const results = query.trim()
    ? searchByText(filtered, query, (p) => [p.fullName, p.commonName, p.otherNames], 200)
    : filtered;
  const shown = results.slice(0, limit);

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-brand-900">
          Danh sách người <span className="text-lg font-normal text-stone-500">({index.tree.persons.length})</span>
        </h1>
        {user.role === 'admin' && (
          <Link
            to="/nguoi/moi"
            className="rounded-lg bg-brand-700 px-4 py-2.5 font-medium text-white hover:bg-brand-800"
          >
            Thêm người
          </Link>
        )}
      </div>

      {flash && <Notice>{flash}</Notice>}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <TextInput
          type="search"
          aria-label="Tìm theo tên"
          placeholder="Tìm theo tên (gõ không dấu cũng được)"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setLimit(PAGE_SIZE);
          }}
          className="sm:max-w-sm"
        />
        {index.root && (
          <Segmented<Filter>
            label="Lọc"
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'all', label: 'Tất cả' },
              { value: 'unlinked', label: 'Chưa nối với thủy tổ' },
            ]}
          />
        )}
      </div>

      {!index.root && index.tree.persons.length > 0 && (
        <p className="text-stone-600">
          Chưa chọn thủy tổ nên chưa tính được đời.{' '}
          {user.role === 'admin' && (
            <Link to="/cai-dat" className="text-brand-800 underline">
              Chọn thủy tổ
            </Link>
          )}
        </p>
      )}

      {results.length === 0 ? (
        <p className="text-stone-600">{index.tree.persons.length === 0 ? 'Gia phả chưa có ai.' : 'Không tìm thấy ai.'}</p>
      ) : (
        <Card padded={false} className="overflow-hidden">
          <ul className="divide-y divide-stone-200">
            {shown.map((p) => {
              const gen = index.generation(p.id);
              const span = lifeSpan(p, index.calendar);
              return (
                <li key={p.id}>
                  <Link to={`/nguoi/${p.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-brand-50">
                    <GenderDot gender={p.gender} />
                    <span className="min-w-0 flex-1">
                      <span className="font-medium">{p.fullName}</span>
                      {p.commonName && <span className="text-stone-600"> ({p.commonName})</span>}
                      {span && <span className="block text-sm text-stone-500">{span}</span>}
                    </span>
                    {index.root?.id === p.id ? (
                      <Badge tone="brand">Thủy tổ</Badge>
                    ) : gen !== undefined ? (
                      <Badge>Đời {gen}</Badge>
                    ) : null}
                  </Link>
                </li>
              );
            })}
          </ul>
          {results.length > shown.length && (
            <button
              type="button"
              onClick={() => setLimit((l) => l + PAGE_SIZE)}
              className="w-full border-t border-stone-200 px-4 py-3 font-medium text-brand-800 hover:bg-brand-50"
            >
              Xem thêm ({results.length - shown.length} người nữa)
            </button>
          )}
        </Card>
      )}
    </section>
  );
}
