import { useId, useMemo, useState, type KeyboardEvent } from 'react';
import { searchByText } from '../../shared/search';
import { lifeSpan, type TreeIndex } from '../../shared/tree-index';
import { inputBaseClass } from '../components/form';

/** Ô tìm người trên phả đồ (gõ không dấu cũng được). */
export function ChartSearch({
  index,
  onPick,
  className = '',
}: {
  index: TreeIndex;
  onPick: (personId: string) => void;
  className?: string;
}) {
  const id = useId();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const results = useMemo(
    () => (query.trim() ? searchByText(index.tree.persons, query, (p) => [p.fullName, p.commonName, p.otherNames], 8) : []),
    [index, query],
  );
  const showList = open && query.trim() !== '';

  function pick(personId: string) {
    setOpen(false);
    setQuery('');
    onPick(personId);
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setOpen(true);
      if (results.length) setActive((a) => (a + (e.key === 'ArrowDown' ? 1 : results.length - 1)) % results.length);
    } else if (e.key === 'Enter') {
      const p = results[active];
      if (showList && p) {
        e.preventDefault();
        pick(p.id);
      }
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  }

  return (
    <div className={`relative ${className}`}>
      <input
        type="search"
        role="combobox"
        aria-label="Tìm người trên phả đồ"
        aria-expanded={showList}
        aria-controls={`${id}-list`}
        aria-activedescendant={showList && results[active] ? `${id}-${active}` : undefined}
        aria-autocomplete="list"
        placeholder="Tìm người trên phả đồ"
        autoComplete="off"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setActive(0);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
        className={`${inputBaseClass} w-full py-2`}
      />
      {showList && (
        <ul
          id={`${id}-list`}
          role="listbox"
          aria-label="Kết quả tìm"
          className="absolute inset-x-0 top-full z-30 mt-1 max-h-80 overflow-y-auto rounded-lg bg-white shadow-lg ring-1 ring-stone-300"
        >
          {results.map((p, i) => {
            const gen = index.generation(p.id);
            const detail = [lifeSpan(p, index.calendar), gen ? `đời ${gen}` : null].filter(Boolean).join(' · ');
            return (
              <li
                key={p.id}
                id={`${id}-${i}`}
                role="option"
                aria-selected={i === active}
                // onMouseDown: chọn trước khi ô nhập mất focus (onBlur đóng danh sách)
                onMouseDown={(e) => {
                  e.preventDefault();
                  pick(p.id);
                }}
                onMouseEnter={() => setActive(i)}
                className={`cursor-pointer px-3 py-2 ${i === active ? 'bg-brand-50' : ''}`}
              >
                <span className="font-medium">{p.fullName}</span>
                {p.commonName && <span className="text-stone-600"> ({p.commonName})</span>}
                {detail && <span className="block text-sm text-stone-500">{detail}</span>}
              </li>
            );
          })}
          {results.length === 0 && <li className="px-3 py-2 text-stone-500">Không tìm thấy ai</li>}
        </ul>
      )}
    </div>
  );
}
