# 5. Phả đồ

[← Mục lục](README.md)

Có hai cách xem, dùng chung phần vẽ:

| Trang | Gốc | File |
| --- | --- | --- |
| `/pha-do` | Thủy tổ, đi xuống mọi con cháu | [TreePage.tsx](../../src/client/pages/TreePage.tsx) |
| `/pha-do/:id` | Một người bất kỳ: tổ tiên phía trên, con cháu phía dưới | [AroundPage.tsx](../../src/client/pages/AroundPage.tsx) |

## 5.1. Ba bước từ dữ liệu đến hình

```mermaid
flowchart LR
  I["index (chỉ mục gia phả)"] --> M["model.ts: vẽ những ô nào, ô nào nối ô nào"]
  M --> L["layout.ts: mỗi ô nằm ở tọa độ nào"]
  V["Trạng thái mở/thu gọn"] --> L
  L --> C["ChartView.tsx: chỉ hiện phần đang nhìn thấy"]
```

Tách ba bước để thao tác nào chỉ tính lại phần cần thiết:

| Thao tác | Tính lại |
| --- | --- |
| Kéo, phóng to | Không tính gì, chỉ dời hình |
| Mở/thu gọn một nhánh | Vị trí |
| Bật "Chỉ dòng nam", dữ liệu đổi | Cả ô lẫn vị trí |

## 5.2. Bước 1: vẽ những ô nào

`buildClanModel()` trong [model.ts](../../src/client/chart/model.ts) duyệt từng đời từ thủy tổ xuống và tạo các "hộp":

| Loại hộp | Nội dung |
| --- | --- |
| `family` | Một người cùng các vợ/chồng, xếp theo thứ tự hôn nhân |
| `couple` | Một cặp cha mẹ (chỉ có ở cách xem quanh một người) |
| `ref` | Ô tham chiếu: "người này đã được vẽ ở chỗ khác, bấm để nhảy tới" |

**Vì sao cần ô tham chiếu?** Hai người cùng họ lấy nhau thì các con thuộc cả hai nhánh. Vẽ hai lần sẽ lặp cả nhánh con cháu, nên app vẽ đầy đủ ở chỗ gặp đầu tiên, chỗ còn lại đặt ô tham chiếu.

Các quy tắc khác:

- **Con nối từ đúng mẹ.** Có một vợ thì đường nối đi từ giữa hai người; nhiều vợ thì đi từ ô của từng bà.
- **Con riêng của vợ/chồng** chỉ ghi tên, không vẽ tiếp con cháu.
- **Chỉ dòng nam:** con gái vẫn hiện cùng chồng, nhưng con của họ thay bằng dòng "3 con (bên ngoại)".
- **Người chưa nối với thủy tổ** không có trên phả đồ này. Tìm họ thì app báo và gợi ý xem quanh người đó.

Phả đồ dòng họ và cách tính đời đi theo **cùng một luật** (con ruột và nuôi, qua cả trai lẫn gái), nên số đời ghi bên trái khớp với hồ sơ. Ngoại lệ: hai người trong họ **khác đời** lấy nhau thì có ô nằm ở hàng khác với số đời trong hồ sơ.

### Mở sẵn bao nhiêu đời

Lần đầu mở, app mở sẵn nhiều đời nhất có thể mà hàng rộng nhất không quá khoảng 2,5 lần màn hình (`autoOpenDepth()`). Các nhánh sâu hơn thu gọn, có nút `+số con` để mở.

## 5.3. Bước 2: đặt ở đâu

`layoutChart()` trong [layout.ts](../../src/client/chart/layout.ts) dùng thuật toán xếp cây của thư viện `d3-hierarchy`, chỉ tính các hộp đang mở. Khoảng cách giữa hai hộp tính theo độ rộng thật, nên người nhiều vợ không đè lên người bên cạnh.

Con ruột nối nét liền, con nuôi và con riêng nối nét đứt.

## 5.4. Bước 3: hiện lên màn hình

[ChartView.tsx](../../src/client/chart/ChartView.tsx) có hai mẹo để phả đồ vài nghìn người vẫn kéo mượt:

1. **Chỉ vẽ phần nhìn thấy**, cộng thêm một khoảng rộng xung quanh. Kéo ra khỏi vùng đã vẽ thì mới vẽ vùng mới.
2. **Kéo và phóng to không qua React.** [usePanZoom.ts](../../src/client/chart/usePanZoom.ts) dời thẳng cả lớp hình.

Di chuyển dưới 6 px thì tính là bấm, từ 6 px trở lên là kéo. Khi mở hay thu gọn một nhánh, hộp vừa bấm đứng yên trên màn hình, phần còn lại dời quanh nó.

## 5.5. Nhớ trạng thái xem

Phả đồ dòng họ nhớ trong `localStorage` của máy: có bật "Chỉ dòng nam" không, và nhánh nào đã tự mở/thu gọn ([view-state.ts](../../src/client/chart/view-state.ts)). Mỗi máy nhớ riêng, không đồng bộ.

- **Mở tất cả** và **Thu gọn** đặt lại từ đầu, quên các nhánh đã chỉnh riêng.
- Cách xem quanh một người không nhớ nhánh; số đời phía trên và dưới nằm trong địa chỉ trang (`?tren=3&duoi=2`) nên gửi link là người nhận thấy giống vậy.

## 5.6. Tìm và nhảy tới một người

Ba thao tác dẫn vào cùng một luồng ([useChartFocus.ts](../../src/client/chart/useChartFocus.ts)): gõ tìm, mở link có `?nguoi=<id>`, bấm ô tham chiếu.

```mermaid
flowchart TD
  A["Cần tới người X"] --> B{"X có trên phả đồ này?"}
  B -- "không" --> C["Báo không có, gợi ý: Hiện cả bên ngoại, hoặc Xem quanh người này"]
  B -- "có" --> D["Mở mọi nhánh đang thu gọn phía trên X"]
  D --> E["Tính lại vị trí"]
  E --> F["Đưa X vào giữa màn hình, mở bảng thông tin nhanh"]
```

Ở cách xem quanh một người, tìm một người không có trên hình thì app chuyển luôn sang phả đồ quanh người đó.

## 5.7. Cách xem quanh một người

`buildAroundModel()`:

- Gốc là **cặp cha mẹ** của người đang xem, để anh chị em hiện cùng hàng. Chưa có cha mẹ thì gốc là chính người đó.
- Phía trên cha mẹ là ông bà, cụ, kỵ của **cả hai bên** nội và ngoại.
- Phía dưới chỉ mở sẵn nhánh của người đang xem; nhánh của anh chị em thu gọn.
- Không khóa nhánh nào trừ cặp cha mẹ ở gốc: thu gọn cặp này thì mất luôn người đang xem.
- Có nhiều cặp cha mẹ (ruột và nuôi) thì chỉ vẽ **cặp đầu tiên**, ưu tiên cha mẹ ruột.

Tiếp theo: [6. Ngày giỗ và âm lịch](06-ngay-gio-am-lich.md)
