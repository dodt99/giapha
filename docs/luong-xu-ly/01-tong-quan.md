# 1. Tổng quan

[← Mục lục](README.md)

## 1.1. Các phần của hệ thống

Cả giao diện lẫn API nằm trong **một Worker** trên Cloudflare:

- Đường dẫn `/api/*` và `/cal/*` luôn do code Worker xử lý.
- Đường dẫn khác trả file tĩnh (JS, CSS, ảnh). Không trùng file nào thì trả `index.html`, để giao diện React tự hiện đúng trang. Nhờ vậy mở thẳng `/nguoi/abc` vẫn chạy.

Hai quy tắc này khai báo trong [wrangler.jsonc](../../wrangler.jsonc) (`run_worker_first`, `not_found_handling`).

| Thư mục | Chạy ở đâu | Nội dung |
| --- | --- | --- |
| [src/client](../../src/client) | Trình duyệt | Giao diện React |
| [src/worker](../../src/worker) | Cloudflare Worker | API, đăng nhập, ghi database, lịch iCal |
| [src/shared](../../src/shared) | Cả hai nơi | Âm lịch, ngày giỗ, tính đời, quan hệ, luật kiểm tra dữ liệu nhập |

`src/shared` là chỗ quan trọng nhất cần nhớ: ngày giỗ trên trang web và trong lịch iCal **dùng chung một đoạn code**, nên không thể lệch nhau về cách tính.

## 1.2. Một request đi qua Worker

Toàn bộ khai báo nằm trong [app.ts](../../src/worker/app.ts), đọc từ trên xuống là đúng thứ tự chạy.

```mermaid
flowchart TD
  R["Request"] --> Q{"Đường dẫn"}
  Q -- "/cal/token.ics" --> CAL["calendarFeed: xác thực bằng token"]
  Q -- "/api/…" --> DB["Tạo kết nối D1 (c.var.db)"]
  DB --> P{"Công khai?"}
  P -- "/health" --> H["Kiểm tra bảng và secret"]
  P -- "/auth/…" --> A["Better Auth"]
  P -- "/me" --> M["Trả người đang đăng nhập, hoặc null"]
  P -- "còn lại" --> AU{"Đã đăng nhập?"}
  AU -- "chưa" --> E401["401"]
  AU -- "rồi" --> T["/tree, /me/calendar-token"]
  AU -- "rồi" --> AD{"Là admin?"}
  AD -- "không" --> E403["403"]
  AD -- "phải" --> S["/persons, /unions, /relatives, /users, /settings, /audit, /export.json"]
```

Đường dẫn `/api/…` không tồn tại: chưa đăng nhập thì nhận 401, đã đăng nhập thì nhận 404. Bước kiểm tra đăng nhập chạy trước.

### Lỗi được trả về thế nào

Các hàm xử lý chỉ cần `throw`, phần còn lại do `onError` trong `app.ts` lo. Lỗi luôn có dạng `{ "error": "câu tiếng Việt" }`, giao diện hiện nguyên văn câu đó.

| Mã | Khi nào | Tạo bằng ([errors.ts](../../src/worker/errors.ts)) |
| --- | --- | --- |
| 400 | Dữ liệu sai dạng (kèm danh sách `issues`) hoặc vi phạm luật, ví dụ tạo vòng lặp | `parseInput()`, `badRequest()` |
| 401 | Chưa đăng nhập | `authenticate` |
| 403 | Không phải admin | `requireAdmin` |
| 404 | Không có người, cặp, tài khoản đó | `notFound()` |
| 409 | Trùng: đã là vợ chồng, đã có cha mẹ ruột, tên đăng nhập đã dùng | `conflict()` |
| 429 | Thử đăng nhập quá nhiều lần | Better Auth |
| 500 | Lỗi ngoài dự kiến. Chi tiết chỉ ghi vào log của Cloudflare, người dùng thấy "Lỗi máy chủ" | `onError` |

## 1.3. Dữ liệu lưu trong database

Định nghĩa bảng: [db/schema.ts](../../src/worker/db/schema.ts).

```mermaid
erDiagram
  persons ||--o{ unions : "partner1, partner2"
  unions ||--o{ union_children : "có các con"
  persons ||--o{ union_children : "là con"
  persons {
    text id
    text full_name
    text gender
    text living
    json birth
    json death
  }
  unions {
    text id
    text partner1_id
    text partner2_id
    int partner1_rank
    int partner2_rank
    text status
  }
  union_children {
    text union_id
    text child_id
    text kind
    int birth_order
  }
```

