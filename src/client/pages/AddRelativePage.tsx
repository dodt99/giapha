import { useState, type FormEvent } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import type { PersonCreate, RelativeCreate } from '../../shared/api';
import { familyNameOf, spouseLabel, spouseOf, rankOf, type TreeIndex } from '../../shared/tree-index';
import type { ChildKind, Gender, Person, UnionStatus } from '../../shared/types';
import { errorMessage } from '../api';
import { AdminOnly } from '../components/AdminOnly';
import { Field, Segmented, Select, TextInput } from '../components/form';
import { PersonFields } from '../components/PersonFields';
import { PersonPicker } from '../components/PersonPicker';
import { TreeGate } from '../components/tree';
import { Button, Card, ErrorBox, PageHeader } from '../components/ui';
import { useAddRelative } from '../mutations';
import { buildPerson, personDraft, type PersonErrors } from '../person-draft';
import { KIND_OPTIONS, parseOrder, STATUS_OPTIONS } from '../relation-options';
import { RETURN_PARAM, returnPathWithFocus } from '../return-to';
import { NotFoundPage } from './NotFoundPage';

type Relation = 'spouse' | 'child' | 'parent';
const RELATION_SLUGS: Record<string, Relation> = { 'vo-chong': 'spouse', con: 'child', 'cha-me': 'parent' };

/** /nguoi/:id/them/(vo-chong|con|cha-me): thêm vợ/chồng, con, cha mẹ cho một người. */
export function AddRelativePage() {
  const { id, relation: slug } = useParams();
  const relation = slug ? RELATION_SLUGS[slug] : undefined;
  return (
    <AdminOnly>
      <TreeGate>
        {(index) => {
          const anchor = id ? index.person(id) : undefined;
          if (!anchor || !relation) return <NotFoundPage />;
          return <AddRelativeForm key={`${anchor.id}/${relation}`} anchor={anchor} relation={relation} index={index} />;
        }}
      </TreeGate>
    </AdminOnly>
  );
}

const opposite = (g: Gender): Gender => (g === 'male' ? 'female' : g === 'female' ? 'male' : 'unknown');
const otherParentWord = (g: Gender) => (g === 'male' ? 'mẹ' : g === 'female' ? 'cha' : 'cha/mẹ');

