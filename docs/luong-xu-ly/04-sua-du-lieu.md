# 4. Thêm, sửa, xóa dữ liệu

[← Mục lục](README.md)

## 4.1. Đường đi chung của mọi lần ghi

Thêm người, sửa quan hệ, đổi cài đặt đều đi đúng một đường:

```mermaid
sequenceDiagram
  participant F as Form
  participant W as Worker
  participant D as D1
  participant C as Bản gia phả trong app
  F->>F: Kiểm tra dữ liệu nhập (zod)
  F->>W: POST, PATCH hoặc DELETE
  W->>W: Là admin? Kiểm tra lại bằng cùng luật zod
  W->>D: Đọc để kiểm tra ràng buộc
  alt Vi phạm
    W-->>F: 400 hoặc 409 kèm câu báo lỗi
    Note over F: Form giữ nguyên phần đã nhập
  else Hợp lệ
    W->>D: Một batch: dữ liệu + nhật ký + data_version tăng 1
    W-->>F: version mới, data, changes
    F->>C: Vá changes vào bản đang có
    C-->>F: Mọi trang hiện dữ liệu mới
  end
```

### Phía máy chủ: hàm `commit()`

Nằm ở [services/commit.ts](../../src/worker/services/commit.ts). Mỗi thao tác chuẩn bị hai danh sách rồi giao cho nó:

- `statements`: các câu lệnh ghi dữ liệu,
- `audits`: các mục nhật ký, mỗi mục có dữ liệu **trước** và **sau**.

`commit()` gộp tất cả với câu "tăng `data_version`" vào một batch. D1 chạy cả batch như một transaction: hoặc ghi hết, hoặc không ghi gì. Vì vậy không có chuyện thêm được người mà thiếu quan hệ, hay sửa dữ liệu mà thiếu nhật ký.

`changes` (những dòng đã đổi) được suy ra **từ chính nhật ký**. Quên ghi nhật ký cho một thay đổi thì màn hình cũng không cập nhật thay đổi đó, và test API sẽ báo lỗi.

### Phía app: vá thay vì tải lại

`useTreeMutation()` trong [queries.ts](../../src/client/queries.ts) so số phiên bản:

| Bản đang có | Máy chủ trả | App làm gì |
| --- | --- | --- |
| 41 | 42 | Liền nhau → vá `changes` vào, thành 42 |
| 41 | 43 | Có người khác vừa ghi 42 → tải lại toàn bộ |

Việc vá do `applyTreeChanges()` làm ([tree-changes.ts](../../src/shared/tree-changes.ts)). Sau đó chỉ mục, đời, phả đồ tự tính lại.

## 4.2. Các API ghi dữ liệu

Tất cả đều cần quyền admin. Luật kiểm tra dữ liệu nhập nằm ở [shared/api.ts](../../src/shared/api.ts).

| API | Việc | Gọi từ |
| --- | --- | --- |
| `POST /api/persons` | Thêm một người chưa nối với ai | `/nguoi/moi` |
| `PATCH /api/persons/:id` | Sửa người | `/nguoi/:id/sua` |
| `DELETE /api/persons/:id` | Xóa người | Hồ sơ |
| `POST /api/relatives` | Thêm vợ/chồng, con, cha/mẹ | `/nguoi/:id/them/…` |
| `PATCH`, `DELETE /api/unions/:id` | Sửa, xóa cặp hôn nhân | Hồ sơ |
| `PATCH`, `DELETE /api/unions/:id/children/:childId` | Sửa loại con, thứ tự con; gỡ liên kết | Hồ sơ |
| `PATCH /api/settings` | Cài đặt, đổi thủy tổ | `/cai-dat`, hồ sơ, `/nguoi/moi` |
| `POST /api/unions`, `POST /api/unions/:id/children` | Tạo cặp, nối con | *Giao diện chưa dùng* (đã có `/api/relatives`) |

## 4.3. Thêm và sửa một người

Form dùng `buildPerson()` trong [person-draft.ts](../../src/client/person-draft.ts) để đổi những gì đã gõ thành dữ liệu gửi đi:

