import { useState, type ReactNode } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router';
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
import { useCanEdit } from '../auth';
import { useConfirm } from '../components/confirm-context';
import { ChildLinkDialog, UnionDialog } from '../components/RelationDialogs';
import { Avatar, Badge, PersonLink, TreeGate } from '../components/tree';
import { Button, ButtonLink, Card, CardTitle, ErrorBox, Notice } from '../components/ui';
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
      className={`rounded-lg px-2.5 py-1.5 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-stone-900 ${
        danger ? 'text-red-700 hover:bg-red-50' : 'text-stone-500 hover:bg-stone-100 hover:text-stone-900'
      }`}
    >
      {children}
    </button>
  );
}

const SmallLink = (props: { to: string; children: ReactNode }) => <ButtonLink variant="secondary" size="sm" {...props} />;

function Section({
  title,
  children,
  actions,
  className = '',
}: {
  title: string;
  children: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <Card className={`space-y-4 ${className}`}>
      <CardTitle>{title}</CardTitle>
      {children}
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </Card>
  );
}

type DialogState = { type: 'union'; union: Union } | { type: 'child'; link: UnionChild } | null;

function Profile({ person, index }: { person: Person; index: TreeIndex }) {
  const isAdmin = useCanEdit();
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
  const confirm = useConfirm();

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

  async function confirmDeletePerson() {
    const ok = await confirm({
      title: `Xóa ${person.fullName} khỏi gia phả?`,
      body: 'Các quan hệ vợ chồng, cha mẹ – con của người này cũng bị gỡ (những người khác vẫn giữ nguyên). Thao tác được ghi vào nhật ký.',
      action: 'Xóa',
      danger: true,
    });
    if (ok) deletePerson.mutate(person.id, { onError });
  }

  async function confirmSetRoot() {
    const ok = await confirm(
      index.root
        ? {
            title: `Đổi thủy tổ sang ${person.fullName}?`,
            body: `Thủy tổ hiện tại là ${index.root.fullName}. Đời của mọi người sẽ được tính lại.`,
            action: 'Đổi thủy tổ',
          }
        : { title: `Chọn ${person.fullName} làm thủy tổ (đời 1)?`, action: 'Chọn' },
    );
    if (ok) updateSettings.mutate({ rootPersonId: person.id }, { onError });
  }

  /** Gỡ một người con khỏi một cặp cha mẹ (cả hai người vẫn còn trong gia phả). */
  async function confirmUnlink(link: UnionChild, title: string) {
    const ok = await confirm({ title, body: 'Mọi người liên quan vẫn còn trong gia phả.', action: 'Gỡ', danger: true });
    if (ok) removeChild.mutate({ unionId: link.unionId, childId: link.childId }, { onError });
  }

  async function confirmDeleteUnion(u: Union, spouse: Person | undefined, childCount: number) {
    const ok = await confirm({
      title: spouse
        ? `Xóa quan hệ vợ chồng giữa ${person.fullName} và ${spouse.fullName}?`
        : `Xóa nhóm “con với người chưa rõ” của ${person.fullName}?`,
      body:
        childCount > 0
          ? `${childCount} người con sẽ không còn gắn với cặp này (vẫn còn trong gia phả).`
          : 'Mọi người liên quan vẫn còn trong gia phả.',
      action: 'Xóa',
      danger: true,
    });
    if (ok) deleteUnion.mutate(u.id, { onError });
  }

  return (
    <article className="space-y-6">
      <header className="space-y-5">
        <div className="flex items-center gap-4 sm:gap-5">
          <Avatar person={person} large />
          <div className="min-w-0 space-y-1.5">
            <h1 className="text-[1.75rem] leading-tight font-semibold tracking-tight">{person.fullName}</h1>
            <div className="flex flex-wrap items-center gap-2">
              {person.commonName && <span className="mr-1 text-stone-600">{person.commonName}</span>}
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
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {gen !== undefined && (
            <ButtonLink size="sm" to={`/pha-do?nguoi=${person.id}`}>
              Xem trên phả đồ
            </ButtonLink>
          )}
          <SmallLink to={`/pha-do/${person.id}`}>Phả đồ quanh người này</SmallLink>
          {isAdmin && <SmallLink to={`${base}/sua`}>Sửa thông tin</SmallLink>}
        </div>
      </header>

      {error && <ErrorBox>{error}</ErrorBox>}
      {flash && !error && <Notice>{flash}</Notice>}

      {/* Điện thoại: thông tin, cha mẹ, anh chị em, vợ chồng con. Màn hình rộng: hai cột. */}
      <div className="flex flex-col gap-5 lg:grid lg:grid-cols-[minmax(0,1fr)_21rem] lg:items-start">
        <div className="contents lg:block lg:space-y-5">
          <Section title="Thông tin" className="order-1">
            <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-[8rem_minmax(0,1fr)]">
              {info.map(([label, value]) => (
                <div key={label} className="sm:contents">
                  <dt className="text-sm text-stone-500 sm:text-base">{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
            {person.notes && <p className="max-w-prose border-t border-stone-950/6 pt-4 whitespace-pre-line">{person.notes}</p>}
          </Section>

          <Section
            title="Vợ/chồng và con"
            className="order-4"
            actions={
              isAdmin && (
                <>
                  <SmallLink to={`${base}/them/vo-chong`}>Thêm vợ/chồng</SmallLink>
                  {unions.length === 0 && <SmallLink to={`${base}/them/con?voi=khong-ro`}>Thêm con</SmallLink>}
                </>
              )
            }
          >
            {unions.length === 0 ? (
              <p className="text-stone-500">Chưa có thông tin vợ/chồng.</p>
            ) : (
              <ul className="divide-y divide-stone-950/6 border-b border-stone-950/6">
                {unions.map((u) => (
                  <UnionItem
                    key={u.id}
                    union={u}
                    person={person}
                    index={index}
                    coupleCount={coupleCount}
                    onEdit={() => setDialog({ type: 'union', union: u })}
                    onDelete={(spouse, childCount) => void confirmDeleteUnion(u, spouse, childCount)}
                    onEditChild={(link) => setDialog({ type: 'child', link })}
                    onUnlinkChild={(link, child) =>
                      void confirmUnlink(link, `Gỡ ${child.fullName} khỏi danh sách con của cặp này?`)
                    }
                  />
                ))}
              </ul>
            )}
          </Section>
        </div>

        <div className="contents lg:block lg:space-y-5">
          <Section
            title="Cha mẹ"
            className="order-2"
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
              <ul className="space-y-5">
                {parentLinks.map((link) => {
                  const u = index.union(link.unionId);
                  if (!u) return null;
                  const partners = [u.partner1Id, u.partner2Id]
                    .map((id) => (id ? index.person(id) : undefined))
                    .filter((p): p is Person => p !== undefined);
                  return (
                    <li key={link.unionId} className="space-y-3">
                      {partners.map((p) => (
                        <div key={p.id}>
                          <p className="text-sm text-stone-500">{parentLabel(p.gender, link.kind, bioIds.has(p.id))}</p>
                          <PersonLink person={p} index={index} />
                        </div>
                      ))}
                      <div className="flex flex-wrap items-center gap-x-2 text-sm text-stone-500">
                        {link.kind !== 'biological' && <span>Là {CHILD_KIND_LABELS[link.kind]}</span>}
                        {link.birthOrder && <span>Con thứ {link.birthOrder}</span>}
                        {u.partner2Id === null && <span>Chưa rõ {partners[0]?.gender === 'female' ? 'cha' : 'mẹ'}</span>}
                        {isAdmin && (
                          <span className="ml-auto flex">
                            <SmallAction onClick={() => setDialog({ type: 'child', link })}>Sửa</SmallAction>
                            <SmallAction
                              danger
                              onClick={() =>
                                void confirmUnlink(
                                  link,
                                  `Gỡ liên kết ${person.fullName} là con của ${partners.map((p) => p.fullName).join(' và ')}?`,
                                )
                              }
                            >
                              Gỡ liên kết
                            </SmallAction>
                          </span>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Section>

          {(siblings.full.length > 0 || siblings.half.length > 0) && (
            <Section title="Anh chị em" className="order-3">
              <ul className="space-y-2.5">
                {siblings.full.map((p) => (
                  <li key={p.id}>
                    <PersonLink person={p} index={index} />
                  </li>
                ))}
                {siblings.half.map(({ person: p, via }) => (
                  <li key={p.id}>
                    <PersonLink person={p} index={index} />
                    <p className="pl-4 text-sm text-stone-500">
                      cùng {via.gender === 'female' ? 'mẹ' : via.gender === 'male' ? 'cha' : 'cha/mẹ'} khác{' '}
                      {via.gender === 'female' ? 'cha' : via.gender === 'male' ? 'mẹ' : 'cha/mẹ'}
                    </p>
                  </li>
                ))}
              </ul>
            </Section>
          )}
        </div>
      </div>

      {isAdmin && (
        <div className="flex flex-wrap gap-2 pt-2">
          {!isRoot && (
            <Button variant="secondary" size="sm" onClick={() => void confirmSetRoot()} disabled={updateSettings.isPending}>
              Đặt làm thủy tổ
            </Button>
          )}
          <Button variant="danger" size="sm" onClick={() => void confirmDeletePerson()} disabled={deletePerson.isPending}>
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

/** Một cuộc hôn nhân (hoặc nhóm con chưa rõ cha/mẹ kia) cùng các con. */
function UnionItem({
  union: u,
  person,
  index,
  coupleCount,
  onEdit,
  onDelete,
  onEditChild,
  onUnlinkChild,
}: {
  union: Union;
  person: Person;
  index: TreeIndex;
  coupleCount: number;
  onEdit: () => void;
  onDelete: (spouse: Person | undefined, childCount: number) => void;
  onEditChild: (link: UnionChild) => void;
  onUnlinkChild: (link: UnionChild, child: Person) => void;
}) {
  const isAdmin = useCanEdit();
  const base = `/nguoi/${person.id}`;
  const spouseId = spouseOf(u, person.id);
  const spouse = spouseId ? index.person(spouseId) : undefined;
  const children = index.childrenOf(u.id);
  const status = STATUS_TEXT[u.status];
  /** "mẹ" nếu người đang xem là cha, và ngược lại. */
  const otherParent = person.gender === 'male' ? 'mẹ' : person.gender === 'female' ? 'cha' : 'cha/mẹ';
  const facts = [status, u.startDate && `cưới ${formatFlexDateWithEquivalent(u.startDate, index.calendar)}`].filter(Boolean);

  return (
    <li className="space-y-3 py-5 first:pt-0">
      <div>
        {spouse ? (
          <>
            <p className="text-sm text-stone-500">{spouseLabel(spouse.gender, rankOf(u, person.id), coupleCount)}</p>
            <PersonLink person={spouse} index={index} />
          </>
        ) : (
          <p className="text-stone-600">
            Con với người chưa rõ ({otherParent} chưa rõ)
          </p>
        )}
        {facts.length > 0 && <p className="text-sm text-stone-500">{capitalize(facts.join(' · '))}</p>}
      </div>
      {u.notes && <p className="text-sm whitespace-pre-line text-stone-600">{u.notes}</p>}
      {children.length > 0 ? (
        <ol className="space-y-1">
          {children.map((link) => {
            const child = index.person(link.childId);
            if (!child) return null;
            return (
              <li key={link.childId} className="flex items-baseline gap-3">
                <span className="w-4 shrink-0 text-right text-sm text-stone-500 tabular-nums">{link.birthOrder ?? '–'}</span>
                <span className="min-w-0 flex-1 py-1">
                  <PersonLink person={child} index={index} />
                  {link.kind !== 'biological' && (
                    <span className="ml-2 text-sm text-stone-500">{CHILD_KIND_LABELS[link.kind]}</span>
                  )}
                </span>
                {isAdmin && (
                  <span className="flex shrink-0">
                    <SmallAction onClick={() => onEditChild(link)}>Sửa</SmallAction>
                    <SmallAction danger onClick={() => onUnlinkChild(link, child)}>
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
        <div className="flex flex-wrap gap-2">
          <SmallLink to={`${base}/them/con?voi=${spouseId ?? 'khong-ro'}`}>Thêm con</SmallLink>
          {!spouse && (
            <SmallLink to={`${base}/them/vo-chong?cap=${u.id}`}>Thêm {otherParent} của các con</SmallLink>
          )}
          <Button variant="quiet" size="sm" onClick={onEdit}>
            Sửa {spouse ? 'hôn nhân' : 'nhóm này'}
          </Button>
          <Button variant="danger" size="sm" onClick={() => onDelete(spouse, children.length)}>
            Xóa
          </Button>
        </div>
      )}
    </li>
  );
}
