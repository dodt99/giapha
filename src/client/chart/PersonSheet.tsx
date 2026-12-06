import { useEffect, type ReactNode } from 'react';
import { Link } from 'react-router';
import { biologicalParentsOf, lifeSpan, type TreeIndex } from '../../shared/tree-index';
import { useCurrentUser } from '../auth';
import { capitalize, daysUntilText, formatSolar, gioAnchorText, gioInfo, weekdayOf } from '../format';
import { withReturn } from '../return-to';

const linkClass =
  'inline-flex items-center rounded-lg px-3 py-1.5 text-sm font-medium ring-1 ring-inset focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700';
const primaryLink = `${linkClass} bg-brand-700 text-white ring-brand-700 hover:bg-brand-800`;
const secondaryLink = `${linkClass} bg-white text-brand-800 ring-stone-300 hover:bg-brand-50`;

export function SheetButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className={secondaryLink}>
      {children}
    </button>
  );
}

/** Bảng thông tin nhanh về người đang chọn trên phả đồ. */
export function PersonSheet({
  index,
  personId,
  returnTo,
  showAround = true,
  onClose,
  children,
}: {
  index: TreeIndex;
  personId: string;
  /** Đường dẫn trang phả đồ hiện tại, để thêm/sửa xong thì quay lại. */
  returnTo: string;
  showAround?: boolean;
  onClose: () => void;
  /** Nút thêm (ví dụ "Tới nhánh của người này"). */
  children?: ReactNode;
}) {
  const isAdmin = useCurrentUser().role === 'admin';

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const person = index.person(personId);
  if (!person) return null;
  const base = `/nguoi/${person.id}`;
  const gen = index.generation(person.id);
  const span = lifeSpan(person, index.calendar);
  const gio = person.living !== 'alive' ? gioInfo(person.death, index.calendar, index.tree.settings.gioRules) : null;
  const bio = biologicalParentsOf(index, person.id);
  const canAddParent = !bio || bio.partner2Id === null;
  const hasUnions = index.unionsOf(person.id).length > 0;
  const back = (to: string) => withReturn(to, returnTo);

  return (
    <section
      aria-label={`Thông tin ${person.fullName}`}
      className="absolute inset-x-2 bottom-2 z-20 max-h-[70%] overflow-y-auto rounded-xl bg-white p-4 shadow-xl ring-1 ring-stone-300 sm:inset-x-auto sm:left-3 sm:w-[26rem]"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-bold leading-snug text-brand-900">{person.fullName}</h2>
          {person.commonName && <p className="text-stone-700">{person.commonName}</p>}
          <p className="text-sm text-stone-600">
            {[gen ? `Đời ${gen}` : null, span, person.living === 'deceased' ? 'đã mất' : person.living === 'alive' ? 'còn sống' : null]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng"
          className="-mr-1 -mt-1 rounded-lg p-1.5 text-stone-500 hover:bg-stone-100 hover:text-stone-800"
        >
          <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </div>

      {gio && (
        <p className="mt-2 text-sm">
          <span className="text-stone-500">Giỗ: </span>
          {capitalize(gioAnchorText(gio.anchor))}
          {gio.next && (
            <span className="block text-stone-600">
              Lần tới: {weekdayOf(gio.next.date)}, {formatSolar(gio.next.date)} ({daysUntilText(gio.next.daysUntil)})
            </span>
          )}
        </p>
      )}

      <div className="mt-3 flex flex-wrap gap-2">
        <Link to={base} className={primaryLink}>
          Xem hồ sơ
        </Link>
        {showAround && (
          <Link to={`/pha-do/${person.id}`} className={secondaryLink}>
            Quanh người này
          </Link>
        )}
        {children}
      </div>

      {isAdmin && (
        <div className="mt-3 flex flex-wrap gap-2 border-t border-stone-200 pt-3">
          <Link to={back(`${base}/sua`)} className={secondaryLink}>
            Sửa
          </Link>
          <Link to={back(`${base}/them/vo-chong`)} className={secondaryLink}>
            Thêm vợ/chồng
          </Link>
          <Link to={back(`${base}/them/con${hasUnions ? '' : '?voi=khong-ro'}`)} className={secondaryLink}>
            Thêm con
          </Link>
          {canAddParent && (
            <Link to={back(`${base}/them/cha-me`)} className={secondaryLink}>
              Thêm cha/mẹ
            </Link>
          )}
        </div>
      )}
    </section>
  );
}
