# Thiết kế App Gia Phả

- Ngày: 2026-12-05
- Trạng thái: đã chốt hướng, chưa triển khai

## 1. Mục tiêu và phạm vi

Ứng dụng web (cài được như app trên điện thoại, tức PWA) để ghi chép và xem gia phả của **một dòng họ**, quy mô từ vài trăm đến vài nghìn người.

### Các quyết định đã chốt

| Vấn đề | Lựa chọn |
|---|---|
| Ai dùng | Một dòng họ |
| Nền tảng | Web responsive + PWA |
| Phạm vi ghi chép | Cả nội và ngoại; phả đồ có thêm chế độ chỉ xem dòng nam |
| Ai được xem | Phải đăng nhập, chỉ email được admin mời |
| Ai được sửa | Một admin (thiết kế sẵn để sau thêm biên tập viên) |
| Hosting | Cloudflare (Workers + D1 + R2), gói miễn phí |
| Tên miền | Chưa có: dùng địa chỉ miễn phí `*.workers.dev` |
| Dữ liệu ban đầu | Chưa có, nhập tay từ đầu |

### Bản đầu (MVP)

1. Đăng nhập bằng Google; admin mời người xem bằng địa chỉ Gmail.
2. Thêm, sửa, xóa người. Một người có nhiều vợ/chồng, có thứ tự (vợ cả, vợ hai…). Con gắn vào đúng cặp vợ chồng. Có con nuôi, con riêng.
3. Ngày tháng nhập linh hoạt: âm hoặc dương lịch, được phép thiếu ngày/tháng/năm, ghi được "khoảng".
4. Phả đồ tương tác với hai cách xem (theo dòng họ, quanh một người) và tìm kiếm.
5. Trang hồ sơ: thông tin cá nhân, cha mẹ, vợ/chồng, con, đời thứ mấy.
6. Ngày giỗ âm lịch: danh sách giỗ sắp tới và link lịch iCal để thêm vào ứng dụng lịch trên điện thoại.
7. PWA: cài lên màn hình chính, xem được khi mất mạng.
8. Sao lưu tự động và xuất dữ liệu ra file.

### Sau MVP

Ảnh và tư liệu; tính cách xưng hô (A gọi B là gì); nhập/xuất GEDCOM và Excel; in phả đồ khổ lớn hoặc PDF; thông báo đẩy (push); biên tập viên phụ trách từng chi kèm quy trình duyệt; bản đồ mộ phần.

## 2. Kiến trúc

```
Trình duyệt: React SPA + Service Worker
  │  tải toàn bộ cây một lần, tính toán ngay trên máy, lưu lại để xem offline (IndexedDB)
  ▼
Cloudflare Worker (Hono)
  ├── /api/*            API dữ liệu, bắt buộc đăng nhập
  ├── /api/auth/*       Better Auth (đăng nhập Google)
  ├── /cal/<token>.ics  lịch ngày giỗ, xác thực bằng token
  ├── D1 (SQLite)       dữ liệu gia phả, tài khoản, nhật ký thay đổi
  ├── R2                bản sao lưu hằng tuần (sau này: ảnh)
  └── Cron Trigger      sao lưu D1 → R2 mỗi tuần
```

**Nguyên tắc chính:** dữ liệu một dòng họ vài nghìn người chỉ khoảng vài trăm KB. Vì vậy client tải toàn bộ về một lần, rồi tự dựng phả đồ, tính đời, tính ngày giỗ và tìm kiếm ngay trên máy. Server chỉ còn lo lưu trữ, phân quyền và ghi nhật ký. App cũng xem được khi mất mạng (về quê, ở nhà thờ họ sóng yếu).

### Công nghệ

