# 2. Đăng nhập và phân quyền

[← Mục lục](README.md)

Phần kiểm tra mật khẩu và phiên dùng thư viện **Better Auth**; app bọc bên ngoài để giới hạn và dịch lỗi sang tiếng Việt. File chính: [auth/better-auth.ts](../../src/worker/auth/better-auth.ts).

Chỉ ba đường dẫn của thư viện được mở: đăng nhập, đăng xuất, đổi mật khẩu. Các đường dẫn khác (tự đăng ký, đăng nhập bằng email…) trả 404.

## 2.1. Đăng nhập

```mermaid
sequenceDiagram
  actor N as Người dùng
  participant A as App
  participant W as Worker
  participant D as D1
  N->>A: Nhập tên và mật khẩu
  A->>W: POST /api/auth/sign-in/username
  W->>D: IP này đã thử mấy lần?
  alt Quá 10 lần
    W-->>A: 429 "Thử đăng nhập quá nhiều lần…"
  else Còn lượt
    opt Tên trùng ADMIN_USERNAME
      W->>D: Tạo hoặc sửa lại tài khoản admin gốc
    end
    W->>D: Lấy mật khẩu đã băm
    W->>W: So mật khẩu
    W->>D: Tạo phiên
    W-->>A: 200 kèm cookie phiên
    A->>W: GET /api/me
    W-->>A: Tên, quyền
    A->>N: Hiện đúng trang đang mở
  end
```

Vài điều đáng biết:

- **Tên đăng nhập** không phân biệt hoa thường, luôn lưu chữ thường.
- **Sai tên hay sai mật khẩu** đều báo cùng một câu, để người lạ không dò được tên nào có thật.
- **Mật khẩu** băm bằng PBKDF2-SHA256, 50.000 vòng ([password.ts](../../src/worker/auth/password.ts)). Con số này chọn để vừa giới hạn khoảng 10 ms CPU của gói miễn phí. Số vòng ghi trong từng chuỗi băm, nên sau này tăng lên thì mật khẩu cũ vẫn dùng được.
- **Mật khẩu có dấu tiếng Việt** được chuẩn hóa trước khi so, vì các bàn phím gõ cùng một chữ theo hai cách khác nhau.
- **Phiên** kéo dài 30 ngày và tự gia hạn khi còn dùng. Cookie là HttpOnly nên JavaScript không đọc được.

### Giới hạn thử đăng nhập

Mỗi địa chỉ IP có 10 lượt. Cách đếm:

- **Mọi** lần đăng nhập đều tính, kể cả đăng nhập đúng.
- Bộ đếm về 0 khi đã 5 phút trôi qua kể từ lần thử cuối cùng còn được xử lý.
- Khi đang bị chặn, bấm thử tiếp **không** làm thời gian chờ dài thêm.

Cả nhà dùng chung một wifi thì chung một IP, nên chung 10 lượt này.

## 2.2. Admin gốc

Tài khoản này khai báo bằng hai secret `ADMIN_USERNAME` và `ADMIN_PASSWORD`, không tạo trong app. Nhờ vậy luôn có một người vào được, kể cả khi database trống hoặc quên mật khẩu.

- Lần đầu đăng nhập, `ensureOwnerAccount()` tạo dòng tài khoản trong D1. Cột mật khẩu **không** chứa chuỗi băm mà chứa dấu hiệu `admin-password-secret:<tên>`.
- Gặp dấu hiệu này, `verifyPassword()` so mật khẩu với secret `ADMIN_PASSWORD`. Đổi secret là đổi được mật khẩu.
- Quyền của admin gốc tính theo tên (`isOwner()`), không theo cột `role`, nên không ai hạ quyền được trong app.
- Không đổi mật khẩu, đổi quyền hay xóa admin gốc trong app được; các lệnh đó trả 400.

