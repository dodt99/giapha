# 6. Ngày giỗ và âm lịch

[← Mục lục](README.md)

## 6.1. Ngày tháng "linh hoạt"

Ngày sinh, ngày mất, ngày cưới đều lưu dạng `FlexDate` ([flexdate.ts](../../src/shared/flexdate.ts)): giữ đúng những gì sổ sách ghi, thiếu phần nào để thiếu phần đó.

| Gia phả ghi | Lưu |
| --- | --- |
| Mất 12/3 âm lịch, không rõ năm | `{ cal: "lunar", m: 3, d: 12 }` |
| Sinh khoảng 1850 | `{ cal: "solar", y: 1850, qual: "about" }` |
| Mất mùng 5 tháng 2 nhuận năm 1947 | `{ cal: "lunar", y: 1947, m: 2, d: 5, leap: true }` |

Database lưu ngày **gốc**. Ngày quy đổi sang lịch kia chỉ tính lúc hiển thị, và chỉ khi đủ ngày, tháng, năm.

## 6.2. Đổi âm – dương

Code trong [src/shared/lunar](../../src/shared/lunar), theo thuật toán của Hồ Ngọc Đức: tính ngày trăng non và vị trí mặt trời để biết tháng nào bắt đầu ngày nào, năm nào nhuận tháng nào. Kết quả mỗi năm được nhớ lại, nên tính cho hàng nghìn người không tốn thêm.

- Hỗ trợ năm 1800–2199. Ngoài khoảng này thì không quy đổi, chỉ hiện ngày gốc.
- **Mốc âm lịch:** trước 1968 tính theo giờ Bắc Kinh, từ 1968 theo giờ Hà Nội. Miền Nam dùng lịch cũ đến hết 1975, nên trang Cài đặt cho chọn mốc 1976. Mốc này chỉ làm lệch vài ngày trong khoảng 1968–1975, ví dụ Tết Mậu Thân.

## 6.3. Từ ngày mất đến ngày giỗ

Code: [gio.ts](../../src/shared/gio.ts).

```mermaid
flowchart TD
  D["Ngày mất"] --> Q{"Ghi theo lịch nào?"}
  Q -- "âm" --> A{"Có ngày và tháng?"}
  Q -- "dương" --> B{"Có đủ ngày, tháng, năm?"}
  A -- "không" --> X["Không tính được giỗ"]
  B -- "không" --> X
  A -- "có" --> N["Ngày neo: ngày và tháng âm"]
  B -- "có" --> C["Đổi sang âm lịch"] --> N
  N --> Y["Với mỗi năm âm lịch: áp quy tắc tháng nhuận, ngày 30"]
  Y --> G["Ngày giỗ dương lịch. Tiên thường là hôm trước"]
```

Ngày mất dương lịch thiếu năm thì **không** tính được, vì cùng ngày 15/8 dương nhưng mỗi năm rơi vào một ngày âm khác.

Hai trường hợp phải theo quy tắc, chọn trong Cài đặt:

| Trường hợp | Mặc định | Lựa chọn khác |
| --- | --- | --- |
| Mất vào tháng nhuận | Giỗ vào tháng thường cùng số | Năm nào có đúng tháng nhuận đó thì giỗ vào tháng nhuận |
| Mất ngày 30, năm nay tháng chỉ có 29 ngày | Giỗ ngày 29 | Giỗ mùng 1 tháng sau |

Ví dụ: mất 30/12 âm. Năm nào tháng Chạp chỉ có 29 ngày thì giỗ vào 29 tháng Chạp (mặc định) hoặc mùng 1 Tết.

Không có giỗ trong chính năm mất. Biết năm mất thì app ghi thêm "giỗ đầu" (năm sau), "giỗ hết" (năm thứ hai), rồi "năm thứ 3", "năm thứ 4"…

## 6.4. Danh sách giỗ

`gioEntriesBetween()` trong [gio-list.ts](../../src/shared/gio-list.ts) trả mọi lần giỗ trong một khoảng ngày. Trang chủ, trang Ngày giỗ và lịch iCal đều gọi hàm này.

1. Bỏ qua người **Còn sống**. Tình trạng "Không rõ" mà có ngày mất thì vẫn tính.
2. Tính các lần giỗ trong khoảng.
3. Ghi thêm đời, và với dâu/rể thì ghi "Vợ của Nguyễn Văn A" (từ hai vợ trở lên mới ghi "Vợ cả", "Vợ hai").
4. Xếp theo ngày, rồi theo đời, rồi theo tên.

**Lọc theo chi** (`branchMembers()`): người đứng đầu, con cháu ruột và nuôi, cùng vợ/chồng của tất cả. Con riêng của vợ/chồng không tính.

### Trang Ngày giỗ

[GioPage.tsx](../../src/client/pages/GioPage.tsx) lưu lựa chọn trong địa chỉ trang nên gửi link được: `?xem=90`, `?xem=thang&thang=2027-03`, `?chi=<id>`.

Cuối trang có danh sách người đã mất nhưng thiếu ngày hoặc tháng mất, để biết còn phải hỏi thêm về ai.

"Hôm nay" trên trang web lấy theo giờ của máy đang xem; trong lịch iCal lấy theo giờ Việt Nam.

## 6.5. Link lịch iCal

Mỗi tài khoản có một link riêng dạng `/cal/<32 ký tự>.ics` để thêm vào Google Calendar hoặc lịch iPhone. Ứng dụng lịch không đăng nhập được, nên **chuỗi 32 ký tự chính là chìa khóa**: ai có link thì xem được tên và ngày giỗ.

```mermaid
sequenceDiagram
  participant L as Ứng dụng lịch
  participant W as Worker
  participant D as D1
  L->>W: GET /cal/token.ics
  W->>D: Token này của ai? Tài khoản còn không?
  alt Không còn
    W-->>L: 404
  else Còn
    W->>D: Đọc data_version
    alt Dữ liệu và khoảng ngày chưa đổi
      W-->>L: 304
    else Có thay đổi
      W->>D: Đọc gia phả, bỏ ghi chú và nơi an táng
      W->>W: Tính ngày giỗ, ghi file .ics
      W-->>L: 200
    end
  end
```

Bước 304 chỉ có khi ứng dụng lịch gửi lại ETag của lần trước. Không gửi thì luôn nhận cả file.

| Việc | Xử lý |
| --- | --- |
| Khoảng ngày | Từ đầu tháng trước đến hết tháng này năm sau. Khoảng này tự trượt theo thời gian |
| Nhắc | 9 giờ sáng, trước 7 ngày và trước 1 ngày |
| Tải lại | App đề nghị 12 giờ một lần. Ứng dụng lịch có thể làm theo hoặc không |
| Chỉ một chi | Thêm `?chi=<id>`. Người đứng đầu chi không còn trong gia phả thì trả 404 |
| Đổi link | Tạo chuỗi mới, link cũ hỏng ngay |
| Tắt link, xóa tài khoản | Link trả 404 |

Mỗi sự kiện có mã cố định theo người và năm âm lịch. Sửa ngày mất thì ứng dụng lịch **dời** sự kiện cũ, không tạo thêm bản thứ hai.

Code: [routes/calendar.ts](../../src/worker/routes/calendar.ts) (xác thực, 304), [services/calendar.ts](../../src/worker/services/calendar.ts) (nội dung), [ical.ts](../../src/worker/ical.ts) (định dạng file).

Tiếp theo: [7. Điểm cần lưu ý](07-diem-can-luu-y.md)
