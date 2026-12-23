import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent, type ReactNode } from 'react';
import { passwordSchema, userCreateSchema, type Role, type UserAccount } from '../../shared/api';
import { apiFetch, errorMessage } from '../api';
import { ROLE_LABELS, useCurrentUser } from '../auth';
import { useConfirm } from '../components/confirm-context';
import { Field, inputBaseClass, Select, TextInput } from '../components/form';
import { Button, Card, CardTitle, ErrorBox, Loading, Notice, PageHeader } from '../components/ui';
import { randomPassword } from '../password';
import { usersQueryKey, useUsers } from '../queries';

const formatDate = (ms: number) => new Date(ms).toLocaleDateString('vi-VN');

/** Admin quản lý tài khoản đăng nhập xem gia phả. */
export function UsersPage() {
  const user = useCurrentUser();
  if (user.role !== 'admin') return <ErrorBox>Chỉ admin mới xem được trang này.</ErrorBox>;
  return <UsersAdmin me={user.username} />;
}

/** Tên đăng nhập và mật khẩu vừa tạo, hiện cho admin chép gửi người dùng. */
function Credentials({ title, username, password }: { title: ReactNode; username: string; password: string }) {
  return (
    <Notice>
      <p className="font-medium">{title}</p>
      <p className="mt-1">
        Tên đăng nhập: <strong className="break-all font-mono">{username}</strong>
        <br />
        Mật khẩu: <strong className="break-all font-mono">{password}</strong>
      </p>
      <p className="mt-1 text-sm">Gửi riêng cho người đó (nhắn tin, gọi điện). Mật khẩu chỉ hiện lần này.</p>
    </Notice>
  );
}

function UsersAdmin({ me }: { me: string }) {
  const users = useUsers();

  return (
    <section className="mx-auto max-w-3xl space-y-5">
      <PageHeader
        title="Người dùng"
        sub="Chỉ những người có tài khoản ở đây mới đăng nhập xem được gia phả. Tạo tài khoản rồi gửi tên đăng nhập và mật khẩu cho người đó; ai quên mật khẩu thì đặt lại mật khẩu mới."
      />

      <CreateUserForm />

      {users.isPending && <Loading />}
      {users.isError && <ErrorBox>{errorMessage(users.error)}</ErrorBox>}
      {users.data && (
        <Card padded={false} className="overflow-hidden">
          <ul className="divide-y divide-stone-950/6">
            {users.data.ownerUsername && (
              <li className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-4 sm:px-6">
                <span className="min-w-0 basis-full break-all font-medium sm:basis-auto sm:flex-1">
                  {users.data.ownerUsername}
                  {users.data.ownerUsername === me && <span className="ml-2 text-sm font-normal text-stone-500">(bạn)</span>}
                </span>
                <span className="text-sm text-stone-600">Admin gốc (khai báo khi cài đặt, không đổi ở đây)</span>
              </li>
            )}
            {users.data.users.map((account) => (
              <UserRow key={account.username} account={account} isMe={account.username === me} />
            ))}
          </ul>
          {users.data.users.length === 0 && (
            <p className="border-t border-stone-950/6 px-5 py-4 text-stone-600 sm:px-6">Chưa tạo tài khoản cho ai.</p>
          )}
        </Card>
      )}
    </section>
  );
}

function PasswordInput({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <div className="flex gap-2">
      <TextInput
        autoComplete="off"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="min-w-0 flex-1 font-mono"
      />
      <Button variant="secondary" className="shrink-0" onClick={() => onChange(randomPassword())}>
        Tạo ngẫu nhiên
      </Button>
    </div>
  );
}

function CreateUserForm() {
  const queryClient = useQueryClient();
  const [username, setUsername] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState(randomPassword);
  const [role, setRole] = useState<Role>('viewer');
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<{ username: string; password: string } | null>(null);

  const create = useMutation({
    mutationFn: (body: { username: string; name: string; password: string; role: Role }) =>
      apiFetch<UserAccount>('/users', { method: 'POST', body }),
    onSuccess: (account, body) => {
      setCreated({ username: account.username, password: body.password });
      setUsername('');
      setName('');
      setPassword(randomPassword());
      setRole('viewer');
      return queryClient.invalidateQueries({ queryKey: usersQueryKey });
    },
    onError: (err) => setError(errorMessage(err)),
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setCreated(null);
    const parsed = userCreateSchema.safeParse({ username, name, password, role });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Thông tin chưa hợp lệ');
      return;
    }
    create.mutate(parsed.data);
  }

  return (
    <Card>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <CardTitle>Tạo tài khoản</CardTitle>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Tên đăng nhập" hint="Chữ không dấu, số, dấu chấm hoặc gạch dưới. Ví dụ: chu.ba">
            <TextInput
              autoComplete="off"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
          </Field>
          <Field label="Tên hiển thị" hint="Không bắt buộc. Ví dụ: Chú Ba">
            <TextInput autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label="Mật khẩu ban đầu" hint="Ít nhất 8 ký tự. Người đó tự đổi được sau khi đăng nhập.">
            <PasswordInput value={password} onChange={setPassword} />
          </Field>
          <Field label="Quyền">
            <Select value={role} onChange={(e) => setRole(e.target.value as Role)}>
              <option value="viewer">{ROLE_LABELS.viewer}</option>
              <option value="admin">{ROLE_LABELS.admin}</option>
            </Select>
          </Field>
        </div>
        {error && <ErrorBox>{error}</ErrorBox>}
        {created && <Credentials title="Đã tạo tài khoản." {...created} />}
        <Button type="submit" disabled={create.isPending}>
          Tạo tài khoản
        </Button>
      </form>
    </Card>
  );
}