| Phần | Chọn | Ghi chú |
|---|---|---|
| Frontend | React + TypeScript + Vite, React Router, TanStack Query, Tailwind CSS | SPA, giao diện tiếng Việt |
| PWA | vite-plugin-pwa (Workbox) | |
| Phả đồ | d3-flextree + d3-zoom, vẽ bằng SVG | Tự làm layout để xử lý nhiều vợ/chồng và thu gọn theo chi |
| API | Hono trên Cloudflare Workers | |
| Database | D1 + Drizzle ORM, migration bằng SQL | |
| Đăng nhập | Better Auth (Google OAuth) | Chạy được trên Workers + D1. Mã OTP qua email để sau, khi có tên miền |
| Kiểm tra dữ liệu | zod, dùng chung cho client và server | |
| Test | Vitest, @cloudflare/vitest-plugin, Playwright | |
| Dev và deploy | @cloudflare/vite-plugin, wrangler | Một project chạy cả SPA lẫn Worker |

### Hạn mức gói miễn phí

Số liệu theo bảng giá hiện tại của Cloudflare; cần kiểm tra lại khi triển khai.

| Tài nguyên | Hạn mức free | Ước tính sử dụng |
|---|---|---|
| Workers requests | 100.000/ngày | vài trăm/ngày |
| D1 rows read | 5 triệu/ngày | ~7.500 dòng mỗi lần tải toàn bộ cây; chỉ ~1 dòng khi dữ liệu không đổi (nhờ ETag) |
| D1 rows written | 100.000/ngày | rất ít, chỉ admin ghi |
| D1 storage | 5 GB | dưới 10 MB |
| R2 storage | 10 GB | vài trăm KB mỗi bản sao lưu |

## 3. Mô hình dữ liệu

### 3.1 Ngày tháng linh hoạt (FlexDate)

```ts
type FlexDate = {
  cal: 'solar' | 'lunar';                        // dương lịch / âm lịch
  y?: number; m?: number; d?: number;             // phần nào không biết thì bỏ trống
  leap?: boolean;                                 // tháng nhuận (chỉ với âm lịch)
  qual?: 'exact' | 'about' | 'before' | 'after';  // chính xác / khoảng / trước / sau
};
```

- Lưu đúng như người nhập. Khi đủ ngày/tháng/năm thì tự quy đổi sang lịch còn lại để hiển thị.
- Năm hiển thị kèm Can Chi (ví dụ: 1945 Ất Dậu).
- Ví dụ hay gặp: "mất 12/3 âm lịch, không rõ năm" → `{cal:'lunar', m:3, d:12}`; "sinh khoảng 1850" → `{cal:'solar', y:1850, qual:'about'}`.

### 3.2 Bảng dữ liệu gia phả

Dữ liệu xoay quanh **cặp hôn nhân** (giống chuẩn GEDCOM), không lưu cha_id/mẹ_id trên từng người. Nhờ vậy biết rõ con nào của vợ cả, con nào của vợ hai, và ghi được cả nội lẫn ngoại.

```sql
persons (
  id            TEXT PRIMARY KEY,
  full_name     TEXT NOT NULL,   -- Họ tên đầy đủ
  common_name   TEXT,            -- Tên thường gọi: "ông Cả", "cụ Đồ"
  other_names   TEXT,            -- Tên húy, tên tự, thụy hiệu…
  gender        TEXT NOT NULL,   -- male | female | unknown
  living        TEXT NOT NULL,   -- alive | deceased | unknown
  birth         TEXT,            -- JSON FlexDate
  death         TEXT,            -- JSON FlexDate
  burial_place  TEXT,
  notes         TEXT,
  created_at    INTEGER NOT NULL,
  updated_at    INTEGER NOT NULL
);

unions (
  id             TEXT PRIMARY KEY,
  partner1_id    TEXT NOT NULL REFERENCES persons(id),
  partner2_id    TEXT REFERENCES persons(id),  -- NULL nếu không rõ (ví dụ chỉ biết cha)
  partner1_rank  INTEGER,   -- cuộc hôn nhân thứ mấy của partner1 (1 = vợ/chồng cả); NULL nếu cặp chỉ có một người
  partner2_rank  INTEGER,   -- cuộc hôn nhân thứ mấy của partner2
  status         TEXT,      -- married | divorced | widowed | unknown
  start_date     TEXT,      -- JSON FlexDate
  notes          TEXT
);

union_children (
  union_id     TEXT NOT NULL REFERENCES unions(id),
  child_id     TEXT NOT NULL REFERENCES persons(id),
  kind         TEXT NOT NULL,   -- biological | adopted | step
  birth_order  INTEGER,         -- con thứ mấy
  PRIMARY KEY (union_id, child_id)
);
```

