import { describe, expect, it } from 'vitest';
import type { MutationResult, RelativeCreate, RelativeResult, TreeData } from '../shared/api';
import { addChild, addPerson, call, expectJson, marry } from './test/helpers';

const newPerson = (fullName: string, gender: 'male' | 'female' = 'male') => ({
  fullName,
  gender,
  living: 'unknown' as const,
});

async function addRelative(body: RelativeCreate, status = 201) {
  return expectJson<MutationResult<RelativeResult>>(call('POST', '/relatives', { body }), status);
}

async function tree() {
  return expectJson<TreeData>(call('GET', '/tree'), 200);
}

describe('thêm vợ/chồng', () => {
  it('người mới: tạo người và cặp hôn nhân, xếp thứ tự vợ cả, vợ hai', async () => {
    const a = await addPerson('Nguyễn Văn A');
    const r1 = await addRelative({ relation: 'spouse', of: a.id, person: newPerson('Lê Thị B', 'female') });
    const r2 = await addRelative({ relation: 'spouse', of: a.id, person: newPerson('Trần Thị C', 'female') });
    expect(r1.data.person.fullName).toBe('Lê Thị B');

    const t = await tree();
    expect(t.persons).toHaveLength(3);
    const u1 = t.unions.find((u) => u.id === r1.data.unionId)!;
    const u2 = t.unions.find((u) => u.id === r2.data.unionId)!;
    expect(u1).toMatchObject({ partner1Id: a.id, partner2Id: r1.data.person.id, partner1Rank: 1, partner2Rank: 1 });
    expect(u2).toMatchObject({ partner1Rank: 2, partner2Rank: 1, status: 'married' });
  });

  it('người đã có, chỉ định thứ tự', async () => {
    const a = await addPerson('A');
    const b = await addPerson('B', { gender: 'female' });
    const r = await addRelative({ relation: 'spouse', of: a.id, personId: b.id, rank: 2, status: 'widowed' });
    const u = (await tree()).unions.find((x) => x.id === r.data.unionId)!;
    expect(u).toMatchObject({ partner1Rank: 2, partner2Rank: 1, status: 'widowed' });
    // Lần thứ hai: đã là vợ chồng
    await addRelative({ relation: 'spouse', of: b.id, personId: a.id }, 409);
  });

  it('điền vợ/chồng vào cặp "chỉ có một người" sẵn có (các con chưa rõ mẹ)', async () => {
    const a = await addPerson('A');
    const c = await addRelative({ relation: 'child', of: a.id, person: newPerson('Con') });
    const r = await addRelative({
      relation: 'spouse',
      of: a.id,
      unionId: c.data.unionId,
      person: newPerson('Mẹ', 'female'),
    });
    expect(r.data.unionId).toBe(c.data.unionId);
    const t = await tree();
    expect(t.unions).toHaveLength(1);
    expect(t.unions[0]).toMatchObject({ partner1Rank: 1, partner2Id: r.data.person.id, partner2Rank: 1, status: 'married' });

    // Cặp đã đủ hai người, hoặc không phải của người này
    await addRelative({ relation: 'spouse', of: a.id, unionId: c.data.unionId, person: newPerson('X') }, 400);
    const b = await addPerson('B');
    const single = await addRelative({ relation: 'child', of: b.id, person: newPerson('Con B') });
    await addRelative({ relation: 'spouse', of: a.id, unionId: single.data.unionId, person: newPerson('Y') }, 400);
    // Con cháu của các con trong cặp không thể điền vào
    const grandchild = await addRelative({ relation: 'child', of: single.data.person.id, person: newPerson('Cháu B') });
    await addRelative({ relation: 'spouse', of: b.id, unionId: single.data.unionId, personId: grandchild.data.person.id }, 400);
  });

  it('chọn chính mình hoặc người không tồn tại → 400', async () => {
    const a = await addPerson('A');
    await addRelative({ relation: 'spouse', of: a.id, personId: a.id }, 400);
    await addRelative({ relation: 'spouse', of: a.id, personId: 'khong-co' }, 400);
    await expectJson(call('POST', '/relatives', { body: { relation: 'spouse', of: 'khong-co', person: newPerson('X') } }), 404);
  });
});