Trên từng người **không có** cột "cha" hay "mẹ". Con gắn vào cặp hôn nhân, cặp gắn với hai người. Ví dụ ông An có vợ cả là bà Bình, vợ hai là bà Cúc, và một người con chưa rõ mẹ:

| Cặp | partner1 | partner2 | Thứ tự (của ông An) | Con |
| --- | --- | --- | --- | --- |
| U1 | An | Bình | 1 | Dũng (ruột, thứ 1), Em (ruột, thứ 2) |
| U2 | An | Cúc | 2 | Giang (ruột, thứ 1), Hà (con riêng của bà Cúc) |
| U3 | An | *trống* | *trống* | Khoa (ruột, thứ 1) |

Nhờ vậy biết ngay Giang là con bà hai, và Dũng với Giang là anh em cùng cha khác mẹ.

Các bảng còn lại:

| Bảng | Dùng làm gì |
| --- | --- |
| `settings` | Tên dòng họ, thủy tổ, quy tắc giỗ, mốc âm lịch. Mỗi cài đặt một dòng; thiếu dòng nào thì dùng giá trị mặc định |
| `meta` | Đúng một dòng, chứa `data_version` |
| `audit_log` | Nhật ký: ai, lúc nào, đổi gì, dữ liệu trước và sau |
| `calendar_tokens` | Link lịch iCal, mỗi tài khoản một link |
| `auth_user`, `auth_session`, `auth_account`, `auth_rate_limit` | Tài khoản, phiên, mật khẩu đã băm, đếm số lần thử đăng nhập |

**Không lưu trong database** mà tính lại mỗi lần: đời thứ mấy, anh chị em, nhãn "Vợ cả/Vợ hai", ngày giỗ dương lịch, vị trí trên phả đồ.

## 1.4. App khởi động

Điểm bắt đầu là [main.tsx](../../src/client/main.tsx):

1. Đọc bản lưu trong IndexedDB, chờ tối đa 1,5 giây. Có thì nạp vào React Query để màn hình hiện dữ liệu ngay. Trình duyệt chặn IndexedDB thì bỏ qua, app vẫn chạy.
2. Vẽ giao diện.
3. [Layout.tsx](../../src/client/Layout.tsx) hỏi `GET /api/me` để biết ai đang đăng nhập:

| Kết quả | Hiện gì |
| --- | --- |
| Đang chờ, chưa có bản lưu | Vòng chờ |
| Lỗi, chưa có bản lưu | Báo lỗi và nút **Thử lại** |
| `user` là `null` | Trang đăng nhập, **giữ nguyên địa chỉ đang mở** |
| Có `user` | Thanh menu và nội dung trang |

Vì trang đăng nhập hiện ngay tại địa chỉ đang mở, người dùng bấm link `/ngay-gio` trong tin nhắn, đăng nhập xong là thấy đúng trang Ngày giỗ.

### Các trang

Khai báo trong [router.tsx](../../src/client/router.tsx). Trang nào cũng nằm trong một "cổng" chờ dữ liệu:

| Cổng | Việc làm |
| --- | --- |
| `TreeGate` ([tree.tsx](../../src/client/components/tree.tsx)) | Chờ có gia phả rồi mới hiện trang. Trang nhận `index` để tra cứu |
| `ChartGate` ([chart-common.tsx](../../src/client/pages/chart-common.tsx)) | Như trên, cho hai trang phả đồ |
| `AdminOnly` ([AdminOnly.tsx](../../src/client/components/AdminOnly.tsx)) | Chặn người xem mở trang thêm/sửa |

`AdminOnly` và việc ẩn nút chỉ để giao diện gọn. Lớp chặn thật là `requireAdmin` ở máy chủ.

## 1.5. Kiểm tra và đưa lên mạng

- `npm test` chạy hai nhóm: test tính toán (chạy trong Node) và test API (chạy trong môi trường Worker thật với D1 cục bộ).
- Mỗi lần push, [ci.yml](../../.github/workflows/ci.yml) chạy lint, typecheck, test, build. CI **không** tự deploy.
- `npm run deploy` lần lượt: kiểm tra `database_id` ([check-deploy.ts](../../scripts/check-deploy.ts)) → build → chạy migration trên D1 thật → đưa Worker lên. Migration chạy **trước** code mới.
- Sau khi deploy, mở `/api/health`: trả 200 nếu đã có bảng và đủ secret, 503 kèm thứ còn thiếu nếu chưa.

Tiếp theo: [2. Đăng nhập và phân quyền](02-dang-nhap-phan-quyen.md)
