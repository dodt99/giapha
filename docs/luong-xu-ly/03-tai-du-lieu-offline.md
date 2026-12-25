# 3. Tải dữ liệu và xem khi mất mạng

[← Mục lục](README.md)

## 3.1. App lấy gia phả khi nào

Mọi trang dùng chung một bản gia phả, lấy qua `treeQuery` trong [queries.ts](../../src/client/queries.ts). Chuyển trang trong app **không** gọi lại máy chủ nếu bản đang có còn mới.

Bản đang có được coi là "còn mới" trong **60 giây**. Quá 60 giây, app hỏi lại khi:

- mở một trang cần dữ liệu,
- quay lại cửa sổ app sau khi xem app khác,
- có mạng trở lại (khi mất mạng trong lúc app đang mở).

App không tự hỏi định kỳ. Màn hình để yên thì không thấy thay đổi người khác vừa nhập, cho tới khi có một trong ba việc trên.

## 3.2. Hỏi "có gì mới không" bằng số phiên bản

```mermaid
sequenceDiagram
  participant A as App
  participant W as Worker
  participant D as D1
  Note over A: Đang có bản phiên bản 41
  A->>W: GET /api/tree (If-None-Match "v41")
  W->>D: Đọc data_version (1 dòng)
  alt Vẫn là 41
    W-->>A: 304, không kèm dữ liệu
    Note over A: Dùng tiếp bản đang có
  else Đã là 42
    W->>D: Đọc 5 bảng trong một batch
    W-->>A: 200, toàn bộ gia phả, ETag "v42"
    Note over A: Thay bản mới, tính lại chỉ mục
  end
```

Phần lớn lần hỏi kết thúc ở 304 và chỉ đọc một dòng số phiên bản (cộng vài dòng để kiểm tra phiên đăng nhập), thay vì đọc hàng nghìn dòng. Đây là lý do app chạy được trong hạn mức miễn phí của D1.

Năm bảng được đọc trong cùng một batch, nên không bao giờ nhận được dữ liệu "nửa cũ nửa mới". Xem [services/tree.ts](../../src/worker/services/tree.ts).

## 3.3. Từ dữ liệu thô đến chỉ mục

Dữ liệu tải về là ba danh sách phẳng: người, cặp hôn nhân, liên kết con. `buildTreeIndex()` trong [tree-index.ts](../../src/shared/tree-index.ts) biến chúng thành `index`, thứ mà mọi trang dùng để tra cứu:

| Hàm | Trả về |
| --- | --- |
| `index.unionsOf(id)` | Các cặp của một người, xếp theo thứ tự hôn nhân |
| `index.childrenOf(unionId)` | Các con của một cặp, xếp theo "con thứ mấy", rồi theo ngày sinh |
| `index.parentLinksOf(id)` | Các cặp cha mẹ: ruột trước, rồi nuôi, rồi kế |
| `index.generation(id)` | Đời thứ mấy, hoặc `undefined` nếu chưa nối được với thủy tổ |
| `index.isDescendant(id)` | Có phải con cháu ruột/nuôi của thủy tổ không |

Chỉ mục được tính lại toàn bộ mỗi khi dữ liệu đổi.

### Tính đời thứ mấy

`computeGenerations()` trong [generation.ts](../../src/shared/generation.ts) chạy ba bước, bước sau chỉ xét người chưa có đời:

1. **Đi xuống từ thủy tổ** (đời 1), theo con ruột và con nuôi, qua cả con trai và con gái: con = đời cha mẹ + 1. Đến một người bằng nhiều đường thì lấy đời nhỏ nhất.
2. **Vợ/chồng** của những người trên: cùng đời.
3. **Những người còn lại** nối được qua quan hệ gia đình: con +1, cha mẹ −1, vợ/chồng giữ nguyên. Ví dụ bố mẹ của con dâu, con riêng.

