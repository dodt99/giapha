import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { lifeSpan, type TreeIndex } from '../../shared/tree-index';
import type { Person } from '../../shared/types';
import { errorMessage } from '../api';
import { initialOf } from '../format';
import { useOffline } from '../offline/network';
import { useTreeIndex } from '../queries';
import { ErrorBox, Loading } from './ui';

/** Chờ tải gia phả rồi mới hiện nội dung. */
export function TreeGate({ children }: { children: (index: TreeIndex) => ReactNode }) {
  const { index, isPending, error } = useTreeIndex();
  const offline = useOffline();
  if (isPending && offline) {
    return <ErrorBox>Máy này chưa có bản lưu gia phả. Cần có mạng để tải lần đầu, sau đó xem được cả khi không có mạng.</ErrorBox>;
  }
  if (isPending) return <Loading />;
  if (!index) return <ErrorBox>{errorMessage(error)}</ErrorBox>;
  return <>{children(index)}</>;
}

const GENDER_DOT: Record<Person['gender'], string> = {
  male: 'bg-nam',
  female: 'bg-nu',
  unknown: 'bg-stone-400',
};

export function GenderDot({ gender }: { gender: Person['gender'] }) {
  return <span aria-hidden="true" className={`inline-block size-2 shrink-0 rounded-full ${GENDER_DOT[gender]}`} />;
}

const AVATAR_TONE: Record<Person['gender'], string> = {
  male: 'bg-nam-soft text-nam',
  female: 'bg-nu-soft text-[#a53a60]',
  unknown: 'bg-stone-100 text-stone-600',
};

/** Vòng tròn có chữ cái đầu của tên, màu theo giới tính. */
export function Avatar({ person, large = false }: { person: Person; large?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold select-none ${
        large ? 'size-16 text-2xl' : 'size-10'
      } ${AVATAR_TONE[person.gender]}`}
    >
      {initialOf(person.fullName)}
    </span>
  );
}

const nameLink =
  'inline-flex items-center gap-2 rounded font-medium decoration-stone-300 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-900';

/** Tên một người (chấm màu theo giới tính), bấm để mở hồ sơ. */
export function PersonNameLink({ person }: { person: Person }) {
  return (
    <Link to={`/nguoi/${person.id}`} viewTransition className={nameLink}>
      <GenderDot gender={person.gender} />
      {person.fullName}
    </Link>
  );
}

/** Tên một người, bấm để mở hồ sơ; kèm năm sinh – mất. */
export function PersonLink({ person, index, showSpan = true }: { person: Person; index: TreeIndex; showSpan?: boolean }) {
  const span = showSpan ? lifeSpan(person, index.calendar) : '';
  return (
    <span className="inline-flex flex-wrap items-baseline gap-x-2">
      <PersonNameLink person={person} />
      {person.commonName && <span className="text-stone-600">({person.commonName})</span>}
      {span && <span className="text-sm text-stone-500">{span}</span>}
    </span>
  );
}

export function Badge({ children, tone = 'stone' }: { children: ReactNode; tone?: 'stone' | 'brand' | 'amber' }) {
  const tones = {
    stone: 'bg-stone-100 text-stone-600',
    brand: 'bg-brand-100 text-brand-800',
    amber: 'bg-amber-100 text-amber-900',
  };
  return (
    <span className={`inline-block rounded-full px-2.5 py-0.5 text-sm font-medium whitespace-nowrap ${tones[tone]}`}>
      {children}
    </span>
  );
}
