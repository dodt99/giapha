# Gia phả

Ứng dụng web (PWA) ghi chép và xem gia phả của một dòng họ: phả đồ tương tác, ngày giỗ theo âm lịch Việt Nam, xem được khi mất mạng. Chạy trên Cloudflare Workers + D1, gói miễn phí.

Thiết kế chi tiết: [docs/design.md](docs/design.md). Đưa lên mạng: [docs/huong-dan-trien-khai.md](docs/huong-dan-trien-khai.md).

## Yêu cầu

- Node.js 22.18 trở lên (chạy thẳng được các script `.ts` trong `scripts/`)
- npm 11 khi thêm hoặc nâng cấp gói (npm 10 có lỗi phân giải peer dependency với bộ gói này; `npm ci` từ `package-lock.json` vẫn chạy được trên npm 10)

## Chạy trên máy

```sh
npm ci                     # cài gói (tự sinh kiểu cho Worker: worker-configuration.d.ts)
cp .dev.vars.example .dev.vars   # điền BETTER_AUTH_SECRET, ADMIN_USERNAME, ADMIN_PASSWORD
npm run db:migrate:local   # tạo bảng trong D1 cục bộ (.wrangler/)
npm run dev                # http://localhost:5173, chạy cả giao diện lẫn Worker + D1 cục bộ
```

Đăng nhập trên máy bằng `ADMIN_USERNAME` và `ADMIN_PASSWORD` trong `.dev.vars`.

## Đăng nhập và phân quyền

- Đăng nhập bằng tên đăng nhập và mật khẩu (Better Auth với plugin username, phiên lưu 30 ngày trong cookie HttpOnly). Không tự đăng ký được.
- Admin gốc khai báo bằng secret `ADMIN_USERNAME` và `ADMIN_PASSWORD`: luôn là admin, đổi mật khẩu (kể cả khi quên) bằng cách khai báo lại `ADMIN_PASSWORD`.
- Admin tạo tài khoản cho những người khác ở trang **Người dùng** (`/nguoi-dung`), với quyền *Chỉ xem* hoặc *Quản trị*; đổi quyền, đổi tên, đặt lại mật khẩu, xóa tài khoản đều có hiệu lực ngay với phiên đang mở.
- Mỗi người tự đổi mật khẩu ở trang **Tài khoản** (`/tai-khoan`). Mỗi địa chỉ IP được thử đăng nhập 10 lần, sau đó chờ 5 phút.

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
| `/cai-dat` | Tên dòng họ, thủy tổ, quy tắc giỗ; tải toàn bộ dữ liệu về máy (JSON) |
| `/nguoi-dung` | Tạo tài khoản, phân quyền, đặt lại mật khẩu |
| `/tai-khoan` | Tài khoản của mình, đổi mật khẩu |

Các nút thêm, sửa, xóa chỉ hiện với admin. Trên phả đồ, bấm vào một ô để xem nhanh thông tin; admin thêm vợ/chồng, con, cha mẹ ngay từ đó và được đưa về đúng chỗ trên phả đồ sau khi lưu.

## Cài lên điện thoại và xem khi mất mạng

- **Android (Chrome):** mở trang, bấm menu ⋮ → **Cài đặt ứng dụng** (hoặc **Thêm vào màn hình chính**).
- **iPhone (Safari):** bấm nút Chia sẻ → **Thêm vào MH chính**.
- Đã mở app một lần khi có mạng thì lần sau không có mạng vẫn xem được trang chủ, danh sách, hồ sơ, phả đồ, ngày giỗ. App báo "Đang xem bản lưu lúc …" và ẩn các nút sửa cho tới khi có mạng lại.
- Có phiên bản mới thì app hỏi trước khi cập nhật (nút **Cập nhật** / **Để sau**).
- Đăng xuất thì bản lưu trên máy bị xóa.

Service worker chỉ có trong bản build: thử bằng `npm run preview` (http://localhost:4173), không có trong `npm run dev`.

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
  offline/    bản lưu dữ liệu trong IndexedDB để xem khi mất mạng, trạng thái mạng
  components/ ô nhập (ngày âm/dương, chọn người…), hộp thoại, thành phần dùng chung
  chart/      phả đồ: dựng các ô (model.ts), xếp vị trí (layout.ts), kéo/phóng (usePanZoom.ts),
              vẽ (ChartView.tsx), hiệu ứng khi mở/thu nhánh (animate-layout.ts),
              nhớ trạng thái thu gọn (view-state.ts)
src/worker/   API (Hono) chạy trên Cloudflare Workers, lịch iCal (ical.ts)
  auth/       đăng nhập bằng tên đăng nhập + mật khẩu (Better Auth), băm mật khẩu, vai trò, middleware kiểm tra quyền
  db/         schema Drizzle
  services/   xử lý dữ liệu, kiểm tra ràng buộc, nhật ký thay đổi
  routes/     các đường dẫn API
src/shared/   code dùng chung: âm lịch, ngày giỗ, ngày tháng linh hoạt, tính đời, tìm kiếm,
              chỉ mục quan hệ (cha mẹ, anh chị em, nhãn "Vợ cả"…), áp thay đổi vào cây
migrations/   migration SQL cho D1
public/       logo (favicon.svg), icons/: icon khi cài app lên điện thoại, xuất từ logo
scripts/      check-deploy.ts: kiểm tra wrangler.jsonc trước khi deploy
```

## Triển khai lên Cloudflare

Hướng dẫn từng bước, kể cả admin đầu tiên, tạo tài khoản, cập nhật (cả nâng cấp từ bản đăng nhập Google) và xử lý lỗi: [docs/huong-dan-trien-khai.md](docs/huong-dan-trien-khai.md). Tóm tắt:

```sh
npx wrangler login
npx wrangler d1 create giapha --location apac        # chép database_id vào wrangler.jsonc
npm run deploy                                       # kiểm tra cấu hình, build, tạo bảng, deploy
npx wrangler secret put ADMIN_USERNAME               # và ADMIN_PASSWORD, BETTER_AUTH_SECRET
```

Kiểm tra: `https://giapha.<subdomain>.workers.dev/api/health` trả `"ok":true`. Cập nhật bản mới: `git pull && npm ci && npm run deploy`.

## Lỡ sửa, xóa nhầm

Trong vòng 7 ngày, đưa cả database về một thời điểm trước bằng D1 Time Travel (có sẵn trong gói miễn phí). Mọi thay đổi sau thời điểm đó (kể cả tài khoản, mật khẩu, phiên đăng nhập) cũng mất.

```sh
npx wrangler d1 time-travel info giapha --timestamp "2026-12-15T08:00:00+07:00"     # xem trước
npx wrangler d1 time-travel restore giapha --timestamp "2026-12-15T08:00:00+07:00"
# Bắt buộc: Time Travel làm số phiên bản dữ liệu lùi lại, tăng vượt lên để mọi máy tải lại bản mới
npx wrangler d1 execute giapha --remote --command "UPDATE meta SET data_version = data_version + 100000 WHERE id = 1"
```