describe('thêm con', () => {
  it('con với một người vợ cụ thể: dùng đúng cặp, thứ tự con tăng dần', async () => {
    const a = await addPerson('A');
    const b = await addPerson('B', { gender: 'female' });
    const u = await marry(a.id, b.id);
    const c1 = await addRelative({ relation: 'child', of: a.id, otherParentId: b.id, person: newPerson('Con 1') });
    const c2 = await addRelative({ relation: 'child', of: b.id, otherParentId: a.id, person: newPerson('Con 2') });
    expect(c1.data.unionId).toBe(u.id);
    expect(c2.data.unionId).toBe(u.id);
    const links = (await tree()).children.filter((c) => c.unionId === u.id);
    expect(links.map((l) => l.birthOrder)).toEqual([1, 2]);
  });

  it('chưa có cặp với người kia: tạo luôn cặp hôn nhân', async () => {
    const a = await addPerson('A');
    const b = await addPerson('B', { gender: 'female' });
    const r = await addRelative({ relation: 'child', of: a.id, otherParentId: b.id, person: newPerson('Con') });
    const u = (await tree()).unions.find((x) => x.id === r.data.unionId)!;
    expect(u).toMatchObject({ partner1Id: a.id, partner2Id: b.id, status: 'married' });
  });

  it('không rõ mẹ/cha: dùng chung một cặp "chỉ có một người"', async () => {
    const a = await addPerson('A');
    const r1 = await addRelative({ relation: 'child', of: a.id, person: newPerson('Con 1') });
    const r2 = await addRelative({ relation: 'child', of: a.id, otherParentId: null, person: newPerson('Con 2') });
    expect(r2.data.unionId).toBe(r1.data.unionId);
    const t = await tree();
    expect(t.unions).toHaveLength(1);
    expect(t.unions[0]).toMatchObject({ partner1Id: a.id, partner1Rank: null, partner2Id: null, status: 'unknown' });
    // Thêm vợ sau đó: vẫn là vợ cả (cặp chưa rõ mẹ không chiếm thứ tự)
    const wife = await addRelative({ relation: 'spouse', of: a.id, person: newPerson('Vợ', 'female') });
    expect((await tree()).unions.find((u) => u.id === wife.data.unionId)).toMatchObject({ partner1Rank: 1 });
  });

  it('con nuôi, thứ tự chỉ định', async () => {
    const a = await addPerson('A');
    const r = await addRelative({ relation: 'child', of: a.id, person: newPerson('Nuôi'), kind: 'adopted', birthOrder: 5 });
    expect((await tree()).children[0]).toMatchObject({ childId: r.data.person.id, kind: 'adopted', birthOrder: 5 });
  });

  it('nối người đã có làm con: chặn vòng lặp, chặn hai cặp cha mẹ ruột, chặn trùng', async () => {
    const a = await addPerson('A');
    const child = await addRelative({ relation: 'child', of: a.id, person: newPerson('Con') });
    const grandchild = await addRelative({ relation: 'child', of: child.data.person.id, person: newPerson('Cháu') });

    // A không thể là con của cháu mình
    await addRelative({ relation: 'child', of: grandchild.data.person.id, personId: a.id }, 400);
    // Con đã có cha mẹ ruột
    const other = await addPerson('Người khác');
    await addRelative({ relation: 'child', of: other.id, personId: child.data.person.id }, 409);
    // Nhưng làm con nuôi thì được
    await addRelative({ relation: 'child', of: other.id, personId: child.data.person.id, kind: 'adopted' });
    // Đã là con của cặp này
    await addRelative({ relation: 'child', of: a.id, personId: child.data.person.id, kind: 'adopted' }, 409);
    // Người kia trùng với chính người được thêm
    await addRelative({ relation: 'child', of: a.id, otherParentId: a.id, person: newPerson('X') }, 400);
  });
});

