# Cấu hình đăng nhập Google

App dùng tài khoản Google để đăng nhập. Admin cần tạo một "OAuth client" miễn phí trên Google Cloud, lấy **Client ID** và **Client secret**, rồi khai báo cho app. Làm một lần, mất khoảng 15 phút.

Không cần thẻ thanh toán, không cần tên miền riêng.

> Giao diện Google Cloud thay đổi khá thường xuyên. Nếu tên mục hơi khác hướng dẫn dưới đây, tìm mục có ý nghĩa tương tự.

## 1. Biết trước địa chỉ của app

Google cần biết chính xác địa chỉ app chạy. Có hai địa chỉ:

| Dùng để | Địa chỉ |
| --- | --- |
| Chạy thử trên máy | `http://localhost:5173` |
| Chạy thật trên Cloudflare | `https://giapha.<tên-tài-khoản>.workers.dev` |

`<tên-tài-khoản>` là subdomain `workers.dev` của tài khoản Cloudflare: vào [dash.cloudflare.com](https://dash.cloudflare.com) > **Workers & Pages**, xem ở khung bên phải (dạng `ten-cua-ban.workers.dev`). `giapha` là tên Worker trong `wrangler.jsonc`.

## 2. Tạo project trên Google Cloud

1. Vào [console.cloud.google.com](https://console.cloud.google.com), đăng nhập bằng tài khoản Google của admin.
2. Bấm ô chọn project ở thanh trên cùng > **New project**. Đặt tên, ví dụ `Gia pha`, bấm **Create**, rồi chọn project vừa tạo.

## 3. Màn hình đồng ý (OAuth consent screen)

1. Vào menu ☰ > **APIs & Services** > **OAuth consent screen** (có thể hiện tên mới là **Google Auth Platform**). Bấm **Get started**.
2. **App information**: App name `Gia phả`, User support email chọn email admin. **Next**.
3. **Audience**: chọn **External** (để mọi tài khoản Gmail đăng nhập được). **Next**.
4. **Contact information**: điền email admin. **Next**, đồng ý điều khoản, **Create**.
5. Vào mục **Audience**, ở phần **Publishing status** bấm **Publish app** để chuyển từ *Testing* sang **In production**.
   - Nếu để *Testing*, chỉ những email được thêm vào danh sách *Test users* mới đăng nhập được.
   - App chỉ xin quyền đọc tên, email và ảnh đại diện (quyền cơ bản) nên không cần Google xét duyệt.
   - **Đừng tải logo lên** ở mục Branding: có logo thì Google bắt xét duyệt app trước khi dùng.

## 4. Tạo OAuth client

1. Vào mục **Clients** (hoặc **APIs & Services** > **Credentials** > **Create credentials** > **OAuth client ID**).
2. **Application type**: **Web application**. Name: `Gia phả web`.
3. **Authorized JavaScript origins**, bấm **Add URI** và thêm:
   - `http://localhost:5173`
   - `https://giapha.<tên-tài-khoản>.workers.dev`
4. **Authorized redirect URIs**, thêm:
   - `http://localhost:5173/api/auth/callback/google`
   - `https://giapha.<tên-tài-khoản>.workers.dev/api/auth/callback/google`
5. Bấm **Create**. Google hiện **Client ID** và **Client secret**: chép cả hai lưu lại ngay. **Client secret chỉ hiện một lần**; nếu mất, vào client đó tạo secret mới.

Đổi địa chỉ app sau này (ví dụ khi mua tên miền riêng) thì quay lại đây thêm địa chỉ mới vào hai danh sách trên.

## 5. Khai báo cho app

App cần 4 giá trị:

| Tên | Giá trị |
| --- | --- |
| `GOOGLE_CLIENT_ID` | Client ID ở bước 4 |
| `GOOGLE_CLIENT_SECRET` | Client secret ở bước 4 |
| `BETTER_AUTH_SECRET` | Chuỗi ngẫu nhiên dùng để ký cookie đăng nhập. Tạo bằng lệnh `openssl rand -base64 32` |
| `ADMIN_EMAIL` | Email Google của admin gốc. Người này luôn có quyền admin và mời những người khác |

### Chạy trên máy

```sh
cp .dev.vars.example .dev.vars   # rồi mở .dev.vars điền 4 giá trị
npm run dev
```

`.dev.vars` đã nằm trong `.gitignore`, không bị đưa lên GitHub.

### Chạy thật trên Cloudflare

Mỗi lệnh sẽ hỏi giá trị, dán vào rồi Enter:

```sh
npx wrangler secret put GOOGLE_CLIENT_ID
npx wrangler secret put GOOGLE_CLIENT_SECRET
npx wrangler secret put BETTER_AUTH_SECRET
npx wrangler secret put ADMIN_EMAIL
```

Nên dùng `BETTER_AUTH_SECRET` khác nhau cho máy và cho bản chạy thật. Đổi `BETTER_AUTH_SECRET` thì mọi người bị đăng xuất, phải đăng nhập lại.

Kiểm tra: mở `https://giapha.<tên-tài-khoản>.workers.dev/api/health`, thấy `"ok":true` là đã đủ cấu hình; còn thiếu secret nào thì tên secret đó nằm trong `"missingSecrets"`.

## 6. Đăng nhập lần đầu và mời người xem

1. Mở app, bấm **Đăng nhập bằng Google**, chọn đúng tài khoản `ADMIN_EMAIL`.
2. Vào **Người dùng** trên thanh trên cùng, nhập email Google của từng người cần xem gia phả:
   - **Chỉ xem**: xem phả đồ, ngày giỗ.
   - **Quản trị (sửa được)**: sửa dữ liệu và mời người khác.
3. Báo cho họ địa chỉ app. Họ đăng nhập bằng tài khoản Google có đúng email đã được mời.

Bỏ mời một người thì người đó mất quyền xem ngay, kể cả khi đang mở app.

## Gặp lỗi

| Hiện tượng | Cách xử lý |
| --- | --- |
| Google báo `Error 400: redirect_uri_mismatch` | Địa chỉ ở mục *Authorized redirect URIs* phải khớp từng ký tự: đúng `http`/`https`, đúng cổng `5173`, có `/api/auth/callback/google`, không có dấu `/` ở cuối |
| Google báo `Access blocked` hoặc `access_denied` với người không phải admin | App còn ở chế độ *Testing*: làm lại bước 3.5 (Publish app) |
| App báo "Email Google này chưa được mời" | Email chưa có trong trang **Người dùng**. Lưu ý một người có thể có nhiều tài khoản Google; phải mời đúng email họ dùng |
| App báo "Chưa cấu hình đăng nhập (thiếu …)" | Thiếu giá trị nào thì khai báo giá trị đó (bước 5) |
| Người lớn tuổi không có tài khoản Google | Tạo giúp họ một tài khoản Gmail. Đăng nhập bằng mã gửi qua email cần tên miền riêng (khoảng 10 USD/năm), sẽ làm sau |