**Ràng buộc kiểm tra khi lưu:**
- Mỗi người có tối đa một cặp cha mẹ ruột (`kind = biological`), có thể thêm cặp cha mẹ nuôi.
- Không được tạo vòng lặp (một người không thể là tổ tiên của chính mình).
- Xóa một người sẽ xóa luôn các liên kết của người đó, sau khi admin xác nhận. Thao tác được ghi nhật ký để khôi phục khi cần.

**Thứ tự hôn nhân:** cặp "chỉ có một người" (`partner2_id` trống, ví dụ biết con nhưng chưa biết mẹ) không có thứ tự và không được tính khi tự đánh số. Nhờ vậy một người có một cặp như thế và một người vợ thì người vợ vẫn là "Vợ", không thành "Vợ hai". Khi bổ sung người thứ hai vào cặp, cặp mới được đánh số tiếp theo; bỏ người thứ hai ra (hoặc xóa người đó) thì thứ tự trở lại NULL. Nhãn hiển thị: có một vợ thì ghi "Vợ", từ hai vợ trở lên thì "Vợ cả", "Vợ hai", "Vợ ba"…

### 3.3 Bảng hệ thống

```sql
settings        (key TEXT PRIMARY KEY, value TEXT)  -- tên dòng họ, root_person_id, quy tắc giỗ…
meta            (data_version INTEGER)              -- tăng sau mỗi lần ghi, dùng làm ETag
invites         (email TEXT PRIMARY KEY, role TEXT, invited_at INTEGER, invited_by TEXT)  -- role: admin | viewer
calendar_tokens (token TEXT PRIMARY KEY, user_id TEXT, created_at INTEGER, revoked_at INTEGER)
audit_log       (id, at, user_id, entity, entity_id, action, before_json, after_json)
-- và các bảng của Better Auth: auth_user, auth_session, auth_account, auth_verification
```

Email trong `invites` luôn lưu chữ thường. Admin gốc (`ADMIN_EMAIL`) không nằm trong bảng này.

### 3.4 Tính đời thứ mấy

- Admin chọn thủy tổ (`settings.root_person_id`), thủy tổ là đời 1.
- Duyệt từ thủy tổ ra: con thì cộng 1 đời, cha mẹ thì trừ 1, vợ/chồng thì giữ nguyên. Nếu đến một người bằng nhiều đường, ưu tiên đường huyết thống đi xuống từ thủy tổ.
- Người chưa nối được tới thủy tổ được đánh dấu "chưa xác định đời" và hiện trong danh sách chờ liên kết.

## 4. Phả đồ

### 4.1 Phả đồ dòng họ (cách xem mặc định)

- Gốc là thủy tổ. Mỗi ô gồm một người trong họ và các vợ/chồng của người đó, xếp theo thứ tự, có nhãn "Vợ cả", "Vợ hai", "Chồng".
- Các con nối từ đúng cặp hôn nhân sinh ra mình, xếp theo thứ tự con.
- Công tắc **"Chỉ dòng nam"**: con gái vẫn hiện (kèm chồng) nhưng không mở tiếp xuống con cháu bên ngoại.
- Thu gọn hoặc mở từng nhánh. Mặc định mở sẵn vài đời đầu; app nhớ trạng thái thu gọn.
- Nếu một người xuất hiện ở hai chỗ (ví dụ kết hôn trong họ), chỉ vẽ đầy đủ một lần. Chỗ còn lại là ô tham chiếu, bấm vào để nhảy tới.
- Layout dùng d3-flextree vì các ô rộng khác nhau tùy số vợ/chồng. Đường nối vuông góc kiểu phả đồ truyền thống.

### 4.2 Xem quanh một người

- Phía trên: tổ tiên hai bên nội ngoại, tối đa N đời.
- Phía dưới: con cháu N đời. Anh chị em ruột xếp bên cạnh.

