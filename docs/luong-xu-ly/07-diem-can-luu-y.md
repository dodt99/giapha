# 7. Điểm cần lưu ý

[← Mục lục](README.md)

Những chỗ phát hiện khi đọc code để viết tài liệu này. Mục 1–7 **chưa sửa**, ghi lại để bạn quyết định; những lỗi đã sửa nằm ở cuối trang.

- *Đã chạy thử*: đã tái hiện được bằng test tạm hoặc trên app thật.
- *Đọc từ code*: suy ra từ code, chưa dựng lại tình huống.

## Nên cân nhắc

### 1. Đổi `ADMIN_PASSWORD` không đăng xuất các máy đang đăng nhập

*Đã chạy thử.* Sau khi đổi secret, mật khẩu cũ không đăng nhập mới được, nhưng máy đang đăng nhập sẵn vẫn vào được **với quyền admin**, tới khi phiên hết hạn (30 ngày, tự gia hạn khi còn dùng). Đổi `ADMIN_USERNAME` cũng vậy: tài khoản cũ mất vai "admin gốc" nhưng vẫn là admin.

Đáng lo khi đổi mật khẩu vì nghi bị lộ. Lúc đó cần đăng xuất tất cả mọi người bằng cách đổi thêm secret ký cookie:

```sh
npx wrangler secret put BETTER_AUTH_SECRET
```

Nếu đã đổi `ADMIN_USERNAME`, vào trang Người dùng để hạ quyền hoặc xóa tài khoản admin cũ.

### 2. Hai admin cùng sửa: người lưu sau ghi đè

*Đọc từ code.* Form sửa người và trang Cài đặt gửi lại **mọi** trường. Hai admin cùng mở hồ sơ một người, một người sửa ngày mất, người kia sửa ghi chú: ai lưu sau thì trường của người lưu trước quay về giá trị cũ, không có cảnh báo. Nhật ký vẫn giữ cả hai bản.

Tương tự, các ràng buộc ở [mục 4.5](04-sua-du-lieu.md#45-các-ràng-buộc) được kiểm tra **trước** khi ghi. Hai người bấm lưu cùng một lúc có thể cùng lọt qua, ví dụ tạo hai cặp cha mẹ ruột. Rất hiếm khi chỉ có một, hai người nhập liệu.

### 3. Thêm mẹ cho một người con là thêm cho cả nhóm "chưa rõ mẹ"

*Đã chạy thử.* Ông A có hai con chưa rõ mẹ. Mở hồ sơ người con thứ nhất, bấm **Thêm mẹ**, nhập bà B: người con thứ hai cũng thành con bà B.

Thường thì đúng ý, vì anh chị em hay cùng mẹ. Nhưng form không nói trước điều này. Nếu các con khác mẹ thì sẽ sai mà không ai để ý.

Ngược lại, nếu bà B **đã** là vợ ông A thì chỉ chuyển riêng người con đang mở.

## Nên biết

### 4. Cặp chỉ có một người vẫn nhận được thứ tự hôn nhân

*Đã chạy thử qua API.* Thiết kế nói cặp này không có thứ tự, và app không tự đánh số. Nhưng nếu tự gõ số trong hộp "Sửa quan hệ vợ chồng" thì vẫn lưu. Ảnh hưởng nhỏ: chỉ đổi vị trí của cặp trong danh sách, và số đó được dùng khi sau này điền người thứ hai.

### 5. Khôi phục database thì phải tăng `data_version`

Sau khi dùng D1 Time Travel, số phiên bản lùi lại theo. Các máy có thể tưởng bản cũ của mình là mới nhất. Bắt buộc chạy thêm lệnh tăng số phiên bản trong [README](../../README.md#lỡ-sửa-xóa-nhầm).

### 6. Có sẵn nhưng giao diện chưa dùng

- `GET /api/audit`: nhật ký thay đổi, chưa có trang xem.
- `POST /api/unions` và `POST /api/unions/:id/children`: giao diện dùng `/api/relatives` thay thế.

### 7. Chữ đã cũ trong code và tài liệu

- [vite.config.ts](../../vite.config.ts): một chú thích còn nhắc "đăng nhập Google".
- [design.md](../design.md): đầu file ghi "chưa triển khai"; mục 10 và 11 nhắc test Playwright trong `tests/e2e/`, thư mục này chưa có.

## Đã nghi ngờ nhưng kiểm tra thấy đúng

- Gửi `PATCH` chỉ với một trường **không** làm mất các trường khác của người hay cặp hôn nhân.
- Mở app khi mất mạng mà chưa có bản lưu thì hiện thông báo lỗi và nút **Thử lại**, không quay vòng chờ mãi.
- Bị chặn vì thử đăng nhập quá nhiều: bấm thử tiếp không kéo dài thời gian chờ.

## Đã sửa

- Trang Ngày giỗ ghi "Vợ cả" dù chỉ có một vợ, khi người chồng có thêm nhóm con chưa rõ mẹ.
- Link lịch của một chi trả ngày giỗ của cả họ sau khi người đứng đầu chi bị xóa. Nay link trả 404, còn trang Ngày giỗ báo rõ là không tìm thấy người đó.
- Khung thông báo của app chặn bấm các nút nằm cùng dải ở cuối màn hình.