Đổi secret **không** đăng xuất các máy đang đăng nhập. Xem [mục 1 trong Điểm cần lưu ý](07-diem-can-luu-y.md#1-đổi-admin_password-không-đăng-xuất-các-máy-đang-đăng-nhập).

## 2.3. Mỗi request được kiểm tra quyền thế nào

Hai lớp trong [middleware.ts](../../src/worker/auth/middleware.ts):

1. `authenticate`: đọc cookie, tra phiên và tài khoản **trong D1**, xác định quyền. Không có thì 401.
2. `requireAdmin`: quyền không phải `admin` thì 403.

Phiên được đọc lại từ D1 ở mỗi request, không lưu tạm trong cookie. Tốn thêm lượt đọc, đổi lại các thay đổi về tài khoản có hiệu lực ngay.

| | Người xem (`viewer`) | Quản trị (`admin`) |
| --- | --- | --- |
| Xem gia phả, phả đồ, ngày giỗ | Có | Có |
| Tạo link lịch cho mình | Có | Có |
| Đổi mật khẩu của mình | Có | Có (trừ admin gốc) |
| Thêm, sửa, xóa người và quan hệ | Không | Có |
| Cài đặt, tải dữ liệu JSON | Không | Có |
| Quản lý tài khoản | Không | Có |

Người xem đọc được **toàn bộ** thông tin gia phả, kể cả ghi chú và ngày sinh của người còn sống. Không có mức quyền "xem một phần".

## 2.4. Quản lý tài khoản

Trang [UsersPage.tsx](../../src/client/pages/UsersPage.tsx), xử lý ở [services/users.ts](../../src/worker/services/users.ts).

| Thao tác | Điều gì xảy ra | Người đang đăng nhập bị ảnh hưởng |
| --- | --- | --- |
| Tạo tài khoản | Ghi tài khoản và mật khẩu đã băm. App hiện mật khẩu một lần để admin chép gửi đi | – |
| Đổi quyền, đổi tên | Sửa một dòng | Có hiệu lực ngay từ request kế tiếp |
| Đặt lại mật khẩu | Xóa mọi phiên của người đó, thay mật khẩu | Bị đăng xuất khỏi mọi máy |
| Xóa tài khoản | Xóa phiên, mật khẩu, tài khoản và link lịch | Bị đăng xuất, lịch trên điện thoại ngừng cập nhật |

Admin không tự đổi quyền, tự xóa hay tự "đặt lại mật khẩu" cho chính mình được. Nhờ vậy không ai lỡ tay tự khóa mình ra ngoài.

Mọi thao tác đều vào nhật ký, nhưng mật khẩu thì không; đặt lại mật khẩu chỉ ghi `{ passwordReset: true }`. Các thao tác này không tăng `data_version` vì không đổi dữ liệu gia phả.

## 2.5. Tự đổi mật khẩu

Trang **Tài khoản** gửi `POST /api/auth/change-password` kèm mật khẩu cũ. Đổi xong, máy đang dùng vẫn đăng nhập, các máy khác bị đăng xuất (`revokeOtherSessions`). Lệnh này giới hạn 3 lần mỗi 10 giây, theo mặc định của thư viện.

## 2.6. Đăng xuất và hết phiên

**Đăng xuất** (`signOut()` trong [auth.ts](../../src/client/auth.ts)): máy chủ xóa phiên → app đặt "chưa đăng nhập" và bỏ dữ liệu trong bộ nhớ → bản lưu trong IndexedDB cũng bị xóa. Lệnh này cần có mạng.

**Hết phiên hoặc bị xóa tài khoản giữa chừng:** bất kỳ lệnh nào nhận 401 hoặc 403 đều khiến app hỏi lại `/api/me` (`recheckLogin()` trong `main.tsx`).

- Không còn đăng nhập: hiện trang đăng nhập và xóa bản lưu trên máy.
- Chỉ bị hạ quyền: các nút sửa biến mất.

Máy đang mất mạng thì chưa biết tài khoản đã bị xóa, nên vẫn xem được bản lưu cho tới khi có mạng lại.

Tiếp theo: [3. Tải dữ liệu và xem khi mất mạng](03-tai-du-lieu-offline.md)