### 4.3 Thao tác chung

- Phóng to/thu nhỏ và kéo bằng chuột hoặc ngón tay.
- Tìm theo tên, gõ không dấu vẫn ra ("nguyen van a" tìm được "Nguyễn Văn A"); app nhảy tới và làm nổi bật người đó.
- Bấm vào ô để mở hồ sơ. Admin có thêm menu nhanh: thêm vợ/chồng, thêm con, thêm cha mẹ, sửa.
- Màu sắc phân biệt nam, nữ và người đã mất.
- Hiệu năng: vài nghìn ô SVG vẫn chạy ổn khi có thu gọn nhánh. Nếu chậm, chỉ vẽ các ô đang nằm trong vùng nhìn thấy.

## 5. Âm lịch và ngày giỗ

### 5.1 Quy đổi âm – dương

- Tự cài thuật toán âm lịch Việt Nam của Hồ Ngọc Đức bằng TypeScript, đặt trong `src/shared/lunar/`. Cả client và Worker (lịch iCal) dùng chung. Phần thiên văn giữ đúng như bản gốc `amlich-aa98.js` để kết quả khớp với các lịch Việt Nam phổ biến.
- **Không** dùng thư viện âm lịch Trung Quốc (UTC+8) cho ngày từ 1968 trở đi: có những năm lệch ngày so với lịch Việt Nam, ví dụ Tết 1985 lệch một tháng, Tết 2007 lệch một ngày.
- **Mốc lịch sử 1968:** theo quyết định ngày 8/8/1967 của Chính phủ VNDCCH, âm lịch tính theo múi giờ 7 từ năm 1968. Trước đó âm lịch ở Việt Nam theo lịch Trung Quốc, nên app tính ngày trước 1968 theo múi giờ 8. Đây là lý do Tết Mậu Thân miền Bắc ăn ngày 29/1/1968, miền Nam ngày 30/1/1968. Miền Nam dùng lịch cũ đến 1975, nên mốc này để trong cài đặt (mặc định 1968, dòng họ ở miền Nam có thể chọn 1976). Điều này quan trọng khi đổi ngày mất dương lịch của các cụ mất trước 1968 ra ngày giỗ âm lịch.
- Khoảng năm quy đổi: 1800–2199. Trước 1800 lịch dùng ở Việt Nam khác cách tính hiện đại, nên app chỉ hiện ngày như đã ghi, không quy đổi.
- Kiểm thử: bảng ngày Tết và tháng nhuận 1900–2100 sinh từ bản gốc của Hồ Ngọc Đức, quy đổi hai chiều cho từng ngày 1900–2100, các ngày lễ đã biết.

### 5.2 Quy tắc ngày giỗ

Đây là quy tắc mặc định, admin chỉnh được trong cài đặt.

- Ngày giỗ là ngày/tháng âm lịch của ngày mất, lặp lại hằng năm.
- Mất vào tháng nhuận thì làm giỗ vào tháng thường cùng số.
- Mất ngày 30 mà năm đó tháng chỉ có 29 ngày thì làm giỗ ngày 29 (ngày cuối tháng).
- Hiện thêm ngày **tiên thường** (một ngày trước ngày giỗ).
- Nếu chỉ nhập ngày mất dương lịch đầy đủ, app tự đổi ra âm lịch. Nếu không đủ ngày và tháng, hiện "chưa rõ ngày giỗ".

### 5.3 Nhắc giỗ

- Trang "Giỗ sắp tới": các ngày giỗ trong 30 hoặc 90 ngày tới, xem theo tháng, lọc được theo chi.
- Link lịch iCal riêng cho mỗi người dùng: `/cal/<token>.ics`. Vì iCal không lặp được theo âm lịch, app liệt kê từng ngày giỗ từ năm nay đến 3 năm sau.
  - Tiêu đề sự kiện, ví dụ: "Giỗ cụ Nguyễn Văn A (đời 3) – 12/3 âm lịch".
  - Có lời nhắc trước 1 ngày và trước 7 ngày. Ứng dụng lịch nào bỏ qua lời nhắc trong lịch đăng ký thì người dùng tự bật thông báo cho lịch đó.
  - Token thu hồi và tạo lại được. Lịch chỉ chứa tên và ngày giỗ của người đã mất.

