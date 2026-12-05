# Gia phả

Ứng dụng web (PWA) ghi chép và xem gia phả của một dòng họ: phả đồ tương tác, ngày giỗ theo âm lịch Việt Nam, xem được khi mất mạng. Chạy trên Cloudflare Workers + D1, gói miễn phí.

Thiết kế chi tiết: [docs/design.md](docs/design.md).

## Yêu cầu

- Node.js 22 trở lên
- npm 11 khi thêm hoặc nâng cấp gói (npm 10 có lỗi phân giải peer dependency với bộ gói này; `npm ci` từ `package-lock.json` vẫn chạy được trên npm 10)

## Chạy trên máy

```sh
npm ci                     # cài gói (tự sinh kiểu cho Worker: worker-configuration.d.ts)
npm run db:migrate:local   # tạo bảng trong D1 cục bộ (.wrangler/)
npm run dev                # http://localhost:5173, chạy cả giao diện lẫn Worker + D1 cục bộ
```

Chưa có đăng nhập (bước 4) nên các API dữ liệu đang trả 401 khi chạy thật; test dùng đăng nhập giả lập.

## Database

- Schema: `src/worker/db/schema.ts` (Drizzle ORM). Migration SQL nằm trong `migrations/`.
- Đổi schema: sửa `schema.ts` rồi chạy `npx drizzle-kit generate --name <tên>` để sinh migration mới, sau đó `npm run db:migrate:local`.

## Kiểm tra

```sh
npm run lint
npm run typecheck
npm test               # unit test (src/shared) + test Worker chạy trong workerd
```

## Cấu trúc

```
src/client/   giao diện React (SPA)
src/worker/   API (Hono) chạy trên Cloudflare Workers
  db/         schema Drizzle
  services/   xử lý dữ liệu, kiểm tra ràng buộc, nhật ký thay đổi
  routes/     các đường dẫn API
src/shared/   code dùng chung: âm lịch, ngày giỗ, ngày tháng linh hoạt, tính đời, tìm kiếm
migrations/   migration SQL cho D1
```

## Triển khai lên Cloudflare (sơ bộ)

1. `npx wrangler login`
2. `npx wrangler d1 create giapha`, chép `database_id` vào `wrangler.jsonc`
3. `npm run db:migrate:remote`
4. `npm run deploy`

Hướng dẫn đầy đủ (đăng nhập Google, admin đầu tiên, sao lưu) sẽ bổ sung ở bước triển khai.
