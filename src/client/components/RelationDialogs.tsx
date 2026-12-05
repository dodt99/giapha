import { useState, type FormEvent } from 'react';
import type { TreeIndex } from '../../shared/tree-index';
import { rankOf, spouseOf } from '../../shared/tree-index';
import type { Union, UnionChild } from '../../shared/types';
import { errorMessage } from '../api';
import { draftFromFlex, parseDraft } from '../flexdate-draft';
import { useUpdateChildLink, useUpdateUnion } from '../mutations';
import { KIND_OPTIONS, parseOrder, STATUS_OPTIONS } from '../relation-options';
import { FlexDateInput } from './FlexDateInput';
import { Dialog, Field, Segmented, TextArea, TextInput } from './form';
import { Button, ErrorBox } from './ui';

function DialogButtons({ pending, onCancel }: { pending: boolean; onCancel: () => void }) {
  return (
    <div className="flex justify-end gap-2 pt-2">
      <Button variant="secondary" onClick={onCancel}>
        Hủy
      </Button>
      <Button type="submit" disabled={pending}>
        Lưu
      </Button>
    </div>
  );
}

/** Sửa một cặp hôn nhân, nhìn từ phía người `personId`. */
export function UnionDialog({
  union,
  personId,
  index,
  onClose,
}: {
  union: Union;
  personId: string;
  index: TreeIndex;
  onClose: () => void;
}) {
  const update = useUpdateUnion();
  const spouse = spouseOf(union, personId);
  const person = index.person(personId)!;
  const spousePerson = spouse ? index.person(spouse) : undefined;
  const [myRank, setMyRank] = useState(rankOf(union, personId)?.toString() ?? '');
  const [spouseRank, setSpouseRank] = useState(spouse ? (rankOf(union, spouse)?.toString() ?? '') : '');
  const [status, setStatus] = useState(union.status);
  const [startDate, setStartDate] = useState(draftFromFlex(union.startDate, 'solar'));
  const [notes, setNotes] = useState(union.notes ?? '');
  const [error, setError] = useState<string | null>(null);

  function submit(e: FormEvent) {
    e.preventDefault();
    const mine = parseOrder(myRank);
    const theirs = parseOrder(spouseRank);
    const date = parseDraft(startDate);
    if (mine === undefined || theirs === undefined) return setError('Thứ tự là số từ 1 đến 99');
    if (!date.ok) return setError(date.error);
    const isPartner1 = union.partner1Id === personId;
    update.mutate(
      {
        id: union.id,
        patch: {
          [isPartner1 ? 'partner1Rank' : 'partner2Rank']: mine,
          ...(spouse ? { [isPartner1 ? 'partner2Rank' : 'partner1Rank']: theirs } : {}),
          status,
          startDate: date.value,
          notes,
        },
      },
      { onSuccess: onClose, onError: (err) => setError(errorMessage(err)) },
    );
  }

  return (
    <Dialog open onClose={onClose} title="Sửa quan hệ vợ chồng">
      <form onSubmit={submit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={`Cuộc hôn nhân thứ mấy của ${person.fullName}`} hint="1 là vợ/chồng cả">
            <TextInput inputMode="numeric" value={myRank} onChange={(e) => setMyRank(e.target.value)} />
          </Field>
          {spousePerson && (
            <Field label={`Cuộc hôn nhân thứ mấy của ${spousePerson.fullName}`}>
              <TextInput inputMode="numeric" value={spouseRank} onChange={(e) => setSpouseRank(e.target.value)} />
            </Field>
          )}
        </div>
        <Field label="Tình trạng" group>
          <Segmented label="Tình trạng hôn nhân" value={status} options={STATUS_OPTIONS} onChange={setStatus} />
        </Field>
        <FlexDateInput label="Ngày cưới" value={startDate} onChange={setStartDate} calendar={index.calendar} />
        <Field label="Ghi chú">
          <TextArea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>
        {error && <ErrorBox>{error}</ErrorBox>}
        <DialogButtons pending={update.isPending} onCancel={onClose} />
      </form>
    </Dialog>
  );
}

/** Sửa liên kết cha mẹ – con: con ruột/nuôi/riêng, con thứ mấy. */
export function ChildLinkDialog({
  link,
  index,
  onClose,
}: {
  link: UnionChild;
  index: TreeIndex;
  onClose: () => void;
}) {
  const update = useUpdateChildLink();
  const child = index.person(link.childId)!;
  const [kind, setKind] = useState(link.kind);
  const [order, setOrder] = useState(link.birthOrder?.toString() ?? '');
  const [error, setError] = useState<string | null>(null);

  function submit(e: FormEvent) {
    e.preventDefault();
    const birthOrder = parseOrder(order);
    if (birthOrder === undefined) return setError('Thứ tự là số từ 1 đến 99');
    update.mutate(
      { unionId: link.unionId, childId: link.childId, patch: { kind, birthOrder } },
      { onSuccess: onClose, onError: (err) => setError(errorMessage(err)) },
    );
  }

  return (
    <Dialog open onClose={onClose} title={`Quan hệ con: ${child.fullName}`}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Là" group>
          <Segmented label="Loại con" value={kind} options={KIND_OPTIONS} onChange={setKind} />
        </Field>
        <Field label="Con thứ mấy" hint="Bỏ trống nếu không rõ">
          <TextInput inputMode="numeric" value={order} onChange={(e) => setOrder(e.target.value)} className="w-24" />
        </Field>
        {error && <ErrorBox>{error}</ErrorBox>}
        <DialogButtons pending={update.isPending} onCancel={onClose} />
      </form>
    </Dialog>
  );
}