## 6. Đăng nhập và phân quyền

- Better Auth với đăng nhập Google. Chưa có tên miền riêng nên chưa gửi được mã OTP qua email; khi có tên miền sẽ thêm (gửi bằng Resend). Cách tạo OAuth client: [huong-dan-dang-nhap-google.md](huong-dan-dang-nhap-google.md).
- Chỉ email có trong bảng `invites` (hoặc `ADMIN_EMAIL`) mới tạo được tài khoản: hook `databaseHooks.user.create.before` của Better Auth từ chối, Google callback chuyển về `/?error=not_invited`. Người xem cần tài khoản Google (Gmail).
- Vai trò không lưu trong phiên mà tính lại ở mỗi request từ `ADMIN_EMAIL` và bảng `invites`, nên đổi quyền hay bỏ mời có hiệu lực ngay. Đã có phiên mà không còn được mời thì API trả 403, giao diện hiện trang "Tài khoản chưa được mời".
- Hai vai trò: `admin` và `viewer`. Sau này thêm `editor` phụ trách từng chi.
- Mọi đường dẫn `/api/*` đều bắt buộc đăng nhập, trừ `/api/health`, `/api/me` và `/api/auth/*`; các thao tác ghi kiểm tra quyền admin. Cookie HttpOnly, SameSite=Lax, phiên 30 ngày (tự gia hạn mỗi ngày khi còn dùng); Better Auth kiểm tra Origin với request có cookie để chống CSRF.
- Admin gốc được khai báo qua biến môi trường `ADMIN_EMAIL`: luôn là admin, không sửa hay xóa được từ giao diện. Admin không tự hạ quyền hay tự xóa mình được.
- Lời mời được ghi nhật ký (`audit_log`, entity `invite`) nhưng không tăng `data_version`, vì không đổi dữ liệu gia phả.
- Trong Worker, Better Auth được tạo cho từng request (cần `env` và D1 của request), `baseURL` lấy theo địa chỉ request nên chạy được cả `localhost` lẫn `*.workers.dev` mà không cần cấu hình thêm.

## 7. API (phác thảo)

```
GET    /api/tree                          toàn bộ persons, unions, union_children, settings (ETag = data_version)
POST   /api/persons                       admin
PATCH  /api/persons/:id                   admin
DELETE /api/persons/:id                   admin
POST   /api/unions                        admin: tạo hôn nhân
PATCH  /api/unions/:id                    admin
DELETE /api/unions/:id                    admin
POST   /api/unions/:id/children           admin: gắn con vào cặp
PATCH  /api/unions/:id/children/:childId  admin: đổi loại con (ruột/nuôi/riêng), thứ tự con
DELETE /api/unions/:id/children/:childId  admin
POST   /api/relatives                     admin: thêm vợ/chồng, con hoặc cha/mẹ cho một người, trong một lần ghi
PATCH  /api/settings                      admin
GET    /api/me                            người đang đăng nhập và vai trò ({ user: null } nếu chưa đăng nhập)
GET    /api/invites                       admin: { ownerEmail, invites }
POST   /api/invites                       admin: { email, role }
PATCH  /api/invites/:email                admin: đổi quyền
DELETE /api/invites/:email                admin: bỏ mời
GET    /api/auth/*, POST /api/auth/*      Better Auth: sign-in/social, callback/google, sign-out…
GET    /api/audit                         admin
GET    /api/export.json                   admin
POST   /api/me/calendar-token             tạo hoặc đổi link lịch của mình
GET    /cal/:token.ics                    không cần đăng nhập, xác thực bằng token
```

Mỗi thao tác ghi chạy trong một D1 batch (transaction), gồm: thay đổi dữ liệu, ghi `audit_log` và tăng `data_version`. Lỗi trả về `{ error, issues? }` với thông báo tiếng Việt (400 dữ liệu sai, 401 chưa đăng nhập, 403 không phải admin, 404 không tìm thấy, 409 trùng hoặc mâu thuẫn).