Ví dụ: thủy tổ An (đời 1) → con là Bảo (đời 2), vợ Bảo là Chi (đời 2) → bố của Chi được tính là đời 1. Bố của Chi có số đời nhưng **không** phải con cháu trong họ (`isDescendant` là `false`).

Không ai nối được tới thủy tổ thì không có đời, và hiện trong bộ lọc "Chưa nối với thủy tổ" ở trang Danh sách.

### Tìm kiếm

Chạy ngay trên máy ([search.ts](../../src/shared/search.ts)): bỏ dấu, đổi về chữ thường, rồi mỗi từ gõ vào phải khớp **đầu** một từ trong tên. Gõ `van an` ra "Trần Văn An" và "Nguyễn Văn Anh", không ra "Lê Văn Nguyên". Tìm trong họ tên, tên thường gọi và tên khác.

## 3.4. Bản lưu trên máy

Code: [persist.ts](../../src/client/offline/persist.ts). IndexedDB có hai mục:

| Khóa | Chứa gì | Ghi lại khi nào |
| --- | --- | --- |
| `tree` | Toàn bộ gia phả | Chỉ khi dữ liệu thật sự đổi |
| `meta` | Ai đang đăng nhập, phiên bản cây, lần cuối máy chủ xác nhận | Mỗi lần hỏi máy chủ thành công |

- Việc ghi được gom lại, chờ 0,8 giây sau thay đổi cuối. Rời app giữa chừng thì ghi ngay.
- Khi đọc lên, phiên bản trong hai mục phải khớp nhau; lệch thì bỏ bản cây.
- Đăng xuất, hết phiên hoặc tài khoản bị xóa: xóa sạch cả hai.

**Mở lại app:** bản lưu được nạp kèm đúng giờ đã lưu. Quá 60 giây thì app vẫn hỏi máy chủ như thường (thường nhận 304), nhưng màn hình đã có dữ liệu ngay từ đầu.

## 3.5. Khi mất mạng

App coi là mất mạng khi trình duyệt báo mất mạng, **hoặc** lần gọi API gần nhất không tới được máy chủ. Trường hợp thứ hai bắt được cảnh "có wifi nhưng không vào được internet". Xem [network.ts](../../src/client/offline/network.ts).

| Tình huống | Người dùng thấy gì |
| --- | --- |
| Có bản lưu | Dòng "Không có mạng. Đang xem bản lưu lúc…". Xem được mọi trang, các nút sửa ẩn đi |
| Chưa có bản lưu (chưa đăng nhập trên máy này, hoặc đã đăng xuất) | "Không kết nối được máy chủ…" và nút **Thử lại**. Có mạng lại thì bấm nút này |
| Đang nhập dở thì mất mạng | Phần đã nhập vẫn còn. Bấm Lưu thì báo lỗi ngay |

App **không** xếp hàng để gửi sau. Lưu lúc mất mạng là không lưu, và app nói rõ như vậy.

Tính ngày giỗ, tìm kiếm, phả đồ đều chạy được lúc mất mạng vì vốn đã tính trên máy.

## 3.6. Phiên bản mới của app

Phần này về **code** của app, khác với dữ liệu gia phả ở trên.

Service worker lưu sẵn HTML, JS, CSS, ảnh để mở được app khi mất mạng. Nó không lưu dữ liệu từ `/api/` hay `/cal/`; cấu hình ở [vite.config.ts](../../vite.config.ts).

Khi có bản mới, [UpdatePrompt.tsx](../../src/client/components/UpdatePrompt.tsx) hỏi **Cập nhật** hay **Để sau** để khỏi mất phần đang nhập dở. App mở lâu thì mỗi giờ kiểm tra một lần.

Hệ quả khi deploy: có người vẫn chạy giao diện cũ với API mới cho tới khi họ bấm Cập nhật. Đổi API thì nên giữ cho bản giao diện trước còn dùng được.

Tiếp theo: [4. Thêm, sửa, xóa dữ liệu](04-sua-du-lieu.md)
