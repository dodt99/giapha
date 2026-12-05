import { describe, expect, it } from 'vitest';
import type { ApiError, MutationResult, TreeData } from '../shared/api';
import type { Union, UnionChild } from '../shared/types';
import { addChild, addPerson, call, expectJson, marry } from './test/helpers';

const tree = () => expectJson<TreeData>(call('GET', '/tree'), 200);

describe('hôn nhân', () => {
  it('nhiều vợ: thứ tự tự tăng theo từng người', async () => {
    const husband = await addPerson('Chồng');
    const wife1 = await addPerson('Vợ cả', { gender: 'female' });
    const wife2 = await addPerson('Vợ hai', { gender: 'female' });
    const u1 = await marry(husband.id, wife1.id);
    const u2 = await marry(husband.id, wife2.id);
    expect(u1).toMatchObject({ partner1Rank: 1, partner2Rank: 1, status: 'married' });
    expect(u2).toMatchObject({ partner1Rank: 2, partner2Rank: 1 });
    // Người vợ hai tái giá: cuộc hôn nhân thứ 2 của bà
    const later = await addPerson('Chồng sau');
    expect(await marry(wife2.id, later.id)).toMatchObject({ partner1Rank: 2, partner2Rank: 1 });
  });

  it('chỉ biết một bên (ví dụ chỉ biết cha)', async () => {
    const father = await addPerson('Cha');
    expect(await marry(father.id, null)).toMatchObject({ partner1Rank: null, partner2Id: null, partner2Rank: null });
  });

  it('cặp "chỉ có một người" không chiếm thứ tự hôn nhân', async () => {
    const a = await addPerson('A');
    await marry(a.id, null);
    const b = await addPerson('B', { gender: 'female' });
    expect(await marry(a.id, b.id)).toMatchObject({ partner1Rank: 1, partner2Rank: 1 });
  });

  it('thứ tự ghi tay được giữ nguyên', async () => {
    const a = await addPerson('A');
    const b = await addPerson('B', { gender: 'female' });
    expect(await marry(a.id, b.id, { partner1Rank: 3 })).toMatchObject({ partner1Rank: 3, partner2Rank: 1 });
  });

  it('các trường hợp không hợp lệ', async () => {
    const a = await addPerson('A');
    const b = await addPerson('B', { gender: 'female' });
    await marry(a.id, b.id);
    const post = (body: object) => call('POST', '/unions', { body });
    expect((await expectJson<ApiError>(post({ partner1Id: b.id, partner2Id: a.id }), 409)).error).toBe(
      'Hai người này đã có quan hệ hôn nhân',
    );
    expect((await expectJson<ApiError>(post({ partner1Id: a.id, partner2Id: a.id }), 400)).error).toBe(
      'Không thể kết hôn với chính mình',
    );
    expect((await expectJson<ApiError>(post({ partner1Id: a.id, partner2Id: 'khong-co' }), 400)).error).toBe(
      'Không tìm thấy người thứ hai',
    );
    await expectJson(post({ partner1Id: a.id, status: 'ly-di' }), 400);
  });

  it('sửa: bổ sung người thứ hai, đổi tình trạng', async () => {
    const a = await addPerson('A');
    const b = await addPerson('B', { gender: 'female' });
    const u = await marry(a.id, null);
    const res = await expectJson<MutationResult<Union>>(
      call('PATCH', `/unions/${u.id}`, { body: { partner2Id: b.id, status: 'widowed' } }),
      200,
    );
    expect(res.data).toMatchObject({ partner1Id: a.id, partner1Rank: 1, partner2Id: b.id, partner2Rank: 1, status: 'widowed' });
    const cleared = await expectJson<MutationResult<Union>>(
      call('PATCH', `/unions/${u.id}`, { body: { partner2Id: null } }),
      200,
    );
    expect(cleared.data).toMatchObject({ partner1Rank: null, partner2Id: null, partner2Rank: null });
  });

  it('sửa: không cho người thứ hai là con của chính cặp đó hoặc con cháu của con', async () => {
    const a = await addPerson('A');
    const child = await addPerson('Con');
    const grandchild = await addPerson('Cháu');
    const u = await marry(a.id, null);
    await addChild(u.id, child.id);
    const u2 = await marry(child.id, null);
    await addChild(u2.id, grandchild.id);
    for (const id of [child.id, grandchild.id]) {
      expect((await expectJson<ApiError>(call('PATCH', `/unions/${u.id}`, { body: { partner2Id: id } }), 400)).error).toBe(
        'Không thể làm cha/mẹ của chính mình hoặc của tổ tiên mình',
      );
    }
  });

  it('xóa hôn nhân: bỏ liên kết con, giữ nguyên người', async () => {
    const a = await addPerson('A');
    const c = await addPerson('C');
    const u = await marry(a.id, null);
    await addChild(u.id, c.id);
    await expectJson(call('DELETE', `/unions/${u.id}`), 200);
    const t = await tree();
    expect(t.unions).toEqual([]);
    expect(t.children).toEqual([]);
    expect(t.persons).toHaveLength(2);
    await expectJson(call('DELETE', `/unions/${u.id}`), 404);
  });
});