**Kết quả ghi kèm phần thay đổi.** Thao tác ghi dữ liệu gia phả trả về `{ version, data, changes }`. `changes` liệt kê các dòng đã thêm, sửa, xóa (`persons`, `unions`, `children`, và `settings` nếu đổi), sinh ra từ chính các dòng `audit_log` của lần ghi đó. Giao diện áp `changes` vào bản cây đang giữ nếu `version` đúng bằng bản đang giữ cộng 1; lệch thì tải lại `/api/tree`. Nhờ vậy mỗi lần sửa không phải đọc lại cả cây (tiết kiệm hạn mức đọc D1). Test API tự kiểm tra với mọi thao tác ghi: áp `changes` vào dữ liệu trước khi ghi phải ra đúng dữ liệu trong D1 sau khi ghi.

**`POST /api/relatives`** gom các bước "tạo người + tạo hoặc tìm cặp hôn nhân + gắn con" thành một lần ghi, để không bao giờ còn lại người "mồ côi" khi một bước bị lỗi. Người thân có thể là người mới (`person`) hoặc người đã có (`personId`), phải có đúng một trong hai.

| `relation` | Trường riêng | Cách xử lý |
| --- | --- | --- |
| `spouse` | `rank?`, `status`, `unionId?` | Tạo cặp mới với người `of`. Có `unionId` thì điền người thân vào cặp "chỉ có người `of`" đó (các con chưa rõ mẹ/cha). |
| `child` | `otherParentId` (null nếu không rõ), `kind`, `birthOrder?` | Tìm cặp `of` + `otherParentId` (hoặc cặp chỉ có `of`), chưa có thì tạo; gắn con, thứ tự con mặc định là tiếp theo. |
| `parent` | `kind` (ruột hoặc nuôi) | Nếu đã biết một cha/mẹ cùng loại thì điền người thân vào cặp đó (người thân đã là vợ/chồng của cha/mẹ kia thì chuyển con sang cặp đó); chưa biết ai thì tạo cặp mới. Đã đủ cha mẹ ruột thì báo 409. |

Các ràng buộc ở mục 3.2 (vòng lặp, một cặp cha mẹ ruột, không trùng cặp) được kiểm tra giống như khi gọi từng API riêng.

Kiểm tra vòng lặp (một người không được làm con của chính con cháu mình) dùng truy vấn đệ quy `WITH RECURSIVE` trong D1, chỉ đọc nhánh con cháu liên quan chứ không đọc cả cây, để tiết kiệm hạn mức đọc của gói miễn phí.

Bảng `calendar_tokens` được thêm ở bước 7 (lịch ngày giỗ).

### Các trang giao diện

| Đường dẫn | Trang |
| --- | --- |
| `/` | Trang chủ: thủy tổ, số người, số cặp, số đời; dữ liệu trống thì có nút "Thêm thủy tổ" |
| `/nguoi` | Danh sách: tìm không dấu, lọc người chưa nối với thủy tổ |
| `/nguoi/:id` | Hồ sơ: thông tin, ngày giỗ sắp tới, cha mẹ, anh chị em (cùng cha mẹ, cùng cha khác mẹ…), từng cuộc hôn nhân kèm các con |
| `/nguoi/moi`, `/nguoi/:id/sua` | Thêm, sửa một người (admin) |
| `/nguoi/:id/them/vo-chong`, `…/con`, `…/cha-me` | Thêm người thân: nhập người mới hoặc chọn người đã có (admin) |
| `/cai-dat` | Tên dòng họ, thủy tổ, quy tắc giỗ, mốc đổi múi giờ âm lịch (admin) |
| `/nguoi-dung` | Mời người xem, phân quyền (admin) |

Người chỉ xem không thấy nút sửa nào; mở thẳng trang của admin thì được báo "Chỉ admin mới làm được việc này". Ô nhập ngày cho chọn dương lịch hoặc âm lịch, ngày/tháng/năm đều có thể bỏ trống, có "khoảng", "trước", "sau", tháng nhuận; nhập xong hiện ngay ngày quy đổi, ngày giỗ (với ngày mất), và cảnh báo nếu ngày đó không có trong lịch (ví dụ ngày 30 của tháng âm lịch chỉ có 29 ngày).

