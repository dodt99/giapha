import { useState } from 'react';
import { searchByText } from '../../shared/search';
import { lifeSpan, type TreeIndex } from '../../shared/tree-index';
import type { Person } from '../../shared/types';
import { Button } from './ui';
import { TextInput } from './form';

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
      <div className="flex items-center justify-between gap-3 rounded-lg bg-brand-50 px-4 py-3 ring-1 ring-brand-100">
        <PersonSummary person={selected} index={index} />
        <Button variant="secondary" className="shrink-0 py-1.5" onClick={() => onChange(null)}>
          Đổi
        </Button>
      </div>
    );
  }

  const candidates = exclude ? index.tree.persons.filter((p) => !exclude.has(p.id)) : index.tree.persons;
  const results = searchByText(candidates, query, (p) => [p.fullName, p.commonName, p.otherNames], 8);

  return (
    <div className="space-y-2">
      <TextInput
        type="search"
        aria-label={label}
        placeholder={label}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        autoComplete="off"
      />
      {query.trim() && (
        <ul className="divide-y divide-stone-200 overflow-hidden rounded-lg ring-1 ring-stone-200">
          {results.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => onChange(p.id)}
                className="flex w-full px-4 py-2.5 text-left hover:bg-brand-50 focus-visible:bg-brand-50 focus-visible:outline-none"
              >
                <PersonSummary person={p} index={index} />
              </button>
            </li>
          ))}
          {results.length === 0 && <li className="px-4 py-2.5 text-stone-500">Không tìm thấy ai</li>}
        </ul>
      )}
    </div>
  );
}