- Chọn **Còn sống**: bỏ ngày mất và nơi an táng, dù trước đó đã nhập.
- Có ngày mất mà để tình trạng **Không rõ**: tự đổi thành **Đã mất**.
- Ngày sinh mặc định nhập dương lịch, ngày mất mặc định nhập âm lịch.

Máy chủ kiểm tra lại: họ tên bắt buộc; người còn sống không được có ngày mất.

**Thêm thủy tổ** là hai lần ghi nối tiếp: tạo người, rồi đặt `rootPersonId`. Lần thứ hai lỗi thì người vẫn được tạo, và app nhắc bấm "Đặt làm thủy tổ".

**Sửa người** gửi lại mọi trường trong form, không chỉ trường vừa đổi. Hai admin cùng sửa một người thì [người lưu sau ghi đè](07-diem-can-luu-y.md#3-hai-admin-cùng-sửa-người-lưu-sau-ghi-đè).

## 4.4. Thêm người thân

Đây là luồng nhiều nhánh nhất. Xử lý ở `addRelative()` trong [services/relatives.ts](../../src/worker/services/relatives.ts), form ở [AddRelativePage.tsx](../../src/client/pages/AddRelativePage.tsx).

Người thân là **người mới** (gửi `person`) hoặc **người đã có** (gửi `personId`), đúng một trong hai. Dù cần tạo người, tạo cặp và nối con, tất cả vẫn nằm trong một lần ghi.

Dưới đây gọi người đang mở hồ sơ là **X**, người thân là **Y**.

### Thêm vợ/chồng

- Bấm **Thêm vợ/chồng**: tạo cặp mới X – Y, thứ tự xếp sau cùng nếu không nhập.
- Bấm **Thêm mẹ của các con** ở một cặp chưa rõ mẹ: điền Y vào chính cặp đó. Các con trong cặp tự có mẹ là Y.

Hai nút này cho kết quả khác nhau. Dùng nút thứ nhất thì các con "chưa rõ mẹ" **vẫn** chưa rõ mẹ.

### Thêm con

Form hỏi "con của X với ai". Máy chủ tìm cặp của X với người đó; chưa có thì tạo. Chọn "Chưa rõ mẹ" thì dùng cặp chỉ có X. Không nhập "con thứ mấy" thì xếp sau người con cuối.

### Thêm cha/mẹ

```mermaid
flowchart TD
  S["Thêm cha hoặc mẹ Y cho X"] --> A{"X đã có cặp cha mẹ cùng loại mà còn thiếu một bên?"}
  A -- "có" --> B{"Y đã là vợ/chồng của bên đã biết?"}
  B -- "phải" --> C["Chuyển riêng X sang cặp vợ chồng đó. Cặp cũ hết con thì xóa"]
  B -- "không" --> D["Điền Y vào cặp đó. Mọi người con trong cặp cùng có thêm Y"]
  A -- "không" --> E{"Là cha/mẹ ruột và X đã đủ cha mẹ ruột?"}
  E -- "phải" --> F["409: Người này đã có đủ cha mẹ ruột"]
  E -- "không" --> G{"Y đã có sẵn cặp chỉ có một mình Y?"}
  G -- "có" --> H["Nối X vào cặp đó"]
  G -- "không" --> I["Tạo cặp chỉ có Y, nối X vào"]
```

Để ý ô "Điền Y vào cặp đó": thêm mẹ cho một người con là thêm cho **cả** các anh chị em cùng cặp "chưa rõ mẹ". Xem [mục 4 trong Điểm cần lưu ý](07-diem-can-luu-y.md#4-thêm-mẹ-cho-một-người-con-là-thêm-cho-cả-nhóm-chưa-rõ-mẹ).

### Lưu xong thì đi đâu

Mở form từ phả đồ thì link có `?ve=/pha-do…`. Lưu xong app quay về đúng phả đồ đó và đưa người vừa thêm vào giữa màn hình. Mở từ hồ sơ thì quay về hồ sơ. `safeReturnPath()` chỉ nhận đường dẫn phả đồ, để không ai lợi dụng `?ve=` dẫn sang trang ngoài.

## 4.5. Các ràng buộc

| Luật | Báo lỗi | Kiểm tra ở |
| --- | --- | --- |
| Không ai là con cháu của chính con cháu mình | 400 "Không thể làm con của chính con cháu mình" | `findSelfOrDescendant()` trong [graph.ts](../../src/worker/services/graph.ts) |
| Mỗi người tối đa một cặp cha mẹ **ruột**; cha mẹ nuôi thì không giới hạn | 409 "Người này đã có cha mẹ ruột" | `assertSingleBiologicalParents()` |
| Hai người chỉ có một cặp hôn nhân với nhau | 409 "Hai người này đã có quan hệ hôn nhân" | `assertNoDuplicatePair()` |
| Không kết hôn với chính mình | 400 | Code và ràng buộc trong database |
| Một người chỉ gắn một lần vào mỗi cặp cha mẹ | 409 "Người này đã là con của cặp này" | Code và khóa chính của bảng |

Kiểm tra vòng lặp đi xuống theo **mọi** loại con, kể cả nuôi và con riêng, bằng một câu truy vấn đệ quy trong D1.

Ngày âm không có thật (ví dụ ngày 30 của tháng thiếu) chỉ bị **cảnh báo**, vẫn lưu được, vì sổ sách cũ có thể ghi theo lịch khác.

### Thứ tự hôn nhân

- Tự đánh số = số lớn nhất hiện có + 1, chỉ tính cặp đủ hai người (`nextRank()` trong [unions.ts](../../src/worker/services/unions.ts)).
- Cặp chỉ có một người không được tự đánh số. Khi điền đủ người thứ hai thì mới có số.
- Trùng số không bị chặn: hai bà cùng để thứ tự 1 thì cả hai đều hiện "Vợ cả".

## 4.6. Xóa

| Xóa | Mất gì | Còn gì |
| --- | --- | --- |
| **Một người** | Người đó và liên kết "là con của" họ | Cặp hôn nhân còn người kia được giữ và trở thành cặp chỉ có một người, để các con vẫn gắn với cha/mẹ còn lại |
| **Một cặp** | Cặp và liên kết con của cặp đó | Tất cả mọi người |
| **Một liên kết con** | Chỉ liên kết | Tất cả mọi người và cặp cha mẹ |

Khi xóa một người, có thêm hai trường hợp:

- Cặp không còn ai (người đó vốn là người duy nhất): cặp bị xóa, các con không còn gắn với cặp nào.
- Người đó là thủy tổ: bỏ chọn thủy tổ. Đời của cả họ thành "chưa tính được" cho tới khi chọn lại.

App rời trang hồ sơ **trước** khi vá dữ liệu (`beforeApply`), để không hiện "Không tìm thấy người này" trong chớp mắt.

App không có nút hoàn tác. Muốn quay lại thì xem nhật ký để nhập lại, hoặc dùng D1 Time Travel trong 7 ngày, theo [README](../../README.md#lỡ-sửa-xóa-nhầm).

## 4.7. Cài đặt

Trang [SettingsPage.tsx](../../src/client/pages/SettingsPage.tsx) gửi cả bộ cài đặt. Máy chủ lưu mỗi mục một dòng, và kiểm tra người được chọn làm thủy tổ có tồn tại.

Đổi thủy tổ, quy tắc giỗ hay mốc âm lịch **không** sửa dữ liệu của ai. Đời và ngày giỗ vốn được tính lại mỗi lần xem, nên kết quả mới hiện ra ngay.

## 4.8. Nhật ký và tải dữ liệu

- `GET /api/audit` trả nhật ký, mới nhất trước, mỗi lần tối đa 200 mục. **Chưa có trang nào hiện nhật ký**; admin đã đăng nhập có thể mở thẳng địa chỉ này trên trình duyệt để xem dạng JSON.
- `GET /api/export.json` tải toàn bộ gia phả. File không có tài khoản, mật khẩu và nhật ký. App chưa có chức năng nhập lại file này.

Tiếp theo: [5. Phả đồ](05-pha-do.md)
