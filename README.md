# Gia phả

Ứng dụng web (PWA) ghi chép và xem gia phả của một dòng họ: phả đồ tương tác, ngày giỗ theo âm lịch Việt Nam, xem được khi mất mạng. Chạy trên Cloudflare Workers + D1, gói miễn phí.

Thiết kế chi tiết: [docs/design.md](docs/design.md). Đưa lên mạng: [docs/huong-dan-trien-khai.md](docs/huong-dan-trien-khai.md).

## Yêu cầu

- Node.js 22.18 trở lên (chạy thẳng được các script `.ts` trong `scripts/`)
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
| `/cai-dat` | Tên dòng họ, thủy tổ, quy tắc giỗ; sao lưu (bản gần nhất, sao lưu ngay, tải từng bản về máy) |
| `/nguoi-dung` | Mời người xem, phân quyền |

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
              vẽ (ChartView.tsx), nhớ trạng thái thu gọn (view-state.ts)
src/worker/   API (Hono) chạy trên Cloudflare Workers, lịch iCal (ical.ts), sao lưu hằng tuần (scheduled.ts)
  auth/       đăng nhập Google (Better Auth), vai trò, middleware kiểm tra quyền
  db/         schema Drizzle
  services/   xử lý dữ liệu, kiểm tra ràng buộc, nhật ký thay đổi
  routes/     các đường dẫn API
src/shared/   code dùng chung: âm lịch, ngày giỗ, ngày tháng linh hoạt, tính đời, tìm kiếm,
              chỉ mục quan hệ (cha mẹ, anh chị em, nhãn "Vợ cả"…), áp thay đổi vào cây
migrations/   migration SQL cho D1
public/icons/ icon khi cài app lên điện thoại
scripts/      restore-backup.ts: đổi file sao lưu JSON thành SQL để nạp lại vào D1;
              check-deploy.ts: kiểm tra wrangler.jsonc trước khi deploy
```

## Triển khai lên Cloudflare

Hướng dẫn từng bước, kể cả tạo đăng nhập Google, admin đầu tiên, mời người, cập nhật và xử lý lỗi: [docs/huong-dan-trien-khai.md](docs/huong-dan-trien-khai.md). Tóm tắt:

```sh
npx wrangler login
npx wrangler d1 create giapha --location apac        # chép database_id vào wrangler.jsonc
npx wrangler r2 bucket create giapha-backups --location apac
npm run deploy                                       # kiểm tra cấu hình, build, tạo bảng, deploy
npx wrangler secret put ADMIN_EMAIL                  # và GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, BETTER_AUTH_SECRET
```

Kiểm tra: `https://giapha.<subdomain>.workers.dev/api/health` trả `"ok":true`. Cập nhật bản mới: `git pull && npm ci && npm run deploy`.

## Sao lưu và khôi phục

**Sao lưu tự động.** Mỗi tuần (2:17 sáng Chủ nhật giờ Việt Nam) Worker lưu toàn bộ gia phả thành một file JSON vào bucket R2 `giapha-backups`, giữ 52 bản gần nhất. Tuần nào không có thay đổi thì không tạo bản mới. Admin xem các bản, bấm **Sao lưu ngay** hoặc tải từng bản ở trang **Cài đặt**. Định dạng file: [docs/design.md §9](docs/design.md#9-sao-lưu).

- Không muốn dùng R2: xóa mục `r2_buckets` (và `triggers` nếu muốn) trong `wrangler.jsonc` rồi deploy lại. App vẫn chạy; trang Cài đặt báo chưa bật sao lưu tự động, vẫn tải được JSON để tự cất giữ.
- Chạy thử trên máy: trong lúc `npm run dev`, gọi `curl "http://localhost:5173/cdn-cgi/handler/scheduled?cron=17+19+*+*+SAT"`.
- Lấy một bản trực tiếp từ R2: `npx wrangler r2 object get giapha-backups/backups/<tên-file>.json --remote --file <tên-file>.json`, hoặc tải trong trang Cloudflare (R2 → giapha-backups).

**Lỡ sửa, xóa nhầm trong vòng 7 ngày:** đưa cả database về một thời điểm trước bằng D1 Time Travel. Mọi thay đổi sau thời điểm đó (kể cả lời mời, đăng nhập) cũng mất.

```sh
npx wrangler d1 time-travel info giapha --timestamp "2026-12-15T08:00:00+07:00"     # xem trước
npx wrangler d1 time-travel restore giapha --timestamp "2026-12-15T08:00:00+07:00"
# Bắt buộc: Time Travel làm số phiên bản dữ liệu lùi lại, tăng vượt lên để mọi máy tải lại bản mới
npx wrangler d1 execute giapha --remote --command "UPDATE meta SET data_version = data_version + 100000 WHERE id = 1"
```

**Lâu hơn 7 ngày, hoặc mất cả database:** nạp lại một file sao lưu JSON. Người, hôn nhân, quan hệ con cái và cài đặt hiện có bị thay bằng nội dung file; tài khoản, lời mời, link lịch, nhật ký giữ nguyên.

```sh
node scripts/restore-backup.ts giapha-20261219T191700Z-v123.json > restore.sql
npx wrangler d1 execute giapha --remote --file restore.sql
```

Database mới tinh thì chạy `npm run db:migrate:remote` trước. Nên tải một bản JSON hiện tại về máy trước khi khôi phục, phòng khi chọn nhầm file.
