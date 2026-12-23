import { useEffect, type ReactNode } from 'react';
import { biologicalParentsOf, lifeSpan, type TreeIndex } from '../../shared/tree-index';
import { useCanEdit } from '../auth';
import { CloseIcon } from '../components/icons';
import { Avatar } from '../components/tree';
import { Button, ButtonLink } from '../components/ui';
import { daysUntilText, formatSolar, gioAnchorText, gioInfo, weekdayOf } from '../format';
import { withReturn } from '../return-to';

export function SheetButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <Button variant="secondary" size="sm" onClick={onClick}>
      {children}
    </Button>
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
  const isAdmin = useCanEdit();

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
      data-sheet
      aria-label={`Thông tin ${person.fullName}`}
      className="absolute inset-x-0 bottom-0 z-20 max-h-[70%] animate-rise space-y-4 overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl shadow-stone-950/20 ring-1 ring-stone-950/8 sm:inset-x-auto sm:bottom-3 sm:left-3 sm:w-[25rem] sm:rounded-3xl"
    >
      <div className="flex items-start gap-3.5">
        <Avatar person={person} />
        <div className="min-w-0 flex-1">
          <h2 className="text-lg leading-snug font-semibold tracking-tight">{person.fullName}</h2>
          {person.commonName && <p className="text-stone-600">{person.commonName}</p>}
          <p className="text-sm text-stone-500">
            {[gen ? `Đời ${gen}` : null, span, person.living === 'deceased' ? 'đã mất' : person.living === 'alive' ? 'còn sống' : null]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng"
          className="-mt-1.5 -mr-1.5 flex size-10 shrink-0 items-center justify-center rounded-full text-stone-500 transition hover:bg-stone-100 hover:text-stone-900 focus-visible:outline-2 focus-visible:outline-stone-900 active:scale-90"
        >
          <CloseIcon />
        </button>
      </div>

      {gio && (
        <p className="text-sm">
          <span className="text-stone-500">Giỗ </span>
          {gioAnchorText(gio.anchor)}
          {gio.next && (
            <span className="block text-stone-500">
              Lần tới {weekdayOf(gio.next.date).toLowerCase()}, {formatSolar(gio.next.date)} ({daysUntilText(gio.next.daysUntil)})
            </span>
          )}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        <ButtonLink size="sm" to={base}>
          Xem hồ sơ
        </ButtonLink>
        {showAround && (
          <ButtonLink size="sm" variant="secondary" to={`/pha-do/${person.id}`}>
            Quanh người này
          </ButtonLink>
        )}
        {children}
      </div>

      {isAdmin && (
        <div className="-mx-2 flex flex-wrap border-t border-stone-950/6 pt-2">
          <ButtonLink size="sm" variant="quiet" className="px-2.5" to={back(`${base}/sua`)}>
            Sửa
          </ButtonLink>
          <ButtonLink size="sm" variant="quiet" className="px-2.5" to={back(`${base}/them/vo-chong`)}>
            Thêm vợ/chồng
          </ButtonLink>
          <ButtonLink size="sm" variant="quiet" className="px-2.5" to={back(`${base}/them/con${hasUnions ? '' : '?voi=khong-ro'}`)}>
            Thêm con
          </ButtonLink>
          {canAddParent && (
            <ButtonLink size="sm" variant="quiet" className="px-2.5" to={back(`${base}/them/cha-me`)}>
              Thêm cha/mẹ
            </ButtonLink>
          )}
        </div>
      )}
    </section>
  );
}