type Panel = 'password' | 'name' | null;

function UserRow({ account, isMe }: { account: UserAccount; isMe: boolean }) {
  const queryClient = useQueryClient();
  const confirm = useConfirm();
  const [error, setError] = useState<string | null>(null);
  const [panel, setPanel] = useState<Panel>(null);
  const [newPassword, setNewPassword] = useState('');
  const [newName, setNewName] = useState('');
  const [reset, setReset] = useState<string | null>(null);
  const path = `/users/${encodeURIComponent(account.username)}`;
  const refresh = () => queryClient.invalidateQueries({ queryKey: usersQueryKey });

  const update = useMutation({
    mutationFn: (body: { role?: Role; name?: string }) => apiFetch<UserAccount>(path, { method: 'PATCH', body }),
    onSuccess: () => {
      setPanel(null);
      return refresh();
    },
    onError: (err) => setError(errorMessage(err)),
  });
  const resetPassword = useMutation({
    mutationFn: (password: string) => apiFetch(`${path}/password`, { method: 'POST', body: { password } }),
    onSuccess: (_, password) => {
      setReset(password);
      setPanel(null);
    },
    onError: (err) => setError(errorMessage(err)),
  });
  const remove = useMutation({
    mutationFn: () => apiFetch(path, { method: 'DELETE' }),
    onSuccess: refresh,
    onError: (err) => setError(errorMessage(err)),
  });
  const busy = update.isPending || resetPassword.isPending || remove.isPending;

  function open(next: Panel) {
    setError(null);
    setReset(null);
    setPanel(panel === next ? null : next);
    if (next === 'password') setNewPassword(randomPassword());
    if (next === 'name') setNewName(account.name);
  }

  async function confirmRemove() {
    const ok = await confirm({
      title: `Xóa tài khoản ${account.username}?`,
      body: 'Người đó sẽ không đăng nhập xem gia phả được nữa.',
      action: 'Xóa tài khoản',
      danger: true,
    });
    if (!ok) return;
    setError(null);
    remove.mutate();
  }

  function submitPassword(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const parsed = passwordSchema.safeParse(newPassword);
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? 'Mật khẩu không hợp lệ');
    resetPassword.mutate(parsed.data);
  }

  function submitName(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!newName.trim()) return setError('Cần nhập tên hiển thị');
    update.mutate({ name: newName.trim() });
  }

  return (
    <li className="space-y-3 px-5 py-4 sm:px-6">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="min-w-0 basis-full sm:basis-auto sm:flex-1">
          <p className="font-medium">
            {account.name}
            {isMe && <span className="ml-2 text-sm font-normal text-stone-500">(bạn)</span>}
          </p>
          <p className="text-sm text-stone-500">
            <span className="break-all">{account.username}</span> · tạo ngày {formatDate(account.createdAt)}
          </p>
        </div>
        <select
          aria-label={`Quyền của ${account.username}`}
          value={account.role}
          disabled={isMe || busy}
          onChange={(e) => {
            setError(null);
            update.mutate({ role: e.target.value as Role });
          }}
          className={`${inputBaseClass} select-arrow pr-9 flex-1 sm:flex-none`}
        >
          <option value="viewer">{ROLE_LABELS.viewer}</option>
          <option value="admin">{ROLE_LABELS.admin}</option>
        </select>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" size="sm" onClick={() => open('name')} disabled={busy}>
          Đổi tên
        </Button>
        {!isMe && (
          <>
            <Button variant="secondary" size="sm" onClick={() => open('password')} disabled={busy}>
              Đặt lại mật khẩu
            </Button>
            <Button variant="danger" size="sm" onClick={() => void confirmRemove()} disabled={busy}>
              Xóa
            </Button>
          </>
        )}
      </div>
      {panel === 'name' && (
        <form onSubmit={submitName} className="flex animate-fade flex-col gap-2 sm:flex-row sm:items-end" noValidate>
          <Field label="Tên hiển thị" className="flex-1">
            <TextInput autoComplete="off" value={newName} onChange={(e) => setNewName(e.target.value)} />
          </Field>
          <div className="flex gap-2">
            <Button type="submit" disabled={busy}>
              Lưu
            </Button>
            <Button variant="quiet" onClick={() => setPanel(null)}>
              Hủy
            </Button>
          </div>
        </form>
      )}
      {panel === 'password' && (
        <form onSubmit={submitPassword} className="animate-fade space-y-3" noValidate>
          <Field label="Mật khẩu mới" hint="Người đó sẽ bị đăng xuất khỏi mọi máy và đăng nhập lại bằng mật khẩu này.">
            <PasswordInput value={newPassword} onChange={setNewPassword} />
          </Field>
          <div className="flex gap-2">
            <Button type="submit" disabled={busy}>
              Đặt mật khẩu
            </Button>
            <Button variant="quiet" onClick={() => setPanel(null)}>
              Hủy
            </Button>
          </div>
        </form>
      )}
      {reset && <Credentials title="Đã đặt mật khẩu mới." username={account.username} password={reset} />}
      {error && <ErrorBox>{error}</ErrorBox>}
    </li>
  );
}
