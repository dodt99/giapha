import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { deployProblems, stripJsonComments } from './deploy-checks';

describe('stripJsonComments', () => {
  it('bỏ chú thích và dấu phẩy thừa, giữ nguyên chuỗi có // hoặc /*', () => {
    const text = `{
      // chú thích
      "a": "http://x/*y*/", /* khối */ "b": [1, 2,],
      "c": "có \\"ngoặc\\" // không phải chú thích",
    }`;
    expect(JSON.parse(stripJsonComments(text))).toEqual({
      a: 'http://x/*y*/',
      b: [1, 2],
      c: 'có "ngoặc" // không phải chú thích',
    });
  });
});

describe('deployProblems', () => {
  const config = (id: string) => `{ "d1_databases": [{ "binding": "DB", "database_id": "${id}" }] }`;

  it('báo chưa điền database_id', () => {
    expect(deployProblems(config('00000000-0000-0000-0000-000000000000'))[0]).toMatch(/database_id/);
    expect(deployProblems(config(''))[0]).toMatch(/database_id/);
  });

  it('đã điền thì không báo gì', () => {
    expect(deployProblems(config('9f1c2b3a-1111-4222-8333-944455556666'))).toEqual([]);
  });

  it('file sai cú pháp hoặc thiếu binding DB', () => {
    expect(deployProblems('{ "d1_databases": [')[0]).toMatch(/Không đọc được/);
    expect(deployProblems('{}')[0]).toMatch(/binding "DB"/);
  });

  it('wrangler.jsonc trong repo đọc được và có binding DB (database_id có thể đã điền hoặc chưa)', () => {
    const problems = deployProblems(readFileSync('wrangler.jsonc', 'utf8'));
    expect(problems.filter((p) => !/database_id/.test(p))).toEqual([]);
  });
});
