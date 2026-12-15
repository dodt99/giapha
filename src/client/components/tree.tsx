import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { lifeSpan, type TreeIndex } from '../../shared/tree-index';
import type { Person } from '../../shared/types';
import { errorMessage } from '../api';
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
  male: 'bg-sky-600',
  female: 'bg-rose-500',
  unknown: 'bg-stone-400',
};

export function GenderDot({ gender }: { gender: Person['gender'] }) {
  return <span aria-hidden="true" className={`inline-block size-2.5 shrink-0 rounded-full ${GENDER_DOT[gender]}`} />;
}

/** Tên một người, bấm để mở hồ sơ; kèm năm sinh – mất. */
export function PersonLink({ person, index, showSpan = true }: { person: Person; index: TreeIndex; showSpan?: boolean }) {
  const span = showSpan ? lifeSpan(person, index.calendar) : '';
  return (
    <span className="inline-flex flex-wrap items-baseline gap-x-2">
      <Link to={`/nguoi/${person.id}`} className="inline-flex items-center gap-1.5 font-medium text-brand-800 hover:underline">
        <GenderDot gender={person.gender} />
        {person.fullName}
      </Link>
      {person.commonName && <span className="text-stone-600">({person.commonName})</span>}
      {span && <span className="text-sm text-stone-500">{span}</span>}
    </span>
  );
}

export function Badge({ children, tone = 'stone' }: { children: ReactNode; tone?: 'stone' | 'brand' | 'amber' }) {
  const tones = {
    stone: 'bg-stone-100 text-stone-700',
    brand: 'bg-brand-100 text-brand-800',
    amber: 'bg-amber-100 text-amber-800',
  };
  return <span className={`inline-block rounded-full px-2.5 py-0.5 text-sm ${tones[tone]}`}>{children}</span>;
}