describe('con', () => {
  it('thêm con: thứ tự con tự tăng, mặc định là con ruột', async () => {
    const a = await addPerson('A');
    const u = await marry(a.id, null);
    const c1 = await addChild(u.id, (await addPerson('C1')).id);
    const c2 = await addChild(u.id, (await addPerson('C2')).id);
    const c5 = await addChild(u.id, (await addPerson('C5')).id, { birthOrder: 5, kind: 'adopted' });
    expect([c1.birthOrder, c2.birthOrder, c5.birthOrder]).toEqual([1, 2, 5]);
    expect([c1.kind, c5.kind]).toEqual(['biological', 'adopted']);
  });

  it('không thêm trùng, không làm con của chính mình', async () => {
    const a = await addPerson('A');
    const c = await addPerson('C');
    const u = await marry(a.id, null);
    await addChild(u.id, c.id);
    expect((await expectJson<ApiError>(call('POST', `/unions/${u.id}/children`, { body: { childId: c.id } }), 409)).error).toBe(
      'Người này đã là con của cặp này',
    );
    expect((await expectJson<ApiError>(call('POST', `/unions/${u.id}/children`, { body: { childId: a.id } }), 400)).error).toBe(
      'Không thể làm con của chính mình',
    );
  });

  it('chặn vòng lặp: ông không thể là con của cháu', async () => {
    const grandpa = await addPerson('Ông');
    const father = await addPerson('Cha');
    const son = await addPerson('Con');
    const u1 = await marry(grandpa.id, null);
    await addChild(u1.id, father.id);
    const u2 = await marry(father.id, null);
    await addChild(u2.id, son.id);
    const u3 = await marry(son.id, null);
    expect(
      (await expectJson<ApiError>(call('POST', `/unions/${u3.id}/children`, { body: { childId: grandpa.id } }), 400)).error,
    ).toBe('Không thể làm con của chính con cháu mình');
  });

  it('mỗi người chỉ có một cặp cha mẹ ruột, nhưng có thể thêm cha mẹ nuôi', async () => {
    const c = await addPerson('C');
    const u1 = await marry((await addPerson('Cha ruột')).id, null);
    const u2 = await marry((await addPerson('Cha nuôi')).id, null);
    await addChild(u1.id, c.id);
    expect((await expectJson<ApiError>(call('POST', `/unions/${u2.id}/children`, { body: { childId: c.id } }), 409)).error).toBe(
      'Người này đã có cha mẹ ruột',
    );
    await addChild(u2.id, c.id, { kind: 'adopted' });
    // Đổi con nuôi thành con ruột cũng bị chặn
    expect(
      (await expectJson<ApiError>(call('PATCH', `/unions/${u2.id}/children/${c.id}`, { body: { kind: 'biological' } }), 409))
        .error,
    ).toBe('Người này đã có cha mẹ ruột');
  });

  it('sửa thứ tự con, bỏ liên kết con', async () => {
    const a = await addPerson('A');
    const c = await addPerson('C');
    const u = await marry(a.id, null);
    await addChild(u.id, c.id);
    const res = await expectJson<MutationResult<UnionChild>>(
      call('PATCH', `/unions/${u.id}/children/${c.id}`, { body: { birthOrder: 3 } }),
      200,
    );
    expect(res.data).toEqual({ unionId: u.id, childId: c.id, kind: 'biological', birthOrder: 3 });
    await expectJson(call('DELETE', `/unions/${u.id}/children/${c.id}`), 200);
    expect((await tree()).children).toEqual([]);
    await expectJson(call('DELETE', `/unions/${u.id}/children/${c.id}`), 404);
  });

  it('cặp không tồn tại hoặc người con không tồn tại', async () => {
    const c = await addPerson('C');
    await expectJson(call('POST', '/unions/khong-co/children', { body: { childId: c.id } }), 404);
    const u = await marry(c.id, null);
    await expectJson(call('POST', `/unions/${u.id}/children`, { body: { childId: 'khong-co' } }), 400);
  });
});