function AddRelativeForm({ anchor, relation, index }: { anchor: Person; relation: Relation; index: TreeIndex }) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const add = useAddRelative();
  const unions = index.unionsOf(anchor.id);

  // Cặp "chỉ có người này" cần điền vợ/chồng (?cap=)
  const openUnion = unions.find((u) => u.id === params.get('cap') && u.partner2Id === null && u.partner1Id === anchor.id);

  // Lựa chọn quan hệ
  const [mode, setMode] = useState<'new' | 'existing'>('new');
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [rank, setRank] = useState('');
  const [status, setStatus] = useState<UnionStatus>('married');
  const spouseIds = unions.map((u) => spouseOf(u, anchor.id)).filter((id): id is string => id !== null);
  const voi = params.get('voi');
  const defaultOther = voi && (voi === 'khong-ro' || spouseIds.includes(voi)) ? voi : (spouseIds[0] ?? 'khong-ro');
  const [otherParent, setOtherParent] = useState<string>(defaultOther);
  const [childKind, setChildKind] = useState<ChildKind>('biological');
  const [order, setOrder] = useState('');
  const [parentRole, setParentRole] = useState<'cha' | 'me'>(params.get('la') === 'me' ? 'me' : 'cha');
  const [parentKind, setParentKind] = useState<'biological' | 'adopted'>(params.get('loai') === 'nuoi' ? 'adopted' : 'biological');

  // Gợi ý cho người mới: giới tính, họ (con theo họ cha)
  const [draft, setDraft] = useState(() => {
    if (relation === 'spouse') return personDraft({ gender: opposite(anchor.gender) });
    if (relation === 'parent') {
      const isFather = parentRole === 'cha';
      return personDraft({
        gender: isFather ? 'male' : 'female',
        fullName: isFather && parentKind === 'biological' ? `${familyNameOf(anchor.fullName)} ` : '',
      });
    }
    const other = otherParent !== 'khong-ro' ? index.person(otherParent) : undefined;
    const father = anchor.gender === 'male' ? anchor : other?.gender === 'male' ? other : undefined;
    return personDraft({ fullName: father ? `${familyNameOf(father.fullName)} ` : '' });
  });
  const [errors, setErrors] = useState<PersonErrors>({});

  const title =
    relation === 'spouse'
      ? openUnion
        ? `Thêm ${otherParentWord(anchor.gender)} của các con cho ${anchor.fullName}`
        : `Thêm vợ/chồng cho ${anchor.fullName}`
      : relation === 'child'
        ? `Thêm con cho ${anchor.fullName}`
        : `Thêm ${parentKind === 'adopted' ? 'cha/mẹ nuôi' : 'cha/mẹ'} cho ${anchor.fullName}`;

  // Những người không nên chọn (đã có quan hệ này)
  const exclude = new Set<string>([anchor.id]);
  if (relation === 'spouse') for (const u of unions) exclude.add(spouseOf(u, anchor.id) ?? '');
  if (relation === 'parent') {
    for (const l of index.parentLinksOf(anchor.id)) {
      const u = index.union(l.unionId);
      if (u) [u.partner1Id, u.partner2Id].forEach((p) => p && exclude.add(p));
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    setErrors({});
    let target: { person: PersonCreate } | { personId: string };
    if (mode === 'new') {
      const built = buildPerson(draft);
      if (!built.ok) return setErrors(built.errors);
      target = { person: built.value };
    } else {
      if (!pickedId) return setErrors({ form: 'Hãy tìm và chọn một người' });
      target = { personId: pickedId };
    }

    let body: RelativeCreate;
    if (relation === 'spouse') {
      const r = parseOrder(rank);
      if (r === undefined) return setErrors({ form: 'Thứ tự là số từ 1 đến 99' });
      body = { relation, of: anchor.id, ...target, rank: r, status, ...(openUnion ? { unionId: openUnion.id } : {}) };
    } else if (relation === 'child') {
      const birthOrder = parseOrder(order);
      if (birthOrder === undefined) return setErrors({ form: 'Thứ tự là số từ 1 đến 99' });
      body = {
        relation,
        of: anchor.id,
        ...target,
        otherParentId: otherParent === 'khong-ro' ? null : otherParent,
        kind: childKind,
        birthOrder,
      };
    } else {
      body = { relation, of: anchor.id, ...target, kind: parentKind };
    }

    add.mutate(body, {
      onSuccess: ({ data }) =>
        navigate(returnPathWithFocus(params.get(RETURN_PARAM), data.person.id) ?? `/nguoi/${anchor.id}`, {
          replace: true,
          viewTransition: true,
          state: { flash: `Đã thêm ${data.person.fullName}` },
        }),
      onError: (err) => setErrors({ form: errorMessage(err) }),
    });
  }

  return (
    <form onSubmit={submit} className="mx-auto max-w-2xl space-y-5" noValidate>
      <PageHeader title={title} />

      <Card className="space-y-5">
        {relation === 'spouse' && (
          <div className="flex flex-wrap gap-x-8 gap-y-5">
            {!openUnion && (
              <Field label={`Là cuộc hôn nhân thứ mấy của ${anchor.fullName}`} hint="Bỏ trống: xếp sau cùng">
                <TextInput
                  inputMode="numeric"
                  value={rank}
                  onChange={(e) => setRank(e.target.value)}
                  placeholder={String(spouseIds.length + 1)}
                  className="w-24"
                />
              </Field>
            )}
            <Field label="Tình trạng" group>
              <Segmented label="Tình trạng hôn nhân" value={status} options={STATUS_OPTIONS} onChange={setStatus} />
            </Field>
          </div>
        )}

        {relation === 'child' && (
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label={`Con của ${anchor.fullName} với`}>
              <Select value={otherParent} onChange={(e) => setOtherParent(e.target.value)}>
                {unions.map((u) => {
                  const s = spouseOf(u, anchor.id);
                  const spouse = s ? index.person(s) : undefined;
                  if (!spouse) return null;
                  return (
                    <option key={u.id} value={spouse.id}>
                      {spouseLabel(spouse.gender, rankOf(u, anchor.id), spouseIds.length)}: {spouse.fullName}
                    </option>
                  );
                })}
                <option value="khong-ro">Chưa rõ {otherParentWord(anchor.gender)}</option>
              </Select>
            </Field>
            <Field label="Con thứ mấy" hint="Bỏ trống: xếp sau cùng">
              <TextInput inputMode="numeric" value={order} onChange={(e) => setOrder(e.target.value)} className="w-24" />
            </Field>
            <Field label="Là" className="sm:col-span-2" group>
              <Segmented label="Loại con" value={childKind} options={KIND_OPTIONS} onChange={setChildKind} />
            </Field>
          </div>
        )}

        {relation === 'parent' && (
          <Field label="Là" group>
            <Segmented
              label="Loại cha mẹ"
              value={parentKind}
              onChange={setParentKind}
              options={[
                { value: 'biological', label: 'Cha/mẹ ruột' },
                { value: 'adopted', label: 'Cha/mẹ nuôi' },
              ]}
            />
          </Field>
        )}

        <Segmented
          label="Người mới hay người đã có"
          value={mode}
          onChange={setMode}
          options={[
            { value: 'new', label: 'Nhập người mới' },
            { value: 'existing', label: 'Chọn người đã có' },
          ]}
        />
      </Card>

      {mode === 'new' ? (
        <Card className="space-y-5">
          {relation === 'parent' && (
            <Field label="Thêm" group>
              <Segmented
                label="Cha hay mẹ"
                value={parentRole}
                onChange={(role) => {
                  setParentRole(role);
                  setDraft((d) => ({ ...d, gender: role === 'cha' ? 'male' : 'female' }));
                }}
                options={[
                  { value: 'cha', label: 'Cha' },
                  { value: 'me', label: 'Mẹ' },
                ]}
              />
            </Field>
          )}
          <PersonFields draft={draft} onChange={setDraft} errors={errors} calendar={index.calendar} autoFocus />
        </Card>
      ) : (
        <Card>
          <PersonPicker index={index} value={pickedId} onChange={setPickedId} exclude={exclude} />
        </Card>
      )}

      {errors.form && <ErrorBox>{errors.form}</ErrorBox>}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={add.isPending} className="min-w-32">
          Lưu
        </Button>
        <Button variant="quiet" onClick={() => navigate(-1)}>
          Hủy
        </Button>
      </div>
    </form>
  );
}
