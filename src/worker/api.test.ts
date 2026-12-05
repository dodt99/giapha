import { exports } from 'cloudflare:workers';
import { describe, expect, it } from 'vitest';

describe('API', () => {
  it('GET /api/health trả về ok khi D1 hoạt động', async () => {
    const res = await exports.default.fetch('http://localhost/api/health');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
  });

  it('đường dẫn API không tồn tại trả 404 dạng JSON', async () => {
    const res = await exports.default.fetch('http://localhost/api/khong-co');
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'Không tìm thấy' });
  });
});
