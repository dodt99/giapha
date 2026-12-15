# Hướng dẫn triển khai lên Cloudflare

Hướng dẫn này đưa app gia phả lên mạng, chạy trên gói **miễn phí** của Cloudflare (Workers + D1 + R2). Xong thì app có địa chỉ dạng `https://giapha.<tên-của-bạn>.workers.dev`, admin đăng nhập bằng Google rồi mời người trong họ.

- Thời gian: khoảng 45 phút cho lần đầu.
- Cần gõ vài lệnh trong cửa sổ dòng lệnh (Terminal trên Mac, PowerShell trên Windows). Mỗi lệnh đều có ghi chú.
- Chi phí: 0 đồng nếu dùng trong hạn mức miễn phí (xem [Hạn mức](#hạn-mức-miễn-phí)). Workers và D1 ở gói miễn phí không tự tính tiền khi vượt hạn mức, chỉ tạm ngừng phục vụ tới hôm sau. R2 tính tiền phần dùng vượt 10 GB, nhưng các bản sao lưu của app chỉ chiếm vài MB.

> Giao diện trang Cloudflare và Google thay đổi khá thường xuyên. Nếu tên nút hơi khác hướng dẫn, tìm mục có ý nghĩa tương tự.

## Cần chuẩn bị

| Thứ cần có | Ghi chú |
| --- | --- |
| Máy tính Windows, Mac hoặc Linux | Chỉ dùng để triển khai và cập nhật; app chạy trên Cloudflare |
| [Node.js](https://nodejs.org) 22.18 trở lên | Chọn bản LTS. Kiểm tra: `node --version` |
| [Git](https://git-scm.com) | Kiểm tra: `git --version` |
| Tài khoản Cloudflare | Đăng ký miễn phí tại [dash.cloudflare.com/sign-up](https://dash.cloudflare.com/sign-up) |
| Tài khoản Google của admin gốc | Người này luôn có quyền admin, mời những người khác |

## 1. Lấy mã nguồn

```sh
git clone https://github.com/dodt99/giapha.git
cd giapha
npm ci
```

Repo để riêng tư thì GitHub sẽ hỏi đăng nhập. Code chưa gộp vào nhánh chính thì thêm `git checkout <tên-nhánh>` trước `npm ci`.

## 2. Đăng nhập Cloudflare từ máy

```sh
npx wrangler login
```

Trình duyệt mở trang Cloudflare, bấm **Allow**. Kiểm tra lại bằng `npx wrangler whoami` (hiện email tài khoản Cloudflare).

**Chọn subdomain `workers.dev`:** vào [dash.cloudflare.com](https://dash.cloudflare.com) > **Workers & Pages**. Tài khoản mới sẽ được hỏi đặt subdomain, ví dụ `ho-nguyen`; tài khoản đã có thì xem ở khung bên phải (dạng `ho-nguyen.workers.dev`). Địa chỉ app sẽ là:

```
https://giapha.ho-nguyen.workers.dev
```

Ai có link đều thấy địa chỉ này (nhưng phải được mời mới xem được gia phả), nên chọn tên trung tính. `giapha` là tên Worker (mục `name` trong `wrangler.jsonc`).

## 3. Tạo database và kho sao lưu

```sh
npx wrangler d1 create giapha --location apac
```

`--location apac` đặt database ở châu Á – Thái Bình Dương, gần Việt Nam nên app nhanh hơn. Lệnh in ra một đoạn có dòng:

```
"database_id": "9f1c2b3a-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
```

Mở file `wrangler.jsonc`, thay `00000000-0000-0000-0000-000000000000` bằng đúng mã đó rồi lưu lại.

Tạo kho R2 chứa bản sao lưu hằng tuần:

```sh
npx wrangler r2 bucket create giapha-backups --location apac
```

Cloudflare có thể yêu cầu bật R2 trong trang quản trị trước (mục **R2 Object Storage**), và có thể hỏi thêm phương thức thanh toán dù dùng trong hạn mức miễn phí. Không muốn dùng R2 thì mở `wrangler.jsonc`, xóa cả mục `"r2_buckets": [ … ]`: app vẫn chạy, chỉ không tự sao lưu (admin tự tải file JSON ở trang Cài đặt).

## 4. Deploy lần đầu

```sh
npm run deploy
```

Lệnh này lần lượt:

1. Kiểm tra `wrangler.jsonc` (còn để `database_id` toàn số 0 thì dừng và báo).
2. Build giao diện và Worker.
3. Tạo các bảng trong database. Wrangler hỏi có tiếp tục không: gõ `y` rồi Enter.
4. Đưa app lên Cloudflare và đăng ký lịch sao lưu hằng tuần.

Tài khoản chưa có subdomain `workers.dev` thì wrangler hỏi đặt tên (xem bước 2). Cuối cùng wrangler in ra địa chỉ app, ví dụ `https://giapha.ho-nguyen.workers.dev`. Mở địa chỉ đó sẽ thấy trang đăng nhập; chưa đăng nhập được vì chưa cấu hình Google (bước 5, 6).

## 5. Tạo đăng nhập Google

Làm theo [hướng dẫn đăng nhập Google](huong-dan-dang-nhap-google.md), mục 2 đến 4, với địa chỉ app vừa có ở bước 4. Kết quả cần giữ lại: **Client ID** và **Client secret**.

Nhớ bấm **Publish app** (mục 3.5 trong hướng dẫn đó), nếu không chỉ những email trong danh sách *Test users* mới đăng nhập được.

## 6. Khai báo 4 secret

Secret là giá trị bí mật lưu trên Cloudflare, không nằm trong mã nguồn. Mỗi lệnh hỏi giá trị, dán vào rồi Enter:

```sh
npx wrangler secret put ADMIN_EMAIL           # email Google của admin gốc, ví dụ ten.cua.ban@gmail.com
npx wrangler secret put GOOGLE_CLIENT_ID      # Client ID ở bước 5
npx wrangler secret put GOOGLE_CLIENT_SECRET  # Client secret ở bước 5
npx wrangler secret put BETTER_AUTH_SECRET    # chuỗi ngẫu nhiên, tạo bằng lệnh bên dưới
```

Tạo chuỗi ngẫu nhiên cho `BETTER_AUTH_SECRET` (chạy được trên mọi máy đã cài Node):

```sh
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

Khai báo secret có hiệu lực ngay, không cần deploy lại.

## 7. Kiểm tra

Mở `https://giapha.<tên-của-bạn>.workers.dev/api/health`:

```json
{"ok":true,"database":"ok","missingSecrets":[],"backups":true}
```

| Thấy | Nghĩa là | Cách sửa |
| --- | --- | --- |
| `"ok":true` | Sẵn sàng | Sang bước 8 |
| `"missingSecrets":["…"]` | Còn thiếu secret có tên trong danh sách | Làm lại bước 6 cho secret đó |
| `"database":"not-migrated"` | Chưa tạo bảng | `npm run db:migrate:remote` |
| `"backups":false` | Không gắn kho R2 | Bình thường nếu đã chọn không dùng R2 (bước 3) |

## 8. Đăng nhập lần đầu: admin gốc

1. Mở địa chỉ app, bấm **Đăng nhập bằng Google**, chọn đúng tài khoản có email `ADMIN_EMAIL`.
2. Trang chủ hiện mục **Bắt đầu** với các việc nên làm theo thứ tự:
   - **Cài đặt**: đặt tên dòng họ, chọn mốc âm lịch (miền Bắc hay miền Nam trước năm 1976), quy tắc giỗ.
   - **Thêm thủy tổ** (đời 1), rồi thêm dần vợ/chồng và con cháu từ hồ sơ của từng người hoặc ngay trên phả đồ.
   - **Người dùng**: mời người trong họ.

Admin gốc không cần được mời và không bị xóa quyền trong trang Người dùng. Muốn đổi người làm admin gốc thì khai báo lại `ADMIN_EMAIL` (bước 6) bằng email mới; nên mời người cũ với quyền Quản trị trước, kẻo họ mất quyền.

## 9. Mời người trong họ

1. Vào **Người dùng**, nhập email Google của từng người:
   - **Chỉ xem**: xem phả đồ, hồ sơ, ngày giỗ, tạo link lịch của riêng mình.
   - **Quản trị (sửa được)**: sửa dữ liệu và mời người khác.
2. Gửi địa chỉ app cho họ (Zalo, tin nhắn…). Họ bấm **Đăng nhập bằng Google** bằng đúng email đã được mời.
3. Hướng dẫn họ cài app lên điện thoại để mở nhanh như ứng dụng và xem được khi mất mạng:
   - **Android (Chrome):** menu ⋮ > **Cài đặt ứng dụng** (hoặc **Thêm vào màn hình chính**).
   - **iPhone (Safari):** nút Chia sẻ > **Thêm vào MH chính**.
4. Ai muốn ngày giỗ hiện trong lịch điện thoại: vào **Ngày giỗ** > **Tạo link lịch của tôi** > **Thêm vào Google Calendar** hoặc **Mở bằng ứng dụng lịch**.

## Cập nhật phiên bản mới

```sh
git pull
npm ci
npm run deploy
```

`npm run deploy` tự tạo các bảng mới nếu bản mới có thay đổi database. Người đang mở app sẽ thấy hộp **Đã có phiên bản mới của app**, bấm **Cập nhật** là xong; app không tự tải lại để khỏi mất phần đang nhập dở.

Muốn thử trước trên máy: `npm run dev` (http://localhost:5173), hoặc `npm run preview` (http://localhost:4173) để thử cả phần cài app và xem khi mất mạng. Xem [README](../README.md#chạy-trên-máy).

## Sao lưu và khôi phục

App tự sao lưu mỗi tuần vào R2 (giữ 52 bản), admin xem và tải ở trang **Cài đặt**. Cách khôi phục khi sửa, xóa nhầm: xem [README, mục Sao lưu và khôi phục](../README.md#sao-lưu-và-khôi-phục).

Nên định kỳ (ví dụ mỗi quý) bấm **Tải dữ liệu hiện tại (JSON)** và cất file ở nơi khác (Google Drive, USB), phòng khi mất tài khoản Cloudflare.

## Theo dõi và hạn mức miễn phí

- **Nhật ký lỗi:** trang Cloudflare > **Workers & Pages** > `giapha` > **Logs**. Xem trực tiếp khi đang thử: `npx wrangler tail`.
- **Lượng dùng:** cũng trong trang của Worker `giapha` (mục **Metrics**), và **Storage & Databases** > **D1** > `giapha`.

### Hạn mức miễn phí

| Tài nguyên | Hạn mức | Một dòng họ vài trăm người dùng khoảng |
| --- | --- | --- |
| Lượt gọi Worker | 100.000 mỗi ngày | vài trăm mỗi ngày |
| CPU mỗi lượt gọi | 10 ms | 1–7 ms (xem rủi ro trong [design.md §13](design.md#13-rủi-ro-và-câu-hỏi-còn-mở) với dòng họ rất lớn) |
| Dòng đọc D1 | 5 triệu mỗi ngày | vài nghìn mỗi lần tải cả cây; ~1 dòng khi dữ liệu không đổi |
| Dòng ghi D1 | 100.000 mỗi ngày | rất ít |
| Dung lượng D1 | 5 GB | dưới 10 MB |
| Dung lượng R2 | 10 GB mỗi tháng | vài MB cho 52 bản sao lưu |

Hạn mức theo ngày tính lại lúc 0 giờ UTC (7 giờ sáng giờ Việt Nam). Số liệu theo bảng giá Cloudflare lúc viết; xem bảng mới nhất trong trang Cloudflare.

## Tên miền riêng (tùy chọn)

Có tên miền riêng (khoảng 10 USD/năm) thì địa chỉ app dễ nhớ hơn, và sau này bật được đăng nhập bằng mã gửi qua email.

1. Thêm tên miền vào Cloudflare (trang Cloudflare > **Add a domain**), làm theo hướng dẫn đổi nameserver ở nơi mua tên miền.
2. Trang Worker `giapha` > **Settings** > **Domains & Routes** > **Add** > **Custom domain**, nhập ví dụ `giapha.honguyen.vn`.
3. Thêm địa chỉ mới vào Google OAuth (mục 4 của [hướng dẫn đăng nhập Google](huong-dan-dang-nhap-google.md)): cả *Authorized JavaScript origins* lẫn *Authorized redirect URIs*.
4. Báo mọi người dùng địa chỉ mới. Địa chỉ `workers.dev` cũ vẫn chạy; người đã đăng nhập ở địa chỉ cũ phải đăng nhập lại ở địa chỉ mới, link lịch nên tạo lại theo địa chỉ mới.

## Gặp lỗi

| Hiện tượng | Cách xử lý |
| --- | --- |
| `npm run deploy` báo "Chưa điền database_id" | Làm bước 3, chép đúng `database_id` vào `wrangler.jsonc` |
| `node` báo `Unknown file extension ".ts"` | Node quá cũ: cài Node.js 22.18 trở lên |
| Wrangler báo chưa đăng nhập hoặc `Authentication error` | `npx wrangler login` |
| Deploy báo không tìm thấy bucket `giapha-backups` | Tạo bucket (bước 3), hoặc xóa mục `r2_buckets` trong `wrangler.jsonc` |
| App báo "Chưa cấu hình đăng nhập (thiếu …)" | Khai báo secret còn thiếu (bước 6) |
| Google báo `redirect_uri_mismatch` hoặc `Access blocked` | Xem mục *Gặp lỗi* trong [hướng dẫn đăng nhập Google](huong-dan-dang-nhap-google.md#gặp-lỗi) |
| Admin gốc đăng nhập xong vẫn bị báo "chưa được mời" | Đã chọn tài khoản Google khác với `ADMIN_EMAIL`, hoặc gõ sai email khi khai báo. Khai báo lại `ADMIN_EMAIL` (bước 6) |
| Trang báo lỗi 1101 hoặc 1102 | Worker gặp lỗi hoặc vượt giới hạn CPU. Xem **Logs** của Worker; với dòng họ rất lớn xem [design.md §13](design.md#13-rủi-ro-và-câu-hỏi-còn-mở) |
| Điện thoại vẫn hiện bản cũ sau khi cập nhật | Bấm **Cập nhật** trong hộp thông báo, hoặc đóng hẳn app rồi mở lại |

## Ngừng dùng

Tải dữ liệu về trước (trang **Cài đặt** > **Tải dữ liệu hiện tại (JSON)**), rồi xóa trong trang Cloudflare hoặc bằng lệnh:

```sh
npx wrangler delete                          # xóa Worker (app)
npx wrangler d1 delete giapha                # xóa database
npx wrangler r2 bucket delete giapha-backups # chỉ xóa được khi bucket đã trống
```
