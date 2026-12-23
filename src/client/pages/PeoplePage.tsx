import { useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { searchByText } from '../../shared/search';
import { comparePersons, lifeSpan, type TreeIndex } from '../../shared/tree-index';
import { useCanEdit } from '../auth';
import { SearchInput, Segmented } from '../components/form';
import { ChevronRightIcon } from '../components/icons';
import { Avatar, Badge, TreeGate } from '../components/tree';
import { ButtonLink, Card, Notice, PageHeader } from '../components/ui';

const PAGE_SIZE = 100;

type Filter = 'all' | 'unlinked';

export function PeoplePage() {
  return <TreeGate>{(index) => <PeopleList index={index} />}</TreeGate>;
}

function PeopleList({ index }: { index: TreeIndex }) {
  const canEdit = useCanEdit();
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
    <section className="space-y-6">
      <PageHeader title="Danh sách người" sub={`${index.tree.persons.length} người trong gia phả`}>
        {canEdit && <ButtonLink to="/nguoi/moi">Thêm người</ButtonLink>}
      </PageHeader>

      {flash && <Notice>{flash}</Notice>}

      <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center">
        <SearchInput
          aria-label="Tìm theo tên"
          placeholder="Tìm theo tên, không cần gõ dấu"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setLimit(PAGE_SIZE);
          }}
          className="w-full sm:max-w-sm"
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
          {canEdit && (
            <Link to="/cai-dat" viewTransition className="font-medium text-stone-900 underline underline-offset-4">
              Chọn thủy tổ
            </Link>
          )}
        </p>
      )}

      {results.length === 0 ? (
        <p className="text-stone-600">{index.tree.persons.length === 0 ? 'Gia phả chưa có ai.' : 'Không tìm thấy ai.'}</p>
      ) : (
        <Card padded={false} className="overflow-hidden">
          <ul className="p-1.5">
            {shown.map((p) => {
              const gen = index.generation(p.id);
              const span = lifeSpan(p, index.calendar);
              return (
                <li key={p.id}>
                  <Link
                    to={`/nguoi/${p.id}`}
                    viewTransition
                    className="group flex items-center gap-3.5 rounded-xl px-3 py-2.5 transition-colors hover:bg-stone-100 focus-visible:bg-stone-100 focus-visible:outline-none active:bg-stone-200/70"
                  >
                    <Avatar person={p} />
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
                    <ChevronRightIcon className="size-4 text-stone-400 transition-transform duration-200 group-hover:translate-x-0.5" />
                  </Link>
                </li>
              );
            })}
          </ul>
          {results.length > shown.length && (
            <button
              type="button"
              onClick={() => setLimit((l) => l + PAGE_SIZE)}
              className="w-full border-t border-stone-950/6 px-4 py-3.5 font-medium transition-colors hover:bg-stone-100"
            >
              Xem thêm ({results.length - shown.length} người nữa)
            </button>
          )}
        </Card>
      )}
    </section>
  );
}
