import { useState, type FormEvent } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import type { TreeIndex } from '../../shared/tree-index';
import type { Person } from '../../shared/types';
import { errorMessage } from '../api';
import { AdminOnly } from '../components/AdminOnly';
import { Checkbox } from '../components/form';
import { PersonFields } from '../components/PersonFields';
import { TreeGate } from '../components/tree';
import { Button, Card, ErrorBox, PageHeader } from '../components/ui';
import { useCreatePerson, useUpdatePerson, useUpdateSettings } from '../mutations';
import { buildPerson, personDraft, type PersonErrors } from '../person-draft';
import { RETURN_PARAM, returnPathWithFocus } from '../return-to';
import { NotFoundPage } from './NotFoundPage';

/** Thêm một người mới, chưa nối với ai (thường dùng cho thủy tổ). */
export function NewPersonPage() {
  return (
    <AdminOnly>
      <TreeGate>{(index) => <NewPersonForm index={index} />}</TreeGate>
    </AdminOnly>
  );
}

function FormActions({ pending, label = 'Lưu' }: { pending: boolean; label?: string }) {
  const navigate = useNavigate();
  return (
    <div className="flex flex-wrap gap-3">
      <Button type="submit" disabled={pending} className="min-w-32">
        {label}
      </Button>
      <Button variant="quiet" onClick={() => navigate(-1)}>
        Hủy
      </Button>
    </div>
  );
}

function NewPersonForm({ index }: { index: TreeIndex }) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [draft, setDraft] = useState(personDraft());
  const [errors, setErrors] = useState<PersonErrors>({});
  const [makeRoot, setMakeRoot] = useState(!index.root && (params.has('thuy-to') || index.tree.persons.length === 0));
  const create = useCreatePerson();
  const updateSettings = useUpdateSettings();

  function submit(e: FormEvent) {
    e.preventDefault();
    const built = buildPerson(draft);
    if (!built.ok) return setErrors(built.errors);
    setErrors({});
    create.mutate(built.value, {
      onSuccess: async ({ data }) => {
        let flash = `Đã thêm ${data.fullName}`;
        if (makeRoot) {
          try {
            await updateSettings.mutateAsync({ rootPersonId: data.id });
          } catch {
            flash += '. Chưa đặt được làm thủy tổ, hãy bấm "Đặt làm thủy tổ" bên dưới.';
          }
        }
        navigate(`/nguoi/${data.id}`, { replace: true, state: { flash }, viewTransition: true });
      },
      onError: (err) => setErrors({ form: errorMessage(err) }),
    });
  }

  return (
    <form onSubmit={submit} className="mx-auto max-w-2xl space-y-5" noValidate>
      <PageHeader
        title="Thêm người"
        sub="Để thêm vợ/chồng, con hay cha mẹ của một người đã có, hãy mở hồ sơ người đó rồi bấm nút thêm tương ứng."
      />
      <Card>
        <PersonFields draft={draft} onChange={setDraft} errors={errors} calendar={index.calendar} autoFocus />
      </Card>
      {!index.root && (
        <Checkbox
          label="Đặt người này làm thủy tổ (đời 1)"
          checked={makeRoot}
          onChange={(e) => setMakeRoot(e.target.checked)}
        />
      )}
      {errors.form && <ErrorBox>{errors.form}</ErrorBox>}
      <FormActions pending={create.isPending || updateSettings.isPending} />
    </form>
  );
}

export function EditPersonPage() {
  const { id } = useParams();
  return (
    <AdminOnly>
      <TreeGate>
        {(index) => {
          const person = id ? index.person(id) : undefined;
          return person ? <EditPersonForm key={person.id} person={person} index={index} /> : <NotFoundPage what="người này" />;
        }}
      </TreeGate>
    </AdminOnly>
  );
}

function EditPersonForm({ person, index }: { person: Person; index: TreeIndex }) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [draft, setDraft] = useState(() => personDraft(person));
  const [errors, setErrors] = useState<PersonErrors>({});
  const update = useUpdatePerson();

  function submit(e: FormEvent) {
    e.preventDefault();
    const built = buildPerson(draft);
    if (!built.ok) return setErrors(built.errors);
    setErrors({});
    update.mutate(
      { id: person.id, patch: built.value },
      {
        onSuccess: () =>
          navigate(returnPathWithFocus(params.get(RETURN_PARAM), person.id) ?? `/nguoi/${person.id}`, {
            replace: true,
            viewTransition: true,
            state: { flash: `Đã lưu thay đổi của ${person.fullName}` },
          }),
        onError: (err) => setErrors({ form: errorMessage(err) }),
      },
    );
  }

  return (
    <form onSubmit={submit} className="mx-auto max-w-2xl space-y-5" noValidate>
      <PageHeader title={`Sửa thông tin: ${person.fullName}`} />
      <Card>
        <PersonFields draft={draft} onChange={setDraft} errors={errors} calendar={index.calendar} />
      </Card>
      {errors.form && <ErrorBox>{errors.form}</ErrorBox>}
      <FormActions pending={update.isPending} />
    </form>
  );
}
