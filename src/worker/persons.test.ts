import { describe, expect, it } from 'vitest';
import type { ApiError, MutationResult, TreeData } from '../shared/api';
import type { Person } from '../shared/types';
import { addChild, addPerson, call, expectJson, marry } from './test/helpers';

const tree = () => expectJson<TreeData>(call('GET', '/tree'), 200);

describe('thêm người', () => {
  it('thêm người với đủ thông tin', async () => {
    const body = {
      fullName: '  Nguyễn Văn An  ',
      commonName: 'ông Cả',
      otherNames: '',
      gender: 'male',
      living: 'deceased',
      birth: { cal: 'solar', y: 1890, qual: 'about' },
      death: { cal: 'lunar', y: 1945, m: 3, d: 12 },
      burialPlace: 'Nghĩa trang làng',
    };
    const res = await expectJson<MutationResult<Person>>(call('POST', '/persons', { body }), 201);
    expect(res.version).toBe(1);
    expect(res.data).toMatchObject({
      fullName: 'Nguyễn Văn An',
      commonName: 'ông Cả',
      otherNames: null,
      gender: 'male',
      living: 'deceased',
      birth: { cal: 'solar', y: 1890, qual: 'about' },
      death: { cal: 'lunar', y: 1945, m: 3, d: 12 },
      burialPlace: 'Nghĩa trang làng',
      notes: null,
    });
    expect(res.data.id).toMatch(/^[0-9a-f-]{36}$/);
    expect((await tree()).persons).toEqual([res.data]);
  });

  it('thiếu họ tên hoặc dữ liệu sai → 400 kèm lỗi từng trường', async () => {
    const body = { fullName: '   ', gender: 'nam', living: 'unknown', birth: { cal: 'solar', d: 3 } };
    const err = await expectJson<ApiError>(call('POST', '/persons', { body }), 400);
    expect(err.error).toBe('Dữ liệu không hợp lệ');
    const paths = err.issues!.map((i) => i.path);
    expect(paths).toEqual(expect.arrayContaining(['fullName', 'gender', 'birth']));
    expect(err.issues!.find((i) => i.path === 'fullName')!.message).toBe('Cần nhập họ tên');
  });

  it('người còn sống không được có ngày mất', async () => {
    const body = { fullName: 'A', gender: 'male', living: 'alive', death: { cal: 'solar', y: 2000 } };
    const err = await expectJson<ApiError>(call('POST', '/persons', { body }), 400);
    expect(err.issues).toEqual([{ path: 'death', message: 'Người còn sống thì không có ngày mất' }]);
  });

  it('không nhận trường lạ', async () => {
    const body = { fullName: 'A', gender: 'male', living: 'unknown', id: 'tu-dat' };
    await expectJson(call('POST', '/persons', { body }), 400);
  });
});

describe('sửa người', () => {
  it('chỉ đổi các trường được gửi', async () => {
    const p = await addPerson('Trần Văn B', { notes: 'cũ' });
    const res = await expectJson<MutationResult<Person>>(
      call('PATCH', `/persons/${p.id}`, { body: { notes: 'mới', living: 'alive' } }),
      200,
    );
    expect(res.data).toMatchObject({ fullName: 'Trần Văn B', notes: 'mới', living: 'alive' });
    expect(res.data.updatedAt).toBeGreaterThanOrEqual(p.updatedAt);
    expect(res.data.createdAt).toBe(p.createdAt);
  });

  it('kiểm tra nhất quán sau khi ghép với dữ liệu cũ', async () => {
    const p = await addPerson('C', { living: 'deceased', death: { cal: 'lunar', m: 1, d: 2 } });
    const err = await expectJson<ApiError>(call('PATCH', `/persons/${p.id}`, { body: { living: 'alive' } }), 400);
    expect(err.error).toBe('Người còn sống thì không có ngày mất');
    // Đổi cả hai cùng lúc thì được
    await expectJson(call('PATCH', `/persons/${p.id}`, { body: { living: 'alive', death: null } }), 200);
  });

  it('body rỗng → 400; người không tồn tại → 404', async () => {
    const p = await addPerson('D');
    await expectJson(call('PATCH', `/persons/${p.id}`, { body: {} }), 400);
    expect(await expectJson(call('PATCH', '/persons/khong-co', { body: { notes: 'x' } }), 404)).toEqual({
      error: 'Không tìm thấy người này',
    });
  });
});

describe('xóa người', () => {
  it('xóa cha: hôn nhân vẫn giữ với mẹ, con vẫn gắn với mẹ', async () => {
    const father = await addPerson('Cha');
    const mother = await addPerson('Mẹ', { gender: 'female' });
    const child = await addPerson('Con');
    const u = await marry(father.id, mother.id);
    await addChild(u.id, child.id);

    await expectJson(call('DELETE', `/persons/${father.id}`), 200);
    const t = await tree();
    expect(t.persons.map((p) => p.fullName).sort()).toEqual(['Con', 'Mẹ']);
    expect(t.unions).toHaveLength(1);
    expect(t.unions[0]).toMatchObject({ id: u.id, partner1Id: mother.id, partner1Rank: null, partner2Id: null });
    expect(t.children).toEqual([expect.objectContaining({ unionId: u.id, childId: child.id })]);
  });

  it('xóa mẹ (partner2): chỉ bỏ mẹ khỏi hôn nhân', async () => {
    const father = await addPerson('Cha');
    const mother = await addPerson('Mẹ', { gender: 'female' });
    const u = await marry(father.id, mother.id);
    await expectJson(call('DELETE', `/persons/${mother.id}`), 200);
    expect((await tree()).unions[0]).toMatchObject({ id: u.id, partner1Id: father.id, partner2Id: null });
  });

  it('xóa người duy nhất của một cặp: xóa cặp đó, con không còn gắn với ai nhưng vẫn còn', async () => {
    const parent = await addPerson('Cha');
    const child = await addPerson('Con');
    const u = await marry(parent.id, null);
    await addChild(u.id, child.id);
    await expectJson(call('DELETE', `/persons/${parent.id}`), 200);
    const t = await tree();
    expect(t.persons.map((p) => p.id)).toEqual([child.id]);
    expect(t.unions).toEqual([]);
    expect(t.children).toEqual([]);
  });

  it('xóa một người con: bỏ liên kết với cha mẹ', async () => {
    const parent = await addPerson('Cha');
    const child = await addPerson('Con');
    const u = await marry(parent.id, null);
    await addChild(u.id, child.id);
    await expectJson(call('DELETE', `/persons/${child.id}`), 200);
    const t = await tree();
    expect(t.children).toEqual([]);
    expect(t.unions).toHaveLength(1);
  });

  it('xóa thủy tổ thì bỏ chọn thủy tổ', async () => {
    const root = await addPerson('Thủy tổ');
    await expectJson(call('PATCH', '/settings', { body: { rootPersonId: root.id } }), 200);
    await expectJson(call('DELETE', `/persons/${root.id}`), 200);
    expect((await tree()).settings.rootPersonId).toBeNull();
  });

  it('người không tồn tại → 404', async () => {
    await expectJson(call('DELETE', '/persons/khong-co'), 404);
  });
});
