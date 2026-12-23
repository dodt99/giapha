import { useState } from 'react';
import { searchByText } from '../../shared/search';
import { lifeSpan, type TreeIndex } from '../../shared/tree-index';
import type { Person } from '../../shared/types';
import { SearchInput } from './form';
import { Avatar } from './tree';
import { Button } from './ui';

function PersonSummary({ person, index }: { person: Person; index: TreeIndex }) {
  const span = lifeSpan(person, index.calendar);
  const gen = index.generation(person.id);
  return (
    <span className="min-w-0">
      <span className="font-medium">{person.fullName}</span>
      {person.commonName && <span className="text-stone-600"> ({person.commonName})</span>}
      <span className="block text-sm text-stone-500">
        {[span, gen ? `đời ${gen}` : null].filter(Boolean).join(' · ') || 'Chưa có năm sinh, năm mất'}
      </span>
    </span>
  );
}

/** Tìm và chọn một người đã có trong gia phả (gõ không dấu cũng được). */
export function PersonPicker({
  index,
  value,
  onChange,
  exclude,
  label = 'Tìm theo tên',
}: {
  index: TreeIndex;
  value: string | null;
  onChange: (id: string | null) => void;
  exclude?: ReadonlySet<string>;
  label?: string;
}) {
  const [query, setQuery] = useState('');
  const selected = value ? index.person(value) : undefined;

  if (selected) {
    return (
      <div className="flex items-center gap-3 rounded-xl bg-stone-100 px-4 py-3">
        <Avatar person={selected} />
        <PersonSummary person={selected} index={index} />
        <Button variant="secondary" size="sm" className="ml-auto shrink-0" onClick={() => onChange(null)}>
          Đổi
        </Button>
      </div>
    );
  }

  const candidates = exclude ? index.tree.persons.filter((p) => !exclude.has(p.id)) : index.tree.persons;
  const results = searchByText(candidates, query, (p) => [p.fullName, p.commonName, p.otherNames], 8);

  return (
    <div className="space-y-2">
      <SearchInput
        aria-label={label}
        placeholder={label}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      {query.trim() && (
        <ul className="animate-fade rounded-xl p-1 ring-1 ring-stone-950/8">
          {results.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => onChange(p.id)}
                className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left transition-colors hover:bg-stone-100 focus-visible:bg-stone-100 focus-visible:outline-none"
              >
                <Avatar person={p} />
                <PersonSummary person={p} index={index} />
              </button>
            </li>
          ))}
          {results.length === 0 && <li className="px-3 py-2.5 text-stone-500">Không tìm thấy ai</li>}
        </ul>
      )}
    </div>
  );
}
