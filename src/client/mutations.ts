import type {
  ChildLinkUpdate,
  PersonCreate,
  PersonUpdate,
  RelativeCreate,
  RelativeResult,
  Settings,
  SettingsUpdate,
  UnionUpdate,
} from '../shared/api';
import type { Person, Union, UnionChild } from '../shared/types';
import { useTreeMutation } from './queries';

export const useCreatePerson = () =>
  useTreeMutation<PersonCreate, Person>((body) => ({ path: '/persons', method: 'POST', body }));

export const useUpdatePerson = () =>
  useTreeMutation<{ id: string; patch: PersonUpdate }, Person>(({ id, patch }) => ({
    path: `/persons/${id}`,
    method: 'PATCH',
    body: patch,
  }));

/** @param onDeleted gọi trước khi dữ liệu cập nhật (để rời trang hồ sơ trước khi người đó biến mất). */
export const useDeletePerson = (onDeleted?: (id: string) => void) =>
  useTreeMutation<string, { id: string }>((id) => ({ path: `/persons/${id}`, method: 'DELETE' }), {
    beforeApply: (_, id) => onDeleted?.(id),
  });

export const useAddRelative = () =>
  useTreeMutation<RelativeCreate, RelativeResult>((body) => ({ path: '/relatives', method: 'POST', body }));

export const useUpdateUnion = () =>
  useTreeMutation<{ id: string; patch: UnionUpdate }, Union>(({ id, patch }) => ({
    path: `/unions/${id}`,
    method: 'PATCH',
    body: patch,
  }));

export const useDeleteUnion = () =>
  useTreeMutation<string, { id: string }>((id) => ({ path: `/unions/${id}`, method: 'DELETE' }));

export const useUpdateChildLink = () =>
  useTreeMutation<{ unionId: string; childId: string; patch: ChildLinkUpdate }, UnionChild>(
    ({ unionId, childId, patch }) => ({ path: `/unions/${unionId}/children/${childId}`, method: 'PATCH', body: patch }),
  );

export const useRemoveChildLink = () =>
  useTreeMutation<{ unionId: string; childId: string }, { unionId: string; childId: string }>(
    ({ unionId, childId }) => ({ path: `/unions/${unionId}/children/${childId}`, method: 'DELETE' }),
  );

export const useUpdateSettings = () =>
  useTreeMutation<SettingsUpdate, Settings>((body) => ({ path: '/settings', method: 'PATCH', body }));
