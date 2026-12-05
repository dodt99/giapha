import { describe, expect, it } from 'vitest';
import { buildPerson, personDraft } from './person-draft';

describe('buildPerson', () => {
  it('cần họ tên', () => {
    expect(buildPerson(personDraft())).toEqual({ ok: false, errors: { fullName: 'Cần nhập họ tên' } });
  });

  it('có ngày mất mà chưa chọn tình trạng thì hiểu là đã mất', () => {
    const draft = personDraft({ fullName: 'Cụ A' });
    draft.death = { ...draft.death, d: '12', m: '3' };
    const r = buildPerson(draft);
    expect(r.ok && r.value).toMatchObject({ living: 'deceased', death: { cal: 'lunar', d: 12, m: 3 } });
  });

  it('còn sống thì bỏ ngày mất và nơi an táng dù đã gõ', () => {
    const draft = { ...personDraft({ fullName: 'B', living: 'alive' }), burialPlace: 'Nghĩa trang' };
    draft.death = { ...draft.death, y: '1999' };
    const r = buildPerson(draft);
    expect(r.ok && r.value).toMatchObject({ living: 'alive', death: null, burialPlace: null });
  });

  it('báo lỗi từng ô ngày', () => {
    const draft = personDraft({ fullName: 'C' });
    draft.birth = { ...draft.birth, d: '30', m: '2', y: '2000' };
    draft.death = { ...draft.death, d: '5' };
    expect(buildPerson(draft)).toEqual({
      ok: false,
      errors: { birth: 'Tháng 2 không có ngày 30', death: 'Có ngày thì phải có tháng' },
    });
  });

  it('giữ nguyên dữ liệu khi sửa người có sẵn', () => {
    const r = buildPerson(
      personDraft({
        fullName: 'Nguyễn Văn D',
        commonName: 'ông Cả',
        gender: 'male',
        living: 'deceased',
        birth: { cal: 'solar', y: 1890, qual: 'about' },
        death: { cal: 'lunar', y: 1945, m: 7, d: 8, leap: false },
      }),
    );
    expect(r.ok && r.value).toMatchObject({
      commonName: 'ông Cả',
      birth: { cal: 'solar', y: 1890, qual: 'about' },
      death: { cal: 'lunar', y: 1945, m: 7, d: 8 },
    });
  });
});