describe('thêm cha/mẹ', () => {
  it('chưa có cha mẹ: tạo cặp chỉ có cha; thêm mẹ thì điền vào cặp đó', async () => {
    const c = await addPerson('Con');
    const father = await addRelative({ relation: 'parent', of: c.id, person: newPerson('Cha') });
    const mother = await addRelative({ relation: 'parent', of: c.id, person: newPerson('Mẹ', 'female') });
    expect(mother.data.unionId).toBe(father.data.unionId);
    const t = await tree();
    expect(t.unions).toHaveLength(1);
    expect(t.unions[0]).toMatchObject({
      partner1Id: father.data.person.id,
      partner2Id: mother.data.person.id,
      partner1Rank: 1,
      partner2Rank: 1,
    });
    expect(t.children).toEqual([{ unionId: father.data.unionId, childId: c.id, kind: 'biological', birthOrder: 1 }]);

    // Đã đủ cha mẹ ruột
    await addRelative({ relation: 'parent', of: c.id, person: newPerson('Thừa') }, 409);
    // Cha mẹ nuôi thì vẫn thêm được
    const adoptive = await addRelative({ relation: 'parent', of: c.id, person: newPerson('Cha nuôi'), kind: 'adopted' });
    expect(adoptive.data.unionId).not.toBe(father.data.unionId);
  });

  it('người đã có làm cha: nối vào cặp "chỉ có người đó" sẵn có', async () => {
    const f = await addPerson('Cha');
    const first = await addRelative({ relation: 'child', of: f.id, person: newPerson('Con cả') });
    const second = await addPerson('Con thứ');
    const r = await addRelative({ relation: 'parent', of: second.id, personId: f.id });
    expect(r.data.unionId).toBe(first.data.unionId);
    const links = (await tree()).children.filter((c) => c.unionId === r.data.unionId);
    expect(links.map((l) => [l.birthOrder])).toEqual([[1], [2]]);
  });

  it('thêm mẹ là người đã là vợ của cha: chuyển con sang cặp vợ chồng đó', async () => {
    const f = await addPerson('Cha');
    const m = await addPerson('Mẹ', { gender: 'female' });
    const couple = await marry(f.id, m.id);
    const sibling = await addPerson('Anh');
    await addChild(couple.id, sibling.id);
    // Con chỉ được nối với cha
    const c = await addRelative({ relation: 'child', of: f.id, person: newPerson('Em') });
    const singleUnion = c.data.unionId;

    const r = await addRelative({ relation: 'parent', of: c.data.person.id, personId: m.id });
    expect(r.data.unionId).toBe(couple.id);
    const t = await tree();
    // Cặp "chỉ có cha" không còn con nào nên bị xóa
    expect(t.unions.map((u) => u.id)).toEqual([couple.id]);
    expect(t.unions.find((u) => u.id === singleUnion)).toBeUndefined();
    expect(t.children.filter((l) => l.unionId === couple.id).map((l) => l.birthOrder)).toEqual([1, 2]);
  });

  it('chặn vòng lặp: con cháu không thể làm cha mẹ', async () => {
    const a = await addPerson('A');
    const child = await addRelative({ relation: 'child', of: a.id, person: newPerson('Con') });
    await addRelative({ relation: 'parent', of: a.id, personId: child.data.person.id }, 400);
    // Đã là cha của người này
    await addRelative({ relation: 'parent', of: child.data.person.id, personId: a.id }, 409);
  });

  it('điền người thứ hai vào cặp cha mẹ: không được là con cháu của các con trong cặp', async () => {
    const f = await addPerson('Cha');
    const c1 = await addRelative({ relation: 'child', of: f.id, person: newPerson('Con 1') });
    const c2 = await addRelative({ relation: 'child', of: f.id, person: newPerson('Con 2') });
    const grandchild = await addRelative({ relation: 'child', of: c1.data.person.id, person: newPerson('Cháu') });
    // Cháu (con của Con 1) không thể làm mẹ của Con 2
    await addRelative({ relation: 'parent', of: c2.data.person.id, personId: grandchild.data.person.id }, 400);
  });
});

describe('kiểm tra đầu vào', () => {
  it('phải có đúng một trong person / personId', async () => {
    const a = await addPerson('A');
    const both = await expectJson<{ issues: { path: string }[] }>(
      call('POST', '/relatives', {
        body: { relation: 'spouse', of: a.id, person: newPerson('X'), personId: a.id },
      }),
      400,
    );
    expect(both.issues[0]!.path).toBe('person');
    await addRelative({ relation: 'spouse', of: a.id } as RelativeCreate, 400);
    await addRelative({ relation: 'cousin', of: a.id, person: newPerson('X') } as unknown as RelativeCreate, 400);
    await addRelative({ relation: 'parent', of: a.id, person: newPerson('X'), kind: 'step' } as unknown as RelativeCreate, 400);
  });

  it('người xem không thêm được', async () => {
    const a = await addPerson('A');
    await expectJson(
      call('POST', '/relatives', { role: 'viewer', body: { relation: 'spouse', of: a.id, person: newPerson('X') } }),
      403,
    );
  });

  it('lỗi giữa chừng không để lại dữ liệu dở dang', async () => {
    const c = await addPerson('Con');
    await addRelative({ relation: 'parent', of: c.id, person: newPerson('Cha') });
    await addRelative({ relation: 'parent', of: c.id, person: newPerson('Mẹ', 'female') });
    const before = await tree();
    await addRelative({ relation: 'parent', of: c.id, person: newPerson('Thừa') }, 409);
    const after = await tree();
    expect(after.version).toBe(before.version);
    expect(after.persons).toHaveLength(3);
  });
});