## 8. PWA và xem offline

- Có manifest và icon để cài lên màn hình chính.
- Service worker lưu sẵn phần khung của app. Dữ liệu cây lưu trong IndexedDB, kèm `data_version`.
- Khi mở app: hiện ngay bản đã lưu, đồng thời gọi `/api/tree` với `If-None-Match`. Nếu server trả 304 (không có gì mới) thì giữ nguyên.
- Khi offline: xem được mọi thứ, các nút sửa bị khóa, có dòng báo "Đang xem bản lưu lúc …".

## 9. Sao lưu

- Cron Trigger chạy mỗi tuần: xuất toàn bộ dữ liệu ra JSON, lưu vào R2 (giữ 52 bản gần nhất).
- D1 Time Travel cho phép khôi phục về một thời điểm trước đó (gói free giữ khoảng 7 ngày).
- Admin tải file JSON về bất kỳ lúc nào. Định dạng JSON được mô tả rõ để chuyển sang app khác được; sau MVP có thêm GEDCOM.

## 10. Cấu trúc thư mục

```
giapha/
├── src/
│   ├── client/      React SPA (pages/, components/, tree/)
│   ├── worker/      Hono API, auth, cron sao lưu, lịch iCal
│   └── shared/      types, zod schemas, FlexDate, lunar/, gio.ts, generation.ts
├── migrations/      D1 SQL migrations
├── tests/e2e/       Playwright
├── docs/design.md
├── wrangler.jsonc
└── vite.config.ts
```

## 11. Kiểm thử

- Unit (Vitest): âm lịch, quy tắc giỗ, FlexDate, tính đời, layout phả đồ, tìm kiếm không dấu.
- API (@cloudflare/vitest-plugin, chạy trong workerd với D1 cục bộ): phân quyền, ràng buộc dữ liệu, nhật ký, ETag. Đăng nhập kiểm tra bằng Better Auth thật với phiên tạo sẵn trong D1 và cookie ký đúng cách.
- E2E (Playwright): giả lập đăng nhập, nhập một gia đình 3 đời có 2 vợ, xem phả đồ, xem ngày giỗ.
- Dữ liệu giả 5.000 người để thử hiệu năng phả đồ trên điện thoại.

## 12. Lộ trình triển khai

1. **Khởi tạo project:** Vite + React + Hono Worker + D1 + Drizzle + Tailwind; cấu hình lint và test.
2. **Thư viện dùng chung:** FlexDate, âm lịch, quy tắc giỗ, tính đời, tìm không dấu; viết test đầy đủ.
3. **Database và API:** migration, CRUD, `/api/tree` có ETag, nhật ký thay đổi, ràng buộc dữ liệu.
4. **Đăng nhập:** Better Auth, mời bằng email, vai trò, middleware kiểm tra quyền.
5. **Giao diện nhập liệu:** form người, thêm vợ/chồng, con, cha mẹ; trang hồ sơ.
6. **Phả đồ:** cách xem theo dòng họ (có công tắc dòng nam, thu gọn nhánh, tìm kiếm), rồi cách xem quanh một người.
7. **Ngày giỗ:** trang giỗ sắp tới, link lịch iCal.
8. **PWA và sao lưu:** xem offline, cron sao lưu ra R2, xuất JSON.
9. **Triển khai:** hướng dẫn deploy lên Cloudflare, tạo admin đầu tiên.

## 13. Rủi ro và câu hỏi còn mở

- **Người lớn tuổi không có tài khoản Google:** bản đầu chưa đăng nhập bằng email được. Nếu cần, mua tên miền (khoảng 10 USD/năm) để bật mã OTP qua email.
- **Hiệu năng phả đồ** trên điện thoại cấu hình yếu: cần thử sớm với dữ liệu giả.
- **Đổi thủy tổ** sẽ làm thay đổi số đời của mọi người; cần cảnh báo admin trước khi đổi.
