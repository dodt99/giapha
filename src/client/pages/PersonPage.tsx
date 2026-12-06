import { useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { formatFlexDateWithEquivalent } from '../../shared/flexdate';
import {
  biologicalParentsOf,
  CHILD_KIND_LABELS,
  GENDER_LABELS,
  parentLabel,
  rankOf,
  siblingsOf,
  spouseLabel,
  spouseOf,
  type TreeIndex,
} from '../../shared/tree-index';
import type { Person, Union, UnionChild } from '../../shared/types';
import { errorMessage } from '../api';
import { useCurrentUser } from '../auth';
import { ChildLinkDialog, UnionDialog } from '../components/RelationDialogs';
import { Badge, PersonLink, TreeGate } from '../components/tree';
import { Button, Card, ErrorBox, Notice } from '../components/ui';
import { capitalize, daysUntilText, formatSolar, gioAnchorText, gioInfo, weekdayOf } from '../format';
import { useDeletePerson, useDeleteUnion, useRemoveChildLink, useUpdateSettings } from '../mutations';
import { NotFoundPage } from './NotFoundPage';

export function PersonPage() {
  const { id } = useParams();
  return (
    <TreeGate>
      {(index) => {
        const person = id ? index.person(id) : undefined;
        return person ? <Profile key={person.id} person={person} index={index} /> : <NotFoundPage what="người này" />;
      }}
    </TreeGate>
  );
}

const STATUS_TEXT: Partial<Record<Union['status'], string>> = { divorced: 'đã ly hôn', widowed: 'góa' };

/** Nút nhỏ dạng chữ cho các thao tác của admin. */
function SmallAction({ children, onClick, danger = false }: { children: ReactNode; onClick: () => void; danger?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded px-1.5 py-0.5 text-sm underline-offset-2 hover:underline ${danger ? 'text-red-700' : 'text-brand-700'}`}
    >
      {children}
    </button>
  );
}

function SmallLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link
      to={to}
      className="inline-block rounded-lg px-3 py-1.5 text-sm font-medium text-brand-800 ring-1 ring-brand-700/30 hover:bg-brand-50"
    >
      {children}
    </Link>
  );
}

function Section({ title, children, actions }: { title: string; children: ReactNode; actions?: ReactNode }) {
  return (
    <Card className="space-y-3">
      <h2 className="text-lg font-semibold text-brand-900">{title}</h2>
      {children}
      {actions && <div className="flex flex-wrap gap-2 pt-1">{actions}</div>}
    </Card>
  );
}

type DialogState = { type: 'union'; union: Union } | { type: 'child'; link: UnionChild } | null;

function Profile({ person, index }: { person: Person; index: TreeIndex }) {
  const isAdmin = useCurrentUser().role === 'admin';
  const navigate = useNavigate();
  const flash = (useLocation().state as { flash?: string } | null)?.flash;
  const [dialog, setDialog] = useState<DialogState>(null);
  const [error, setError] = useState<string | null>(null);
  const deletePerson = useDeletePerson(() =>
    navigate('/nguoi', { replace: true, state: { flash: `Đã xóa ${person.fullName}` } }),
  );
  const deleteUnion = useDeleteUnion();
  const removeChild = useRemoveChildLink();
  const updateSettings = useUpdateSettings();

  const onError = (err: unknown) => setError(errorMessage(err));

  const gen = index.generation(person.id);
  const isRoot = index.root?.id === person.id;
  const base = `/nguoi/${person.id}`;

  // ----- Thông tin -----
  const { settings } = index.tree;
  const gio = person.living !== 'alive' ? gioInfo(person.death, index.calendar, settings.gioRules) : null;

  const info: [string, ReactNode][] = [
    ['Giới tính', GENDER_LABELS[person.gender]],
    ['Ngày sinh', person.birth ? formatFlexDateWithEquivalent(person.birth, index.calendar) : 'Chưa rõ'],
  ];
  if (person.living !== 'alive') {
    info.push(['Ngày mất', person.death ? formatFlexDateWithEquivalent(person.death, index.calendar) : 'Chưa rõ']);
    if (gio) {
      info.push([
        'Ngày giỗ',
        <>
          <span>{capitalize(gioAnchorText(gio.anchor))}</span>
          {gio.next && (
            <span className="block text-stone-600">
              Lần tới: {weekdayOf(gio.next.date)}, {formatSolar(gio.next.date)} ({daysUntilText(gio.next.daysUntil)})
              {gio.next.yearsSinceDeath === 1 && ', giỗ đầu'} · tiên thường {formatSolar(gio.next.tienThuong)}
            </span>
          )}
        </>,
      ]);
    } else if (person.living === 'deceased') {
      info.push(['Ngày giỗ', <span className="text-stone-500">Chưa đủ ngày, tháng mất để tính</span>]);
    }
    if (person.burialPlace) info.push(['Nơi an táng', person.burialPlace]);
  }
  if (person.otherNames) info.push(['Tên khác', person.otherNames]);

  // ----- Cha mẹ -----
  const parentLinks = index.parentLinksOf(person.id);
  const bio = biologicalParentsOf(index, person.id);
  const bioIds = new Set([bio?.partner1Id, bio?.partner2Id].filter(Boolean));
  const canAddBioParent = !bio || bio.partner2Id === null;
  const knownBioParent = bio ? index.person(bio.partner1Id) : undefined;

  // ----- Anh chị em -----
  const siblings = siblingsOf(index, person.id);

  // ----- Vợ/chồng và con -----
  const unions = index.unionsOf(person.id);
  /** Số cuộc hôn nhân đủ hai người (để biết có cần ghi "vợ cả", "vợ hai"). */
  const coupleCount = unions.filter((u) => u.partner2Id !== null).length;

  function confirmDeletePerson() {
    if (
      window.confirm(
        `Xóa ${person.fullName} khỏi gia phả?\n\nCác quan hệ vợ chồng, cha mẹ – con của người này cũng bị gỡ (những người khác vẫn giữ nguyên). Thao tác được ghi vào nhật ký.`,
      )
    ) {
      deletePerson.mutate(person.id, { onError });
    }
  }

  function confirmSetRoot() {
    const text = index.root
      ? `Đổi thủy tổ từ ${index.root.fullName} sang ${person.fullName}? Đời của mọi người sẽ được tính lại.`
      : `Chọn ${person.fullName} làm thủy tổ (đời 1)?`;
    if (window.confirm(text)) updateSettings.mutate({ rootPersonId: person.id }, { onError });
  }

  return (
    <article className="space-y-5">
      <header className="space-y-2">
        <h1 className="text-2xl font-bold text-brand-900">{person.fullName}</h1>
        {person.commonName && <p className="text-lg text-stone-700">{person.commonName}</p>}
        <div className="flex flex-wrap gap-2">
          {isRoot ? (
            <Badge tone="brand">Thủy tổ · đời 1</Badge>
          ) : gen !== undefined ? (
            <Badge tone="brand">Đời {gen}</Badge>
          ) : index.root ? (
            <Badge tone="amber">Chưa nối với thủy tổ</Badge>
          ) : null}
          {person.living === 'deceased' && <Badge>Đã mất</Badge>}
          {person.living === 'alive' && <Badge>Còn sống</Badge>}
        </div>
        <div className="flex flex-wrap gap-2 pt-1">
          {gen !== undefined && <SmallLink to={`/pha-do?nguoi=${person.id}`}>Xem trên phả đồ</SmallLink>}
          <SmallLink to={`/pha-do/${person.id}`}>Phả đồ quanh người này</SmallLink>
        </div>
        {isAdmin && (
          <div className="flex flex-wrap gap-2">
            <SmallLink to={`${base}/sua`}>Sửa thông tin</SmallLink>
            <SmallLink to={`${base}/them/vo-chong`}>Thêm vợ/chồng</SmallLink>
            <SmallLink to={`${base}/them/con${unions.length ? '' : '?voi=khong-ro'}`}>Thêm con</SmallLink>
            {canAddBioParent && <SmallLink to={`${base}/them/cha-me`}>Thêm cha/mẹ</SmallLink>}
          </div>
        )}
      </header>

      {error && <ErrorBox>{error}</ErrorBox>}
      {flash && !error && <Notice>{flash}</Notice>}

      <Section title="Thông tin">
        <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-[10rem_1fr]">
          {info.map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-stone-500">{label}</dt>
              <dd className="mb-2 sm:mb-0">{value}</dd>
            </div>
          ))}
        </dl>
        {person.notes && <p className="whitespace-pre-line border-t border-stone-200 pt-3">{person.notes}</p>}
      </Section>

      <Section
        title="Cha mẹ"
        actions={
          isAdmin && (
            <>
              {canAddBioParent &&
                (knownBioParent ? (
                  <SmallLink to={`${base}/them/cha-me?la=${knownBioParent.gender === 'female' ? 'cha' : 'me'}`}>
                    Thêm {knownBioParent.gender === 'female' ? 'cha' : 'mẹ'}
                  </SmallLink>
                ) : (
                  <>
                    <SmallLink to={`${base}/them/cha-me?la=cha`}>Thêm cha</SmallLink>
                    <SmallLink to={`${base}/them/cha-me?la=me`}>Thêm mẹ</SmallLink>
                  </>
                ))}
              <SmallLink to={`${base}/them/cha-me?loai=nuoi`}>Thêm cha/mẹ nuôi</SmallLink>
            </>
          )
        }
      >
        {parentLinks.length === 0 ? (
          <p className="text-stone-500">Chưa có thông tin cha mẹ.</p>
        ) : (
          <ul className="space-y-3">
            {parentLinks.map((link) => {
              const u = index.union(link.unionId);
              if (!u) return null;
              const partners = [u.partner1Id, u.partner2Id]
                .map((id) => (id ? index.person(id) : undefined))
                .filter((p): p is Person => p !== undefined);
              return (
                <li key={link.unionId} className="space-y-1">
                  {partners.map((p) => (
                    <div key={p.id} className="flex flex-wrap items-baseline gap-x-2">
                      <span className="w-24 shrink-0 text-stone-500">{parentLabel(p.gender, link.kind, bioIds.has(p.id))}</span>
                      <PersonLink person={p} index={index} />
                    </div>
                  ))}
                  <div className="flex flex-wrap items-center gap-x-2 text-sm text-stone-500">
                    {link.kind !== 'biological' && <span>Là {CHILD_KIND_LABELS[link.kind]}</span>}
                    {link.birthOrder && <span>Con thứ {link.birthOrder}</span>}
                    {u.partner2Id === null && <span>Chưa rõ {partners[0]?.gender === 'female' ? 'cha' : 'mẹ'}</span>}
                    {isAdmin && (
                      <>
                        <SmallAction onClick={() => setDialog({ type: 'child', link })}>Sửa</SmallAction>
                        <SmallAction
                          danger
                          onClick={() => {
                            if (window.confirm(`Gỡ liên kết ${person.fullName} là con của ${partners.map((p) => p.fullName).join(' và ')}?`)) {
                              removeChild.mutate({ unionId: link.unionId, childId: person.id }, { onError });
                            }
                          }}
                        >
                          Gỡ liên kết
                        </SmallAction>
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Section>

      {(siblings.full.length > 0 || siblings.half.length > 0) && (
        <Section title="Anh chị em">
          <ul className="space-y-1">
            {siblings.full.map((p) => (
              <li key={p.id}>
                <PersonLink person={p} index={index} />
              </li>
            ))}
            {siblings.half.map(({ person: p, via }) => (
              <li key={p.id} className="flex flex-wrap items-baseline gap-x-2">
                <PersonLink person={p} index={index} />
                <span className="text-sm text-stone-500">
                  (cùng {via.gender === 'female' ? 'mẹ' : via.gender === 'male' ? 'cha' : 'cha/mẹ'} khác{' '}
                  {via.gender === 'female' ? 'cha' : via.gender === 'male' ? 'mẹ' : 'cha/mẹ'})
                </span>
              </li>
            ))}
          </ul>
        </Section>
      )}

      <Section
        title="Vợ/chồng và con"
        actions={isAdmin && <SmallLink to={`${base}/them/vo-chong`}>Thêm vợ/chồng</SmallLink>}
      >
        {unions.length === 0 ? (
          <p className="text-stone-500">Chưa có thông tin vợ/chồng.</p>
        ) : (
          <ul className="space-y-4">
            {unions.map((u) => {
              const spouseId = spouseOf(u, person.id);
              const spouse = spouseId ? index.person(spouseId) : undefined;
              const children = index.childrenOf(u.id);
              const status = STATUS_TEXT[u.status];
              return (
                <li key={u.id} className="space-y-2 rounded-lg bg-stone-50 p-3 ring-1 ring-stone-200">
                  <div className="flex flex-wrap items-baseline gap-x-2">
                    {spouse ? (
                      <>
                        <span className="font-medium text-stone-600">
                          {spouseLabel(spouse.gender, rankOf(u, person.id), coupleCount)}
                        </span>
                        <PersonLink person={spouse} index={index} />
                      </>
                    ) : (
                      <span className="text-stone-600">
                        Con với người chưa rõ ({person.gender === 'male' ? 'mẹ' : person.gender === 'female' ? 'cha' : 'cha/mẹ'}{' '}
                        chưa rõ)
                      </span>
                    )}
                    {status && <span className="text-sm text-stone-500">· {status}</span>}
                    {u.startDate && (
                      <span className="text-sm text-stone-500">
                        · cưới {formatFlexDateWithEquivalent(u.startDate, index.calendar)}
                      </span>
                    )}
                  </div>
                  {u.notes && <p className="whitespace-pre-line text-sm text-stone-600">{u.notes}</p>}
                  {children.length > 0 ? (
                    <ol className="space-y-1 pl-1">
                      {children.map((link) => {
                        const child = index.person(link.childId);
                        if (!child) return null;
                        return (
                          <li key={link.childId} className="flex flex-wrap items-baseline gap-x-2">
                            <span className="w-6 shrink-0 text-right text-stone-500">{link.birthOrder ?? '–'}.</span>
                            <PersonLink person={child} index={index} />
                            {link.kind !== 'biological' && (
                              <span className="text-sm text-stone-500">({CHILD_KIND_LABELS[link.kind]})</span>
                            )}
                            {isAdmin && (
                              <span className="text-sm">
                                <SmallAction onClick={() => setDialog({ type: 'child', link })}>Sửa</SmallAction>
                                <SmallAction
                                  danger
                                  onClick={() => {
                                    if (window.confirm(`Gỡ ${child.fullName} khỏi danh sách con của cặp này? Người này vẫn còn trong gia phả.`)) {
                                      removeChild.mutate({ unionId: u.id, childId: child.id }, { onError });
                                    }
                                  }}
                                >
                                  Gỡ
                                </SmallAction>
                              </span>
                            )}
                          </li>
                        );
                      })}
                    </ol>
                  ) : (
                    <p className="text-sm text-stone-500">Chưa có con.</p>
                  )}
                  {isAdmin && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      <SmallLink to={`${base}/them/con?voi=${spouseId ?? 'khong-ro'}`}>Thêm con</SmallLink>
                      {!spouse && (
                        <SmallLink to={`${base}/them/vo-chong?cap=${u.id}`}>
                          Thêm {person.gender === 'male' ? 'mẹ' : person.gender === 'female' ? 'cha' : 'cha/mẹ'} của các con
                        </SmallLink>
                      )}
                      <Button variant="secondary" className="px-3 py-1.5 text-sm" onClick={() => setDialog({ type: 'union', union: u })}>
                        Sửa
                      </Button>
                      <Button
                        variant="danger"
                        className="px-3 py-1.5 text-sm"
                        onClick={() => {
                          const msg = spouse
                            ? `Xóa quan hệ vợ chồng giữa ${person.fullName} và ${spouse.fullName}?`
                            : `Xóa nhóm "con với người chưa rõ" của ${person.fullName}?`;
                          if (window.confirm(`${msg}${children.length ? `\n\n${children.length} người con sẽ không còn gắn với cặp này (vẫn còn trong gia phả).` : ''}`)) {
                            deleteUnion.mutate(u.id, { onError });
                          }
                        }}
                      >
                        Xóa
                      </Button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Section>

      {isAdmin && (
        <div className="flex flex-wrap gap-3 border-t border-stone-200 pt-5">
          {!isRoot && (
            <Button variant="secondary" onClick={confirmSetRoot} disabled={updateSettings.isPending}>
              Đặt làm thủy tổ
            </Button>
          )}
          <Button variant="danger" onClick={confirmDeletePerson} disabled={deletePerson.isPending}>
            Xóa người này
          </Button>
        </div>
      )}

      {dialog?.type === 'union' && (
        <UnionDialog union={dialog.union} personId={person.id} index={index} onClose={() => setDialog(null)} />
      )}
      {dialog?.type === 'child' && <ChildLinkDialog link={dialog.link} index={index} onClose={() => setDialog(null)} />}
    </article>
  );
}
