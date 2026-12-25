# Các luồng xử lý chính

Bộ tài liệu này mô tả **code đang chạy như thế nào**, theo từng luồng từ lúc bấm nút đến lúc dữ liệu nằm trong database và quay lại màn hình. Nội dung viết theo code tại commit `9e40e5c` (25/12/2026).

Khác với các tài liệu còn lại:

- [design.md](../design.md) giải thích *vì sao* chọn cách làm này (bản thiết kế, viết trước khi có code).
- [huong-dan-trien-khai.md](../huong-dan-trien-khai.md) hướng dẫn *đưa app lên mạng*.

## Nắm nhanh trong 1 phút

1. **App tải cả gia phả một lần** (`GET /api/tree`) rồi tự tính mọi thứ trên máy: đời thứ mấy, nhãn "Vợ cả", ngày giỗ, tìm kiếm, phả đồ. Những thứ này không lưu trong database.
2. **Máy chủ lo phần cần tin cậy:** kiểm tra đăng nhập và quyền, kiểm tra ràng buộc (không tạo vòng lặp cha – con…), ghi dữ liệu và nhật ký. Ngoài ra nó tạo file lịch iCal, vì ứng dụng lịch không tự tính được.
3. **Mọi lần ghi gia phả đi qua một hàm duy nhất**, `commit()`. Hàm này ghi dữ liệu, ghi nhật ký và tăng `data_version` thêm 1, tất cả trong một transaction.
4. **`data_version` là "số phiên bản" của cả gia phả.** App gửi số đang có lên hỏi; chưa có gì mới thì máy chủ chỉ trả lời 304, không gửi lại dữ liệu.
5. **Ghi xong, máy chủ trả về đúng những dòng đã đổi** (`changes`); app vá vào bản đang có, không tải lại cả cây.
6. **Bản đã tải được lưu trên máy** (IndexedDB) nên mất mạng vẫn xem được, nhưng không sửa được.

```mermaid
flowchart LR
  subgraph May["Máy người dùng"]
    UI["Các trang React"]
    IDX["Chỉ mục: đời, quan hệ, ngày giỗ"]
    RQ["Bản gia phả trong bộ nhớ (React Query)"]
    IDB[("IndexedDB")]
  end
  subgraph CF["Cloudflare"]
    W["Worker (Hono)"]
    DB[("D1")]
  end
  LICH["Google Calendar, lịch iPhone"]
  RQ --> IDX --> UI
  RQ <--> IDB
  RQ -- "GET /api/tree" --> W
  UI -- "POST, PATCH, DELETE /api/…" --> W
  W <--> DB
  LICH -- "GET /cal/token.ics" --> W
```

## Mục lục

| File | Trả lời câu hỏi |
| --- | --- |
| [01-tong-quan.md](01-tong-quan.md) | Một request đi qua những bước nào? Dữ liệu được lưu ra sao? App khởi động thế nào? |
| [02-dang-nhap-phan-quyen.md](02-dang-nhap-phan-quyen.md) | Đăng nhập, admin gốc, quyền xem/sửa, đổi và đặt lại mật khẩu, quản lý tài khoản |
| [03-tai-du-lieu-offline.md](03-tai-du-lieu-offline.md) | App lấy dữ liệu khi nào, tính đời ra sao, mất mạng thì sao, cập nhật phiên bản app |
| [04-sua-du-lieu.md](04-sua-du-lieu.md) | Thêm, sửa, xóa người và quan hệ: kiểm tra gì, ghi gì, màn hình cập nhật thế nào |
| [05-pha-do.md](05-pha-do.md) | Từ dữ liệu đến hình vẽ phả đồ, thu gọn nhánh, tìm và nhảy tới một người |
| [06-ngay-gio-am-lich.md](06-ngay-gio-am-lich.md) | Đổi âm – dương, tính ngày giỗ, trang Ngày giỗ, link lịch iCal |
| [07-diem-can-luu-y.md](07-diem-can-luu-y.md) | Những chỗ code chạy khác mong đợi hoặc dễ hiểu nhầm, phát hiện khi viết tài liệu này |

Đọc lần đầu thì nên đi theo thứ tự 01 → 03 → 04. Ba phần này là xương sống; các phần còn lại đọc riêng được.

## Muốn sửa chỗ này thì mở file nào

| Việc | File chính |
| --- | --- |
| Thêm một trường cho người | [schema.ts](../../src/worker/db/schema.ts), [types.ts](../../src/shared/types.ts), [api.ts](../../src/shared/api.ts), [person-draft.ts](../../src/client/person-draft.ts), [PersonFields.tsx](../../src/client/components/PersonFields.tsx), [PersonPage.tsx](../../src/client/pages/PersonPage.tsx) |
| Đổi luật khi thêm vợ/chồng, con, cha mẹ | [services/relatives.ts](../../src/worker/services/relatives.ts), [services/unions.ts](../../src/worker/services/unions.ts) |
| Đổi cách tính đời | [generation.ts](../../src/shared/generation.ts) |
| Đổi nhãn quan hệ ("Vợ cả", "Mẹ kế"…) | [tree-index.ts](../../src/shared/tree-index.ts) |
| Đổi quy tắc ngày giỗ | [gio.ts](../../src/shared/gio.ts) |
| Đổi nội dung, giờ nhắc của lịch iCal | [services/calendar.ts](../../src/worker/services/calendar.ts) (nhớ tăng `FEED_FORMAT` trong [routes/calendar.ts](../../src/worker/routes/calendar.ts)) |
| Đổi cách vẽ phả đồ | [chart/model.ts](../../src/client/chart/model.ts) (vẽ ai), [chart/layout.ts](../../src/client/chart/layout.ts) (đặt ở đâu), [chart/ChartView.tsx](../../src/client/chart/ChartView.tsx) (hiện ra sao) |
| Đổi thời hạn phiên, giới hạn thử đăng nhập | [auth/better-auth.ts](../../src/worker/auth/better-auth.ts) |

## Thuật ngữ

| Từ | Trong code | Nghĩa |
| --- | --- | --- |
| Cặp hôn nhân | `union` | Một cặp vợ chồng, hoặc một cặp cha mẹ. Con gắn vào **cặp**, không gắn vào từng người |
| Cặp chỉ có một người | `union` có `partner2Id = null` | Biết con là của ai nhưng chưa rõ mẹ (hoặc cha) |
| Thứ tự hôn nhân | `partner1Rank`, `partner2Rank` | Cuộc hôn nhân thứ mấy của mỗi bên; 1 là vợ/chồng cả |
| Loại con | `kind` | `biological` con ruột, `adopted` con nuôi, `step` con riêng của vợ/chồng |
| Thủy tổ | `settings.rootPersonId` | Gốc của phả đồ, đời 1 |
| Con cháu trong họ | `descendants` | Con cháu ruột và nuôi của thủy tổ, tính cả con trai lẫn con gái |
| Chi | `branchHeadId`, `?chi=` | Một người cùng con cháu và vợ/chồng của họ |
| Ngày linh hoạt | `FlexDate` | Ngày âm hoặc dương, được phép thiếu ngày/tháng/năm |
| Ngày neo giỗ | `GioAnchor` | Ngày và tháng âm của ngày mất, dùng để tính giỗ mỗi năm |
| Tiên thường | `tienThuong` | Hôm trước ngày giỗ |
| Admin gốc | `owner` | Tài khoản khai báo bằng secret `ADMIN_USERNAME`, luôn có quyền quản trị |
