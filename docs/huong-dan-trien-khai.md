# Hướng dẫn triển khai lên Cloudflare

Hướng dẫn này đưa app gia phả lên mạng, chạy trên gói **miễn phí** của Cloudflare (Workers + D1). Xong thì app có địa chỉ dạng `https://giapha.<tên-của-bạn>.workers.dev`, admin đăng nhập bằng tên đăng nhập và mật khẩu rồi tạo tài khoản cho người trong họ.

- Thời gian: khoảng 30 phút cho lần đầu.
- Cần gõ vài lệnh trong cửa sổ dòng lệnh (Terminal trên Mac, PowerShell trên Windows). Mỗi lệnh đều có ghi chú.
- Chi phí: 0 đồng nếu dùng trong hạn mức miễn phí (xem [Hạn mức](#hạn-mức-miễn-phí)). Workers và D1 ở gói miễn phí không tự tính tiền khi vượt hạn mức, chỉ tạm ngừng phục vụ tới hôm sau.

> Giao diện trang Cloudflare thay đổi khá thường xuyên. Nếu tên nút hơi khác hướng dẫn, tìm mục có ý nghĩa tương tự.

## Cần chuẩn bị

| Thứ cần có | Ghi chú |
| --- | --- |
| Máy tính Windows, Mac hoặc Linux | Chỉ dùng để triển khai và cập nhật; app chạy trên Cloudflare |
| [Node.js](https://nodejs.org) 22.18 trở lên | Chọn bản LTS. Kiểm tra: `node --version` |
| [Git](https://git-scm.com) | Kiểm tra: `git --version` |
| Tài khoản Cloudflare | Đăng ký miễn phí tại [dash.cloudflare.com/sign-up](https://dash.cloudflare.com/sign-up) |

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

Ai có link đều thấy địa chỉ này (nhưng phải có tài khoản mới xem được gia phả), nên chọn tên trung tính. `giapha` là tên Worker (mục `name` trong `wrangler.jsonc`).

## 3. Tạo database

```sh
npx wrangler d1 create giapha --location apac
```

`--location apac` đặt database ở châu Á – Thái Bình Dương, gần Việt Nam nên app nhanh hơn. Lệnh in ra một đoạn có dòng:

```
"database_id": "9f1c2b3a-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
```

Mở file `wrangler.jsonc`, thay `00000000-0000-0000-0000-000000000000` bằng đúng mã đó rồi lưu lại.

## 4. Deploy lần đầu

```sh
npm run deploy
```

Lệnh này lần lượt:

1. Kiểm tra `wrangler.jsonc` (còn để `database_id` toàn số 0 thì dừng và báo).
2. Build giao diện và Worker.
3. Tạo các bảng trong database. Wrangler hỏi có tiếp tục không: gõ `y` rồi Enter.
4. Đưa app lên Cloudflare.

Tài khoản chưa có subdomain `workers.dev` thì wrangler hỏi đặt tên (xem bước 2). Cuối cùng wrangler in ra địa chỉ app, ví dụ `https://giapha.ho-nguyen.workers.dev`. Mở địa chỉ đó sẽ thấy trang đăng nhập; chưa đăng nhập được vì chưa khai báo tài khoản admin (bước 5).

## 5. Khai báo 3 secret

Secret là giá trị bí mật lưu trên Cloudflare, không nằm trong mã nguồn. Mỗi lệnh hỏi giá trị, gõ hoặc dán vào rồi Enter:

```sh
npx wrangler secret put ADMIN_USERNAME        # tên đăng nhập của admin gốc, ví dụ: admin
npx wrangler secret put ADMIN_PASSWORD        # mật khẩu của admin gốc
npx wrangler secret put BETTER_AUTH_SECRET    # chuỗi ngẫu nhiên, tạo bằng lệnh bên dưới
```

- **Tên đăng nhập** chỉ gồm chữ cái không dấu, chữ số, dấu chấm và dấu gạch dưới, 3–30 ký tự (không phân biệt chữ hoa, chữ thường).
- **Mật khẩu** nên dài ít nhất 12 ký tự, không dùng lại mật khẩu ở nơi khác: ai có mật khẩu này là có toàn quyền với gia phả. Lệnh dưới đây tạo một mật khẩu ngẫu nhiên; chép lại cẩn thận (ví dụ vào trình quản lý mật khẩu).
- Tạo chuỗi ngẫu nhiên cho `BETTER_AUTH_SECRET` và cho mật khẩu (chạy được trên mọi máy đã cài Node; mỗi lần chạy ra một chuỗi khác):

```sh
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

Khai báo secret có hiệu lực ngay, không cần deploy lại.

## 6. Kiểm tra

Mở `https://giapha.<tên-của-bạn>.workers.dev/api/health`:

```json
{"ok":true,"database":"ok","missingSecrets":[]}
```

| Thấy | Nghĩa là | Cách sửa |
| --- | --- | --- |
| `"ok":true` | Sẵn sàng | Sang bước 7 |
| `"missingSecrets":["…"]` | Còn thiếu secret có tên trong danh sách | Làm lại bước 5 cho secret đó |
| `"database":"not-migrated"` | Chưa tạo bảng | `npm run db:migrate:remote` |

## 7. Đăng nhập lần đầu: admin gốc

1. Mở địa chỉ app, nhập `ADMIN_USERNAME` và `ADMIN_PASSWORD` đã khai báo ở bước 5, bấm **Đăng nhập**. Lần đầu đăng nhập, app tự tạo tài khoản admin gốc.
2. Trang chủ hiện mục **Bắt đầu** với các việc nên làm theo thứ tự:
   - **Cài đặt**: đặt tên dòng họ, chọn mốc âm lịch (miền Bắc hay miền Nam trước năm 1976), quy tắc giỗ.
   - **Thêm thủy tổ** (đời 1), rồi thêm dần vợ/chồng và con cháu từ hồ sơ của từng người hoặc ngay trên phả đồ.
   - **Người dùng**: tạo tài khoản cho người trong họ.

   Sau này mở lại **Cài đặt** và **Người dùng** từ menu ở tên mình, góc trên bên phải.

Admin gốc luôn có quyền admin, không sửa hay xóa được trong trang Người dùng.

- **Đổi mật khẩu (hoặc quên mật khẩu) của admin gốc:** khai báo lại `ADMIN_PASSWORD` bằng lệnh ở bước 5. Mật khẩu mới có hiệu lực ngay, mật khẩu cũ hết dùng được. Mật khẩu này không đổi trong app được.
- **Đổi người làm admin gốc:** khai báo lại `ADMIN_USERNAME` (và `ADMIN_PASSWORD`). Tài khoản admin gốc cũ vẫn nằm trong trang Người dùng với quyền Quản trị nhưng không đăng nhập được nữa cho tới khi được **Đặt lại mật khẩu** (hoặc xóa nếu không cần).

## 8. Tạo tài khoản cho người trong họ

1. Vào **Người dùng** > **Tạo tài khoản**:
   - **Tên đăng nhập**: chữ không dấu, số, dấu chấm hoặc gạch dưới, ví dụ `chu.ba`, `co_tu`, `anh.hai2`.
   - **Tên hiển thị** (không bắt buộc): tên hiện trên app, ví dụ *Chú Ba*.
   - **Mật khẩu ban đầu**: app tạo sẵn một mật khẩu ngẫu nhiên dễ đọc (bấm **Tạo ngẫu nhiên** để đổi), hoặc tự gõ, ít nhất 8 ký tự.
   - **Quyền**: **Chỉ xem** (xem phả đồ, hồ sơ, ngày giỗ, tạo link lịch của riêng mình) hoặc **Quản trị (sửa được)** (sửa dữ liệu và quản lý tài khoản).
2. Bấm **Tạo tài khoản**. App hiện tên đăng nhập và mật khẩu một lần: gửi riêng cho người đó kèm địa chỉ app (Zalo, tin nhắn, gọi điện…). Họ tự đổi mật khẩu ở trang **Tài khoản** (bấm vào tên mình ở góc trên, chọn **Tài khoản**).
3. Ai quên mật khẩu: vào **Người dùng** > **Đặt lại mật khẩu** ở dòng của người đó, gửi họ mật khẩu mới. Người đó bị đăng xuất khỏi mọi máy.
4. Hướng dẫn họ cài app lên điện thoại để mở nhanh như ứng dụng và xem được khi mất mạng:
   - **Android (Chrome):** menu ⋮ > **Cài đặt ứng dụng** (hoặc **Thêm vào màn hình chính**).
   - **iPhone (Safari):** nút Chia sẻ > **Thêm vào MH chính**.
5. Ai muốn ngày giỗ hiện trong lịch điện thoại: vào **Ngày giỗ** > **Tạo link lịch của tôi** > **Thêm vào Google Calendar** hoặc **Mở bằng ứng dụng lịch**.

## Cập nhật phiên bản mới

```sh
git pull
npm ci
npm run deploy
```

`npm run deploy` tự tạo các bảng mới nếu bản mới có thay đổi database. Người đang mở app sẽ thấy hộp **Đã có phiên bản mới của app**, bấm **Cập nhật** là xong; app không tự tải lại để khỏi mất phần đang nhập dở.

### Nâng cấp từ bản đăng nhập bằng Google

Bản trước đăng nhập bằng Google và mời người xem bằng email. Từ bản này đăng nhập bằng tên đăng nhập và mật khẩu. Dữ liệu gia phả, cài đặt và nhật ký thay đổi giữ nguyên; danh sách email được mời, tài khoản Google và link lịch ngày giỗ bị xóa (mọi người bị đăng xuất). Trước khi cập nhật, ghi lại danh sách người được mời ở trang **Người dùng** để tạo lại tài khoản.

1. Khai báo 2 secret mới `ADMIN_USERNAME`, `ADMIN_PASSWORD` (bước 5) trước khi deploy, để đăng nhập được ngay.
2. `git pull`, `npm ci`, `npm run deploy` như trên.
3. Xóa các secret cũ không còn dùng:

   ```sh
   npx wrangler secret delete ADMIN_EMAIL
   npx wrangler secret delete GOOGLE_CLIENT_ID
   npx wrangler secret delete GOOGLE_CLIENT_SECRET
   ```

4. Đăng nhập bằng tài khoản admin gốc, tạo lại tài khoản cho từng người (bước 8). Ai từng tạo link lịch thì tạo lại link mới và đăng ký lại trong ứng dụng lịch.
5. OAuth client trong Google Cloud Console không còn dùng, có thể xóa.

Muốn thử trước trên máy: `npm run dev` (http://localhost:5173), hoặc `npm run preview` (http://localhost:4173) để thử cả phần cài app và xem khi mất mạng. Xem [README](../README.md#chạy-trên-máy).

## Lỡ sửa, xóa nhầm

Trong vòng 7 ngày có thể đưa cả database về một thời điểm trước bằng D1 Time Travel: xem [README, mục Lỡ sửa, xóa nhầm](../README.md#lỡ-sửa-xóa-nhầm).

## Theo dõi và hạn mức miễn phí

- **Nhật ký lỗi:** trang Cloudflare > **Workers & Pages** > `giapha` > **Logs**. Xem trực tiếp khi đang thử: `npx wrangler tail`.
- **Lượng dùng:** cũng trong trang của Worker `giapha` (mục **Metrics**), và **Storage & Databases** > **D1** > `giapha`.

### Hạn mức miễn phí

| Tài nguyên | Hạn mức | Một dòng họ vài trăm người dùng khoảng |
| --- | --- | --- |
| Lượt gọi Worker | 100.000 mỗi ngày | vài trăm mỗi ngày |
| CPU mỗi lượt gọi | 10 ms | 1–7 ms; riêng lượt đăng nhập, đổi mật khẩu khoảng 7–14 ms vì phải băm mật khẩu, hiếm nên không đáng ngại (xem rủi ro trong [design.md §13](design.md#13-rủi-ro-và-câu-hỏi-còn-mở) với dòng họ rất lớn) |
| Dòng đọc D1 | 5 triệu mỗi ngày | vài nghìn mỗi lần tải cả cây; ~1 dòng khi dữ liệu không đổi |
| Dòng ghi D1 | 100.000 mỗi ngày | rất ít |
| Dung lượng D1 | 5 GB | dưới 10 MB |

Hạn mức theo ngày tính lại lúc 0 giờ UTC (7 giờ sáng giờ Việt Nam). Số liệu theo bảng giá Cloudflare lúc viết; xem bảng mới nhất trong trang Cloudflare.

## Tên miền riêng (tùy chọn)

Có tên miền riêng (khoảng 10 USD/năm) thì địa chỉ app dễ nhớ hơn.

1. Thêm tên miền vào Cloudflare (trang Cloudflare > **Add a domain**), làm theo hướng dẫn đổi nameserver ở nơi mua tên miền.
2. Trang Worker `giapha` > **Settings** > **Domains & Routes** > **Add** > **Custom domain**, nhập ví dụ `giapha.honguyen.vn`.
3. Báo mọi người dùng địa chỉ mới. Địa chỉ `workers.dev` cũ vẫn chạy; người đã đăng nhập ở địa chỉ cũ phải đăng nhập lại ở địa chỉ mới, link lịch nên tạo lại theo địa chỉ mới.

## Gặp lỗi

| Hiện tượng | Cách xử lý |
| --- | --- |
| `npm run deploy` báo "Chưa điền database_id" | Làm bước 3, chép đúng `database_id` vào `wrangler.jsonc` |
| `node` báo `Unknown file extension ".ts"` | Node quá cũ: cài Node.js 22.18 trở lên |
| Wrangler báo chưa đăng nhập hoặc `Authentication error` | `npx wrangler login` |
| App báo "Chưa cấu hình đăng nhập (thiếu …)" | Khai báo secret còn thiếu (bước 5) |
| Admin gốc báo "Sai tên đăng nhập hoặc mật khẩu" | Gõ sai, hoặc khai báo secret có thừa khoảng trắng. Khai báo lại `ADMIN_PASSWORD` (bước 5) rồi đăng nhập bằng mật khẩu mới |
| Người dùng quên mật khẩu | Admin vào **Người dùng** > **Đặt lại mật khẩu** |
| "Thử đăng nhập quá nhiều lần" | Mỗi địa chỉ IP được thử 10 lần, sau đó chờ 5 phút (chống dò mật khẩu). Nhiều người dùng chung một mạng Wi-Fi tính chung một địa chỉ IP |
| Trang báo lỗi 1101 hoặc 1102 | Worker gặp lỗi hoặc vượt giới hạn CPU. Xem **Logs** của Worker; với dòng họ rất lớn xem [design.md §13](design.md#13-rủi-ro-và-câu-hỏi-còn-mở) |
| Điện thoại vẫn hiện bản cũ sau khi cập nhật | Bấm **Cập nhật** trong hộp thông báo, hoặc đóng hẳn app rồi mở lại |

## Ngừng dùng

Muốn giữ lại dữ liệu thì tải về máy trước: trang **Cài đặt** > **Tải dữ liệu (JSON)**, hoặc tải cả database bằng lệnh:

```sh
npx wrangler d1 export giapha --remote --output giapha.sql
```

Rồi xóa trong trang Cloudflare hoặc bằng lệnh:

```sh
npx wrangler delete            # xóa Worker (app)
npx wrangler d1 delete giapha  # xóa database
```
