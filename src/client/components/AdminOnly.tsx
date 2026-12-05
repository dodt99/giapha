import type { ReactNode } from 'react';
import { useCurrentUser } from '../auth';
import { ErrorBox } from './ui';

export function AdminOnly({ children }: { children: ReactNode }) {
  const user = useCurrentUser();
  if (user.role !== 'admin') return <ErrorBox>Chỉ admin mới làm được việc này.</ErrorBox>;
  return <>{children}</>;
}
