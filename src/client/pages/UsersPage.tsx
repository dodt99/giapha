import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { inviteCreateSchema, type Invite, type Role } from '../../shared/api';
import { apiFetch, errorMessage } from '../api';
import { useCurrentUser } from '../auth';
import { Button, Card, ErrorBox, Loading } from '../components/ui';
import { invitesQueryKey, useInvites } from '../queries';

const ROLE_LABELS: Record<Role, string> = { viewer: 'Chỉ xem', admin: 'Quản trị (sửa được)' };

const formatDate = (ms: number) => new Date(ms).toLocaleDateString('vi-VN');

/** Admin quản lý danh sách email được xem gia phả. */
export function UsersPage() {
  const user = useCurrentUser();
  if (user.role !== 'admin') return <ErrorBox>Chỉ admin mới xem được trang này.</ErrorBox>;
  return <UsersAdmin me={user.email} />;
}

function UsersAdmin({ me }: { me: string }) {
  const invites = useInvites();

  return (
    <section className="space-y-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-bold text-brand-900">Người dùng được mời</h1>
        <p className="text-stone-700">
          Chỉ những email trong danh sách này mới đăng nhập xem được gia phả. Người được mời đăng nhập bằng tài khoản
          Google có đúng email đó.
        </p>
      </div>

      <InviteForm />

      {invites.isPending && <Loading />}
      {invites.isError && <ErrorBox>{errorMessage(invites.error)}</ErrorBox>}
      {invites.data && (
        <Card padded={false} className="overflow-hidden">
          <ul className="divide-y divide-stone-200">
            {invites.data.ownerEmail && (
              <li className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3">
                <span className="min-w-0 basis-full break-all font-medium sm:basis-auto sm:flex-1">{invites.data.ownerEmail}</span>
                <span className="text-sm text-stone-600">Admin gốc (khai báo khi cài đặt, không đổi ở đây)</span>
              </li>
            )}
            {invites.data.invites.map((invite) => (
              <InviteRow key={invite.email} invite={invite} isMe={invite.email === me} />
            ))}
          </ul>
          {invites.data.invites.length === 0 && (
            <p className="border-t border-stone-200 px-5 py-4 text-stone-600">Chưa mời ai.</p>
          )}
        </Card>
      )}
    </section>
  );
}

function InviteForm() {
  const queryClient = useQueryClient();
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Role>('viewer');
  const [error, setError] = useState<string | null>(null);

  const create = useMutation({
    mutationFn: (body: { email: string; role: Role }) => apiFetch<Invite>('/invites', { method: 'POST', body }),
    onSuccess: () => {
      setEmail('');
      setRole('viewer');
      return queryClient.invalidateQueries({ queryKey: invitesQueryKey });
    },
    onError: (err) => setError(errorMessage(err)),
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const parsed = inviteCreateSchema.safeParse({ email, role });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Email không hợp lệ');
      return;
    }
    create.mutate(parsed.data);
  }

  return (
    <Card>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <h2 className="text-lg font-semibold">Mời thêm người</h2>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <label className="flex flex-1 flex-col gap-1">
            <span className="text-sm text-stone-700">Email Google</span>
            <input
              type="email"
              inputMode="email"
              autoComplete="off"
              placeholder="vidu@gmail.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="rounded-lg border border-stone-300 px-3 py-2.5 focus:border-brand-700 focus:outline-none"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-sm text-stone-700">Quyền</span>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as Role)}
              className="rounded-lg border border-stone-300 bg-white px-3 py-2.5 focus:border-brand-700 focus:outline-none"
            >
              <option value="viewer">{ROLE_LABELS.viewer}</option>
              <option value="admin">{ROLE_LABELS.admin}</option>
            </select>
          </label>
          <Button type="submit" disabled={create.isPending}>
            Mời
          </Button>
        </div>
        {error && <ErrorBox>{error}</ErrorBox>}
      </form>
    </Card>
  );
}

function InviteRow({ invite, isMe }: { invite: Invite; isMe: boolean }) {
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const path = `/invites/${encodeURIComponent(invite.email)}`;
  const refresh = () => queryClient.invalidateQueries({ queryKey: invitesQueryKey });

  const update = useMutation({
    mutationFn: (role: Role) => apiFetch<Invite>(path, { method: 'PATCH', body: { role } }),
    onSuccess: refresh,
    onError: (err) => setError(errorMessage(err)),
  });
  const remove = useMutation({
    mutationFn: () => apiFetch(path, { method: 'DELETE' }),
    onSuccess: refresh,
    onError: (err) => setError(errorMessage(err)),
  });
  const busy = update.isPending || remove.isPending;

  function confirmRemove() {
    if (window.confirm(`Bỏ quyền xem gia phả của ${invite.email}?`)) {
      setError(null);
      remove.mutate();
    }
  }

  return (
    <li className="space-y-2 px-5 py-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="min-w-0 basis-full sm:basis-auto sm:flex-1">
          <p className="break-all font-medium">
            {invite.email}
            {isMe && <span className="ml-2 text-sm font-normal text-stone-500">(bạn)</span>}
          </p>
          <p className="text-sm text-stone-500">Mời ngày {formatDate(invite.invitedAt)}</p>
        </div>
        <select
          aria-label={`Quyền của ${invite.email}`}
          value={invite.role}
          disabled={isMe || busy}
          onChange={(e) => {
            setError(null);
            update.mutate(e.target.value as Role);
          }}
          className="flex-1 rounded-lg border border-stone-300 bg-white px-3 py-2 disabled:opacity-60 sm:flex-none"
        >
          <option value="viewer">{ROLE_LABELS.viewer}</option>
          <option value="admin">{ROLE_LABELS.admin}</option>
        </select>
        <Button variant="danger" className="py-2" onClick={confirmRemove} disabled={isMe || busy}>
          Bỏ mời
        </Button>
      </div>
      {error && <ErrorBox>{error}</ErrorBox>}
    </li>
  );
}
