# Gia phả

Ứng dụng web (PWA) ghi chép và xem gia phả của một dòng họ: phả đồ tương tác, ngày giỗ theo âm lịch Việt Nam, xem được khi mất mạng. Chạy trên Cloudflare Workers + D1, gói miễn phí.

Thiết kế chi tiết: [docs/design.md](docs/design.md).

## Yêu cầu

- Node.js 22 trở lên
- npm 11 khi thêm hoặc nâng cấp gói (npm 10 có lỗi phân giải peer dependency với bộ gói này; `npm ci` từ `package-lock.json` vẫn chạy được trên npm 10)

## Chạy trên máy

```sh
npm ci                     # cài gói (tự sinh kiểu cho Worker: worker-configuration.d.ts)
cp .dev.vars.example .dev.vars   # điền Google Client ID/Secret, BETTER_AUTH_SECRET, ADMIN_EMAIL
npm run db:migrate:local   # tạo bảng trong D1 cục bộ (.wrangler/)
npm run dev                # http://localhost:5173, chạy cả giao diện lẫn Worker + D1 cục bộ
```

Lấy Google Client ID/Secret: xem [docs/huong-dan-dang-nhap-google.md](docs/huong-dan-dang-nhap-google.md).

## Đăng nhập và phân quyền

- Đăng nhập bằng Google (Better Auth, phiên lưu 30 ngày trong cookie HttpOnly).
- `ADMIN_EMAIL` luôn là admin. Những người khác phải được admin mời ở trang **Người dùng** (`/nguoi-dung`), với quyền *Chỉ xem* hoặc *Quản trị*.
- Email chưa được mời không tạo được tài khoản; đã đăng nhập mà bị bỏ mời thì API trả 403 ngay.

## Các trang

| Đường dẫn | Nội dung |
| --- | --- |
| `/` | Trang chủ: thủy tổ và số liệu chung. Chưa có dữ liệu thì bắt đầu bằng nút **Thêm thủy tổ** |
| `/nguoi` | Danh sách mọi người, tìm không cần gõ dấu |
| `/nguoi/:id` | Hồ sơ một người: ngày giỗ, cha mẹ, anh chị em, vợ/chồng và các con |
| `/pha-do` | Phả đồ dòng họ từ thủy tổ: kéo, phóng to, thu gọn từng nhánh, tìm người, công tắc **Chỉ dòng nam** |
| `/pha-do/:id` | Phả đồ quanh một người: tổ tiên nội ngoại phía trên, anh chị em cùng hàng, con cháu phía dưới |
| `/ngay-gio` | Ngày giỗ trong 30, 90 ngày tới hoặc theo tháng, lọc theo chi; tạo link lịch để thêm vào Google Calendar, lịch iPhone |
| `/cal/<token>.ics` | Lịch ngày giỗ cho ứng dụng lịch (không cần đăng nhập; mỗi người có link riêng, đổi hoặc tắt được) |
| `/nguoi/:id/them/vo-chong` · `con` · `cha-me` | Thêm người thân (người mới hoặc chọn người đã có) |
| `/cai-dat` | Tên dòng họ, thủy tổ, quy tắc giỗ |
| `/nguoi-dung` | Mời người xem, phân quyền |

Các nút thêm, sửa, xóa chỉ hiện với admin. Trên phả đồ, bấm vào một ô để xem nhanh thông tin; admin thêm vợ/chồng, con, cha mẹ ngay từ đó và được đưa về đúng chỗ trên phả đồ sau khi lưu.

## Database

- Schema: `src/worker/db/schema.ts` (Drizzle ORM). Migration SQL nằm trong `migrations/`.
- Đổi schema: sửa `schema.ts` rồi chạy `npx drizzle-kit generate --name <tên>` để sinh migration mới, sau đó `npm run db:migrate:local`.

## Kiểm tra

```sh
npm run lint
npm run typecheck
npm test               # unit test (src/shared, src/client) + test Worker chạy trong workerd
```

## Cấu trúc

```
src/client/   giao diện React (SPA)
  pages/      các trang
  components/ ô nhập (ngày âm/dương, chọn người…), hộp thoại, thành phần dùng chung
  chart/      phả đồ: dựng các ô (model.ts), xếp vị trí (layout.ts), kéo/phóng (usePanZoom.ts),
              vẽ (ChartView.tsx), nhớ trạng thái thu gọn (view-state.ts)
src/worker/   API (Hono) chạy trên Cloudflare Workers, lịch iCal (ical.ts)
  auth/       đăng nhập Google (Better Auth), vai trò, middleware kiểm tra quyền
  db/         schema Drizzle
  services/   xử lý dữ liệu, kiểm tra ràng buộc, nhật ký thay đổi
  routes/     các đường dẫn API
src/shared/   code dùng chung: âm lịch, ngày giỗ, ngày tháng linh hoạt, tính đời, tìm kiếm,
              chỉ mục quan hệ (cha mẹ, anh chị em, nhãn "Vợ cả"…), áp thay đổi vào cây
migrations/   migration SQL cho D1
```

## Triển khai lên Cloudflare (sơ bộ)

1. `npx wrangler login`
2. `npx wrangler d1 create giapha`, chép `database_id` vào `wrangler.jsonc`
3. `npm run db:migrate:remote`
4. Khai báo 4 secret đăng nhập bằng `npx wrangler secret put …` (xem [hướng dẫn](docs/huong-dan-dang-nhap-google.md#chạy-thật-trên-cloudflare))
5. `npm run deploy`

Hướng dẫn đầy đủ (sao lưu, tên miền riêng) sẽ bổ sung ở bước triển khai.
