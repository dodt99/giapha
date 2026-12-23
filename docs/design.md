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
| Ai được xem | Phải đăng nhập, chỉ người có tài khoản do admin tạo |
| Ai được sửa | Một admin (thiết kế sẵn để sau thêm biên tập viên) |
| Hosting | Cloudflare (Workers + D1), gói miễn phí |
| Tên miền | Chưa có: dùng địa chỉ miễn phí `*.workers.dev` |
| Dữ liệu ban đầu | Chưa có, nhập tay từ đầu |

### Bản đầu (MVP)

1. Đăng nhập bằng tên đăng nhập và mật khẩu; admin tạo tài khoản cho người xem.
2. Thêm, sửa, xóa người. Một người có nhiều vợ/chồng, có thứ tự (vợ cả, vợ hai…). Con gắn vào đúng cặp vợ chồng. Có con nuôi, con riêng.
3. Ngày tháng nhập linh hoạt: âm hoặc dương lịch, được phép thiếu ngày/tháng/năm, ghi được "khoảng".
4. Phả đồ tương tác với hai cách xem (theo dòng họ, quanh một người) và tìm kiếm.
5. Trang hồ sơ: thông tin cá nhân, cha mẹ, vợ/chồng, con, đời thứ mấy.
6. Ngày giỗ âm lịch: danh sách giỗ sắp tới và link lịch iCal để thêm vào ứng dụng lịch trên điện thoại.
7. PWA: cài lên màn hình chính, xem được khi mất mạng.

### Sau MVP

Ảnh và tư liệu; tính cách xưng hô (A gọi B là gì); nhập/xuất GEDCOM và Excel; in phả đồ khổ lớn hoặc PDF; thông báo đẩy (push); biên tập viên phụ trách từng chi kèm quy trình duyệt; bản đồ mộ phần.

## 2. Kiến trúc

```
Trình duyệt: React SPA + Service Worker
  │  tải toàn bộ cây một lần, tính toán ngay trên máy, lưu lại để xem offline (IndexedDB)
  ▼
Cloudflare Worker (Hono)
  ├── /api/*            API dữ liệu, bắt buộc đăng nhập
  ├── /api/auth/*       Better Auth (đăng nhập bằng tên đăng nhập + mật khẩu)
  ├── /cal/<token>.ics  lịch ngày giỗ, xác thực bằng token
  └── D1 (SQLite)       dữ liệu gia phả, tài khoản, nhật ký thay đổi
```

**Nguyên tắc chính:** dữ liệu một dòng họ vài nghìn người chỉ khoảng vài trăm KB. Vì vậy client tải toàn bộ về một lần, rồi tự dựng phả đồ, tính đời, tính ngày giỗ và tìm kiếm ngay trên máy. Server chỉ còn lo lưu trữ, phân quyền và ghi nhật ký. App cũng xem được khi mất mạng (về quê, ở nhà thờ họ sóng yếu).

### Công nghệ

| Phần | Chọn | Ghi chú |
|---|---|---|
| Frontend | React + TypeScript + Vite, React Router, TanStack Query, Tailwind CSS | SPA, giao diện tiếng Việt |
| PWA | vite-plugin-pwa (Workbox, `generateSW`) | Hỏi trước khi cập nhật bản mới; bản lưu offline dùng IndexedDB qua một lớp tự viết nhỏ (§8) |
| Font chữ | Be Vietnam Pro (`@fontsource/be-vietnam-pro`) | Đóng gói kèm app, không gọi Google Fonts; mất mạng vẫn đúng font |
| Phả đồ | d3-hierarchy (layout), thẻ HTML + đường nối SVG, tự viết kéo/phóng | Tự dựng mô hình ô để xử lý nhiều vợ/chồng, ô tham chiếu và thu gọn theo chi |
| API | Hono trên Cloudflare Workers | |
| Database | D1 + Drizzle ORM, migration bằng SQL | |
| Đăng nhập | Better Auth (tên đăng nhập + mật khẩu, plugin username) | Chạy được trên Workers + D1, không cần tài khoản Google hay tên miền để gửi email |
| Kiểm tra dữ liệu | zod, dùng chung cho client và server | |
| Test | Vitest, @cloudflare/vitest-plugin, Playwright | |
| Dev và deploy | @cloudflare/vite-plugin, wrangler | Một project chạy cả SPA lẫn Worker |

### Hạn mức gói miễn phí

Số liệu theo bảng giá hiện tại của Cloudflare; cần kiểm tra lại khi triển khai.

| Tài nguyên | Hạn mức free | Ước tính sử dụng |
|---|---|---|
| Workers requests | 100.000/ngày | vài trăm/ngày |
| Workers CPU | 10 ms mỗi lần gọi | Tải lịch iCal: ~7 ms với dòng họ 500 người (1/3 có ngày mất), ~12 ms với 1.500 người (đo trên máy dev, xem mục 11) |
| D1 rows read | 5 triệu/ngày | ~7.500 dòng mỗi lần tải toàn bộ cây; chỉ ~1 dòng khi dữ liệu không đổi (nhờ ETag) |
| D1 rows written | 100.000/ngày | rất ít, chỉ admin ghi |
| D1 storage | 5 GB | dưới 10 MB |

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
calendar_tokens (token TEXT PRIMARY KEY, username TEXT UNIQUE, created_at INTEGER, last_used_at INTEGER)
audit_log       (id, at, actor, entity, entity_id, action, before_json, after_json)  -- actor: tên đăng nhập
-- và các bảng của Better Auth: auth_user (thêm username, role), auth_session, auth_account,
-- auth_verification, auth_rate_limit
```

Tài khoản nằm trong `auth_user`: `username` (chữ thường, duy nhất), `name` (tên hiển thị), `role` (`admin` | `viewer`). Better Auth bắt buộc có email nên cột `email` điền `<tên đăng nhập>@giapha.invalid` (đuôi `.invalid` dành riêng, không gửi thư được). Mật khẩu đã băm nằm ở `auth_account.password` (`provider_id = 'credential'`).

### 3.4 Tính đời thứ mấy

- Admin chọn thủy tổ (`settings.root_person_id`), thủy tổ là đời 1.
- Duyệt từ thủy tổ ra: con thì cộng 1 đời, cha mẹ thì trừ 1, vợ/chồng thì giữ nguyên. Nếu đến một người bằng nhiều đường, ưu tiên đường huyết thống đi xuống từ thủy tổ.
- Người chưa nối được tới thủy tổ được đánh dấu "chưa xác định đời" và hiện trong danh sách chờ liên kết.

## 4. Phả đồ

Có hai trang: `/pha-do` (phả đồ dòng họ) và `/pha-do/:id` (phả đồ quanh một người). Cả hai chiếm hết chiều cao màn hình, có thanh công cụ ở trên.

### 4.1 Phả đồ dòng họ (cách xem mặc định)

- Gốc là thủy tổ. Mỗi ô gồm một người trong họ và các vợ/chồng của người đó, xếp theo thứ tự, có nhãn "Vợ cả", "Vợ hai", "Chồng". Con nuôi, con riêng cũng có nhãn.
- Các con nối từ đúng cặp hôn nhân sinh ra mình, xếp theo thứ tự con. Một vợ thì đường nối đi từ khe giữa hai vợ chồng; nhiều vợ thì đi từ thẻ của từng bà. Con nuôi, con riêng nối bằng nét đứt.
- Con riêng của vợ/chồng (không có quan hệ cha mẹ với người trong họ) chỉ ghi tên, không vẽ tiếp xuống.
- Mỗi người nằm ở hàng đúng với đời đã tính (§3.4); bên trái có thước "Đời 1, Đời 2…".
- Công tắc **"Chỉ dòng nam"**: con gái vẫn hiện (kèm chồng) nhưng không vẽ tiếp xuống con cháu bên ngoại; ô của con gái ghi "n con (bên ngoại)".
- Thu gọn hoặc mở từng nhánh bằng nút `+số con` / `−` dưới ô. Mặc định mở sẵn các đời đầu sao cho phả đồ không rộng quá khoảng 2,5 lần màn hình (luôn mở ít nhất thủy tổ). Có nút "Mở tất cả" và "Thu gọn". Trạng thái thu gọn và công tắc dòng nam được nhớ trong `localStorage` của trình duyệt. Khi bấm thu gọn/mở, ô vừa bấm đứng yên tại chỗ trên màn hình, các ô khác trượt từ chỗ cũ sang chỗ mới (`animate-layout.ts`).
- Nếu một người xuất hiện ở hai chỗ (ví dụ anh em họ lấy nhau, hoặc làm con nuôi của một cặp khác trong họ), chỉ vẽ đầy đủ một lần ở chỗ gần thủy tổ nhất. Chỗ còn lại là ô tham chiếu viền đứt có dấu ↪, bấm vào để nhảy tới.
- Layout dùng `tree()` của d3-hierarchy, với khoảng cách giữa hai ô tính theo bề rộng thật của từng ô (ô có nhiều vợ thì rộng hơn). Đường nối vuông góc kiểu phả đồ truyền thống, bo tròn ở góc, mỗi nhóm con có một thanh ngang riêng.

### 4.2 Xem quanh một người

- Gốc là ô cha mẹ của người đang xem (ô này luôn mở). Người đang xem và anh chị em ruột ở cùng một hàng; người đang xem có viền đỏ.
- Phía dưới: con cháu của người đang xem, mặc định 2 đời (chọn 0–5). Nhánh của anh chị em thu gọn sẵn, bấm để mở.
- Phía trên: tổ tiên hai bên nội ngoại theo cha mẹ ruột (cha mẹ đầu tiên nếu có nhiều cặp), mặc định 3 đời (chọn 1–5), nhãn "Ông nội", "Bà ngoại", "Cụ ông", "Kỵ bà"…
- Thước bên trái ghi tên hàng theo người đang xem: Kỵ, Cụ, Ông bà, Cha mẹ, Anh chị em, Con, Cháu, Chắt, Chút, Chít.
- Số đời lưu trong đường dẫn (`?tren=3&duoi=2`) để gửi link cho người khác.

### 4.3 Thao tác chung

- Kéo bằng chuột hoặc một ngón tay; phóng to/thu nhỏ bằng con lăn, chụm hai ngón, phím `+`/`-` hoặc nút trên màn hình; phím mũi tên để di chuyển. Vuốt rồi thả thì phả đồ trượt thêm một đoạn rồi dừng, chạm vào là dừng ngay. Có nút "Xem toàn bộ phả đồ" và "Về thủy tổ" / "Về <người đang xem>".
- Tìm theo tên, gõ không dấu vẫn ra ("nguyen van a" tìm được "Nguyễn Văn A"). Chọn kết quả thì app mở nhánh chứa người đó, trượt tới và làm nổi bật ô. Nếu người đó không có trên phả đồ (bị ẩn vì "Chỉ dòng nam", hoặc chưa nối được với thủy tổ) thì báo và gợi ý "Hiện cả bên ngoại" hoặc "Xem quanh người này".
- Bấm vào ô mở thẻ thông tin (trên điện thoại là tấm trượt lên từ cạnh dưới; ô nằm dưới tấm này thì phả đồ tự dời lên để vẫn thấy ô): tên, đời, năm sinh – mất, ngày giỗ và lần giỗ tới, nút "Xem hồ sơ", "Quanh người này". Admin có thêm: sửa, thêm vợ/chồng, thêm con, thêm cha mẹ. Thêm/sửa xong app quay lại phả đồ (tham số `?ve=`), trượt tới người vừa thêm/sửa (`?nguoi=<id>`) và báo "Đã thêm …".
- Màu sắc: vạch nhỏ bên trái màu chàm `#235f96` cho nam, màu sen `#d86a8e` cho nữ, xám khi chưa rõ (hai màu đã thử với các dạng mù màu); người đã mất có nền xám. Màn hình rộng có chú thích màu ở góc dưới.
- Vẽ bằng thẻ HTML đặt tuyệt đối trong một lớp được dịch/phóng bằng CSS `transform`, đường nối là một lớp SVG. Kéo và phóng chỉ đổi `transform` của lớp đó, không vẽ lại React. Chỉ vẽ các ô nằm trong vùng nhìn thấy cộng thêm một khoảng đệm; khi kéo ra ngoài vùng đó mới tính lại.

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

**Trang "Ngày giỗ" (`/ngay-gio`)**

- Xem 30 ngày tới (mặc định), 90 ngày tới, hoặc theo tháng. Cách xem theo tháng có lịch tháng (thứ hai đầu tuần), mỗi ô ghi ngày dương, ngày âm (mùng 1 ghi cả tháng) và số người có giỗ; bấm vào ô thì cuộn tới ngày đó trong danh sách.
- Danh sách gom theo ngày: thứ, ngày dương, ngày âm của chính ngày giỗ, "còn n ngày". Mỗi người có đời, nhãn "giỗ đầu" / "giỗ hết" (năm thứ 1, 2), quan hệ nếu là vợ/chồng của người trong họ ("Vợ cả của Nguyễn Văn A"), ngày mất âm lịch kèm năm can chi, năm thứ mấy, ngày tiên thường.
- Lọc theo chi: chọn người đứng đầu chi (gợi ý sẵn các con của thủy tổ, hoặc tìm bất kỳ ai). Chi gồm người đó, con cháu ruột và nuôi (không tính con riêng của vợ/chồng) và vợ/chồng của họ.
- Cuối trang liệt kê những người đã mất mà chưa đủ ngày, tháng mất để admin bổ sung.
- Cách xem và chi nằm trong đường dẫn: `?xem=30|90|thang&thang=2026-12&chi=<id>`.
- Trang chủ có khung "Giỗ sắp tới": các lần giỗ trong 30 ngày tới (tối đa 6).

**Link lịch iCal**

- Mỗi người dùng (cả người chỉ xem) tự tạo link riêng `/cal/<token>.ics` ở trang Ngày giỗ, kèm nút sao chép, "Thêm vào Google Calendar" (`calendar.google.com/calendar/render?cid=webcal://…`), "Mở bằng ứng dụng lịch" (`webcal://…`) và hướng dẫn. Token là 24 byte ngẫu nhiên (32 ký tự base64url), lưu trong bảng `calendar_tokens` (mỗi tài khoản một dòng, kèm lần dùng gần nhất). Đổi link thì token cũ hết dùng được; tắt link thì xóa dòng. Admin xóa tài khoản của một người thì link của người đó cũng bị xóa; mỗi lần tải lịch đều kiểm tra tài khoản chủ link còn.
- `?chi=<id>` chỉ lấy ngày giỗ trong một chi (trang Ngày giỗ đang lọc chi thì link mặc định có tham số này).
- Vì iCal không lặp được theo âm lịch, app liệt kê từng lần giỗ **từ đầu tháng trước đến hết tháng thứ 12 sau tháng này**. Lịch đặt `REFRESH-INTERVAL` 12 giờ nên khoảng thời gian tự trượt theo. (Bản thiết kế đầu định liệt kê 4 năm; đã rút ngắn vì giới hạn CPU, xem mục 2.)
- Mỗi lần giỗ là một sự kiện cả ngày, `UID` = `gio-<người>-<năm âm>@giapha` để ứng dụng lịch cập nhật đúng sự kiện khi dữ liệu đổi.
  - Tiêu đề: "Giỗ Nguyễn Văn A (đời 3) – 12/3 âm lịch"; năm thứ 1, 2 thì "Giỗ đầu…", "Giỗ hết…". Không thêm "cụ", "ông", "bà" vì cách gọi tùy tuổi và vai vế.
  - Mô tả: ngày mất âm lịch kèm năm can chi, năm thứ mấy, ngày tiên thường, link tới hồ sơ (cần đăng nhập mới xem được).
  - Lời nhắc 9 giờ sáng trước 7 ngày và trước 1 ngày. Google Calendar thường bỏ qua lời nhắc của lịch đăng ký bằng link; lịch iPhone, máy Mac giữ được nếu khi đăng ký tắt mục "Xóa cảnh báo". Trang Ngày giỗ ghi rõ điều này.
  - Lịch chỉ chứa tên, đời và ngày giỗ của người đã mất; không có quan hệ, ghi chú, nơi an táng hay thông tin người còn sống.
- `ETag` = phiên bản dữ liệu + ngày đầu của khoảng thời gian + chi, nên ứng dụng lịch hỏi lại mà dữ liệu chưa đổi thì nhận 304 (chỉ đọc vài dòng D1).
- Ngày "hôm nay" của Worker tính theo giờ Việt Nam (UTC+7).

## 6. Đăng nhập và phân quyền

- Better Auth với plugin `username`: đăng nhập bằng tên đăng nhập và mật khẩu (`POST /api/auth/sign-in/username`). Không đăng nhập bằng email, không tự đăng ký: admin tạo tài khoản. Trước đây (đến bước 9) đăng nhập bằng Google và mời bằng email; migration `0003_username_auth` bỏ bảng `invites`, xóa tài khoản Google, phiên và link lịch cũ.
- Chỉ cho gọi 3 đường dẫn của Better Auth: `sign-in/username`, `sign-out`, `change-password`; các đường dẫn khác (đăng ký, đăng nhập email, sửa tài khoản…) trả 404. Lỗi của Better Auth được đổi sang `{ error }` tiếng Việt giống API của app ("Sai tên đăng nhập hoặc mật khẩu." cho cả sai mật khẩu lẫn không có tài khoản).
- Tên đăng nhập: 3–30 ký tự `a-z 0-9 . _`, lưu chữ thường, đăng nhập không phân biệt hoa thường. Mật khẩu: 8–128 ký tự, chuẩn hóa Unicode NFKC trước khi băm (chữ có dấu gõ kiểu dựng sẵn hay tổ hợp đều khớp).
- **Băm mật khẩu:** PBKDF2-SHA256 của Web Crypto, 50.000 vòng, salt 16 byte, lưu dạng `pbkdf2-sha256$<vòng>$<salt>$<khóa>` (`src/worker/auth/password.ts`). Không dùng scrypt mặc định của Better Auth vì mỗi lần băm tốn khoảng 65 ms CPU, quá giới hạn 10 ms của gói Workers miễn phí; PBKDF2 50.000 vòng tốn khoảng 6–7 ms. Số vòng ghi trong từng chuỗi băm nên tăng được sau này (Workers cho tối đa 100.000) mà mật khẩu cũ vẫn dùng được.
- **Chống dò mật khẩu:** rate limit của Better Auth lưu trong D1 (bảng `auth_rate_limit`, vì Worker có nhiều bản chạy song song): mỗi địa chỉ IP (`cf-connecting-ip`) gọi `sign-in/username` tối đa 10 lần, quá thì trả 429 cho tới khi ngừng thử 5 phút; `change-password` 3 lần trong 10 giây. Người dùng chung một mạng Wi-Fi tính chung một IP.
- **Admin gốc:** khai báo bằng secret `ADMIN_USERNAME` và `ADMIN_PASSWORD`; luôn là admin, không sửa, đặt lại mật khẩu hay xóa được từ giao diện. Lần đầu đăng nhập, hook `hooks.before` của Better Auth tạo tài khoản trong `auth_user`; cột mật khẩu không chứa chuỗi băm mà chứa dấu hiệu `admin-password-secret:<tên đăng nhập>`, khi kiểm tra thì so (thời gian không đổi) với `ADMIN_PASSWORD`. Nhờ vậy đổi secret là đổi mật khẩu, kể cả khi quên, và không tốn CPU băm. Dấu hiệu chỉ khớp khi tên đăng nhập vẫn là `ADMIN_USERNAME`: đổi `ADMIN_USERNAME` thì tài khoản admin gốc cũ không đăng nhập bằng `ADMIN_PASSWORD` được nữa (còn lại như một admin thường, admin khác đặt lại mật khẩu hoặc xóa). Tài khoản thường trùng tên với `ADMIN_USERNAME` thì mật khẩu cũ bị thay bằng dấu hiệu. Admin gốc không đổi mật khẩu trong app (`change-password` trả 400 hướng dẫn dùng `wrangler secret put`).
- **Quản lý tài khoản** (admin, trang Người dùng): tạo (tên đăng nhập, tên hiển thị, mật khẩu ban đầu, quyền), đổi quyền, đổi tên hiển thị, đặt lại mật khẩu (đăng xuất mọi phiên của người đó), xóa (xóa luôn phiên và link lịch). Admin không tự hạ quyền, tự đặt lại mật khẩu hay tự xóa mình được. Mỗi người tự đổi mật khẩu ở trang Tài khoản (cần mật khẩu hiện tại; các máy khác bị đăng xuất).
- Không lưu tạm phiên trong cookie (`cookieCache` tắt): mỗi request đọc phiên và tài khoản từ D1, nên đổi quyền, đặt lại mật khẩu hay xóa tài khoản có hiệu lực ngay với phiên đang mở. Phiên của tài khoản đã bị xóa coi như chưa đăng nhập (401, giao diện hiện trang đăng nhập).
- Hai vai trò: `admin` và `viewer`. Sau này thêm `editor` phụ trách từng chi.
- Mọi đường dẫn `/api/*` đều bắt buộc đăng nhập, trừ `/api/health`, `/api/me` và `/api/auth/*`; các thao tác ghi kiểm tra quyền admin. Cookie HttpOnly, SameSite=Lax, phiên 30 ngày (tự gia hạn mỗi ngày khi còn dùng); Better Auth kiểm tra Origin với request có cookie để chống CSRF.
- Thao tác với tài khoản được ghi nhật ký (`audit_log`, entity `user`, không có mật khẩu) nhưng không tăng `data_version`, vì không đổi dữ liệu gia phả. Mục `invite` cũ (thời mời bằng email) vẫn giữ trong nhật ký.
- Trong Worker, Better Auth được tạo cho từng request (cần `env` và D1 của request), `baseURL` lấy theo địa chỉ request nên chạy được cả `localhost` lẫn `*.workers.dev` (và tên miền riêng sau này) mà không cần cấu hình thêm.
- Ba secret bắt buộc: `BETTER_AUTH_SECRET`, `ADMIN_USERNAME`, `ADMIN_PASSWORD`. Thiếu admin gốc thì không ai tạo được tài khoản, nên cũng tính là chưa cấu hình xong: đăng nhập báo "Chưa cấu hình đăng nhập (thiếu …)".
- Header bảo mật cho trang và file tĩnh (`public/_headers`): Content-Security-Policy chỉ cho tải từ chính app, `frame-ancestors 'none'` và `X-Frame-Options: DENY` chống nhúng vào trang khác, `nosniff`, `Referrer-Policy`, `Permissions-Policy` tắt camera, micro, vị trí.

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
GET    /api/health                        không cần đăng nhập: { ok, database: ok|not-migrated|error, missingSecrets }; 503 nếu chưa sẵn sàng
GET    /api/me                            người đang đăng nhập: { user: { username, name, role, owner } | null }
GET    /api/users                         admin: { ownerUsername, users }
POST   /api/users                         admin: { username, name?, password, role } → tạo tài khoản
PATCH  /api/users/:username               admin: { role?, name? }
POST   /api/users/:username/password      admin: { password } → đặt lại mật khẩu, đăng xuất người đó
DELETE /api/users/:username               admin: xóa tài khoản
POST   /api/auth/sign-in/username         Better Auth: { username, password } → cookie phiên
POST   /api/auth/sign-out                 Better Auth
POST   /api/auth/change-password          Better Auth: { currentPassword, newPassword, revokeOtherSessions }
GET    /api/audit                         admin
GET    /api/export.json                   admin: tải toàn bộ dữ liệu (định dạng ở §9)
GET    /api/me/calendar-token             link lịch của mình: { calendar: { token, createdAt, lastUsedAt } | null }
POST   /api/me/calendar-token             tạo hoặc đổi link lịch của mình (link cũ hết dùng được)
DELETE /api/me/calendar-token             tắt link lịch của mình
GET    /cal/:token.ics[?chi=<id>]         không cần đăng nhập, xác thực bằng token; 304 nếu ETag khớp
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

Bảng `calendar_tokens` (`token` khóa chính, `username` duy nhất, `created_at`, `last_used_at`) thêm ở bước 7 (migration `0002_calendar_tokens`; cột `email` đổi thành `username` ở `0003_username_auth`). `last_used_at` chỉ cập nhật khi đã cũ hơn một giờ để đỡ tốn lượt ghi D1.

### Giao diện chung

- **Nguyên tắc:** nền gần trắng, chữ và nút chính màu mực đen, màu đỏ son `#9c2a1c` chỉ dùng để nhấn. Màu, font, hiệu ứng khai báo ở `src/client/index.css`; nút, ô nhập, hộp thoại dùng chung ở `src/client/components/`.
- **Logo:** chấm tròn là thủy tổ, đường cong là mái đình, cũng là đường nối trên phả đồ, ba chấm dưới là con cháu. Hình gốc là `public/favicon.svg`; `components/Logo.tsx` và màn hình chờ trong `index.html` dùng cùng nét vẽ, sửa thì sửa cả ba rồi xuất lại các file PNG trong `public/icons/`.
- **Điều hướng:** bốn mục chính (Trang chủ, Phả đồ, Ngày giỗ, Danh sách) ở thanh trên cùng, trên điện thoại là thanh dưới cùng. Tài khoản, Cài đặt, Người dùng và Đăng xuất nằm trong menu mở từ tên mình ở góc trên bên phải.
- **Hiệu ứng:** chuyển trang bằng View Transitions, quay lại thì về đúng chỗ đang cuộn. Máy bật "giảm chuyển động" (`prefers-reduced-motion`) thì tắt hết hiệu ứng.
- Hỏi lại trước khi xóa bằng hộp thoại của app (`useConfirm()`), không dùng `window.confirm`.

### Các trang giao diện

| Đường dẫn | Trang |
| --- | --- |
| `/` | Trang chủ: thủy tổ, số người, số cặp, số đời; dữ liệu trống thì có nút "Thêm thủy tổ" |
| `/nguoi` | Danh sách: tìm không dấu, lọc người chưa nối với thủy tổ |
| `/nguoi/:id` | Hồ sơ: thông tin, ngày giỗ sắp tới, cha mẹ, anh chị em (cùng cha mẹ, cùng cha khác mẹ…), từng cuộc hôn nhân kèm các con |
| `/pha-do` | Phả đồ dòng họ (§4.1); `?nguoi=<id>` mở tới và làm nổi bật một người |
| `/pha-do/:id?tren=3&duoi=2` | Phả đồ quanh một người (§4.2): số đời phía trên, phía dưới |
| `/ngay-gio?xem=30\|90\|thang&thang=&chi=` | Ngày giỗ (§5.3): giỗ sắp tới, lịch tháng, lọc theo chi, link lịch iCal |
| `/nguoi/moi`, `/nguoi/:id/sua` | Thêm, sửa một người (admin) |
| `/nguoi/:id/them/vo-chong`, `…/con`, `…/cha-me` | Thêm người thân: nhập người mới hoặc chọn người đã có (admin). Mở từ phả đồ thì có `?ve=<đường dẫn phả đồ>` để lưu xong quay lại đúng chỗ (chỉ nhận đường dẫn bắt đầu bằng `/pha-do`) |
| `/cai-dat` | Tên dòng họ, thủy tổ, quy tắc giỗ, mốc đổi múi giờ âm lịch, nút **Tải dữ liệu (JSON)** (admin) |
| `/nguoi-dung` | Tạo tài khoản, phân quyền, đổi tên, đặt lại mật khẩu, xóa (admin) |
| `/tai-khoan` | Tài khoản của mình, đổi mật khẩu (menu ở góc trên bên phải) |

Người chỉ xem không thấy nút sửa nào; mở thẳng trang của admin thì được báo "Chỉ admin mới làm được việc này". Ô nhập ngày cho chọn dương lịch hoặc âm lịch, ngày/tháng/năm đều có thể bỏ trống, có "khoảng", "trước", "sau", tháng nhuận; nhập xong hiện ngay ngày quy đổi, ngày giỗ (với ngày mất), và cảnh báo nếu ngày đó không có trong lịch (ví dụ ngày 30 của tháng âm lịch chỉ có 29 ngày).

## 8. PWA và xem offline

- **Cài lên màn hình chính:** `manifest.webmanifest` (tên "Gia phả", `display: standalone`, nền `#fafaf9`), icon 192/512 px, icon maskable cho Android và `apple-touch-icon` cho iPhone (vẽ từ `favicon.svg`, nằm trong `public/icons/`).
- **Service worker** (vite-plugin-pwa, `generateSW`): lưu sẵn phần khung app (HTML, JS, CSS, font, icon). Mọi đường dẫn trang đều trả `index.html` từ bộ nhớ, trừ `/api/*` (gồm cả đăng nhập) và `/cal/*` luôn đi thẳng tới Worker. Service worker không lưu dữ liệu API.
- **Cập nhật:** có bản mới thì hiện hộp "Đã có phiên bản mới của app" với nút **Cập nhật** / **Để sau**, không tự tải lại trang để khỏi mất phần đang nhập dở. App mở lâu (đã cài lên màn hình chính) tự hỏi bản mới mỗi giờ. Lần đầu cài xong service worker thì báo "App đã sẵn sàng: lần sau không có mạng vẫn mở được".
- **Bản lưu dữ liệu** (`src/client/offline/`): IndexedDB `giapha`, kho `kv`, hai khóa: `tree` (toàn bộ TreeData) và `meta` (người đang đăng nhập, `treeVersion`, thời điểm máy chủ xác nhận lần cuối). Hai khóa ghi trong cùng một giao dịch; khi mở, `tree` phải khớp `treeVersion` mới dùng. Ghi sau mỗi lần dữ liệu trong React Query đổi (tải về, 304, áp `changes` sau khi sửa), gom trong 0,8 giây; khi máy chủ chỉ xác nhận (304) thì chỉ ghi lại `meta`, không ghi lại cả cây.
- **Mở app:** đọc bản lưu (chờ tối đa 1,5 giây; trình duyệt chặn IndexedDB thì bỏ qua) rồi hiện ngay. Bản lưu cũ hơn 60 giây thì gọi `/api/tree` với `If-None-Match: "v<data_version>"`; gửi tiêu đề này thì trình duyệt không dùng bộ nhớ đệm HTTP, máy chủ trả 304 là giữ nguyên bản đang có.
- **Không có mạng:** "không có mạng" là trình duyệt báo offline, hoặc lần gọi API gần nhất không tới được máy chủ. Khi đó:
  - Dưới thanh trên cùng có dòng "Không có mạng. Đang xem bản lưu lúc 08:18 ngày 15/12/2026", kèm nút **Thử lại**.
  - Các nút thêm, sửa, xóa bị ẩn (`useCanEdit()` = admin và đang có mạng).
  - Form đang mở dở vẫn giữ nguyên, có dòng báo chưa lưu được. Bấm lưu thì báo lỗi ngay ("Không kết nối được máy chủ"), không xếp hàng gửi sau (`networkMode: 'always'` cho mutation), có mạng lại thì bấm lưu lần nữa.
  - Máy chưa có bản lưu thì báo cần có mạng để tải lần đầu.
- **Xóa bản lưu:** khi máy chủ trả `user: null` (đăng xuất, hết phiên) hoặc `role: null` (bị bỏ quyền). Đăng xuất cần có mạng.

## 9. Xuất dữ liệu và khôi phục

**Xuất JSON** (nút **Tải dữ liệu (JSON)** ở trang Cài đặt, `GET /api/export.json`, admin; `GiaphaExport`, `formatVersion` 1): toàn bộ gia phả trong một file, dùng được để chuyển sang app khác; GEDCOM để sau MVP.

```jsonc
{
  "format": "giapha-export",
  "formatVersion": 1,
  "exportedAt": "2026-12-19T19:17:00.000Z",   // UTC
  "version": 123,                               // data_version
  "persons": [{ "id", "fullName", "commonName", "otherNames",
                "gender": "male|female|unknown", "living": "alive|deceased|unknown",
                "birth": FlexDate | null, "death": FlexDate | null,   // §3.1
                "burialPlace", "notes", "createdAt", "updatedAt" }],  // thời điểm: mili giây
  "unions":   [{ "id", "partner1Id", "partner2Id" /* null: chưa rõ */, "partner1Rank", "partner2Rank",
                "status": "married|divorced|widowed|unknown", "startDate": FlexDate | null,
                "notes", "createdAt", "updatedAt" }],
  "children": [{ "unionId", "childId", "kind": "biological|adopted|step", "birthOrder" }],
  "settings": { "clanName", "rootPersonId",
                "gioRules": { "leapMonth": "regular|leap-if-exists", "missingDay30": "last-day|next-day" },
                "calendarCutoverYear": 1968 }
}
```

File xuất không chứa tài khoản, mật khẩu, link lịch và nhật ký thay đổi.

**Khôi phục** khi sửa, xóa nhầm trong vòng 7 ngày (gói free): D1 Time Travel đưa cả database về một thời điểm (lệnh cụ thể trong README). Sau đó tăng `data_version` vượt số cũ, vì Time Travel làm phiên bản lùi lại; máy nào đang giữ bản có số phiên bản lớn hơn sẽ nhận 304 sai cho tới khi phiên bản vượt qua số đó.

## 10. Cấu trúc thư mục

```
giapha/
├── src/
│   ├── client/      React SPA (pages/, components/, chart/ = phả đồ, offline/ = bản lưu IndexedDB, trạng thái mạng)
│   ├── worker/      Hono API, auth, lịch iCal (ical.ts, services/calendar.ts)
│   └── shared/      types, zod schemas, FlexDate, lunar/, gio.ts, gio-list.ts, generation.ts
├── public/icons/    icon PWA
├── scripts/         check-deploy.ts: kiểm tra wrangler.jsonc trước khi deploy
├── migrations/      D1 SQL migrations
├── tests/e2e/       Playwright
├── docs/design.md
├── wrangler.jsonc
└── vite.config.ts
```

## 11. Kiểm thử

- Unit (Vitest): âm lịch, quy tắc giỗ, FlexDate, tính đời, layout phả đồ, tìm kiếm không dấu.
- API (@cloudflare/vitest-plugin, chạy trong workerd với D1 cục bộ): phân quyền, ràng buộc dữ liệu, nhật ký, ETag. Đăng nhập kiểm tra bằng Better Auth thật: đăng nhập đúng/sai, admin gốc và đổi secret, đổi mật khẩu, rate limit, CSRF, chặn đăng ký; băm mật khẩu có test riêng.
- Bản lưu offline (Vitest + fake-indexeddb): ghi và đọc lại, chỉ ghi lại cả cây khi dữ liệu đổi, xóa khi đăng xuất hoặc tài khoản bị xóa, bỏ qua cây không khớp phiên bản, gửi `If-None-Match` và giữ bản cũ khi nhận 304.
- E2E (Playwright): giả lập đăng nhập, nhập một gia đình 3 đời có 2 vợ, xem phả đồ, xem ngày giỗ.
- PWA, kiểm tra trên bản build (`vite preview`) ở bước 8: manifest và service worker; tải lại gửi `If-None-Match` và nhận 304; tắt mạng vẫn mở được trang chủ, danh sách, hồ sơ, phả đồ; nút sửa ẩn; form giữ nguyên khi lưu lỗi; có mạng lại thì dòng báo biến mất; build bản mới thì hiện hộp cập nhật, bấm **Cập nhật** chạy bản mới; đăng xuất xóa sạch IndexedDB.
- Dữ liệu giả 5.000 người để thử hiệu năng phả đồ trên điện thoại. Kết quả đo ở bước 6 (3.538 người trong họ, phần còn lại là vợ/chồng và người chưa nối):

  | | Máy tính | Điện thoại (CPU chậm 4 lần) |
  | --- | --- | --- |
  | Mở trang lần đầu (tính layout + vẽ) | 0,33 giây | 1,3 giây |
  | Bấm "Mở tất cả" | 0,18 giây | |
  | Kéo phả đồ | 60 khung hình/giây | 60 khung hình/giây, không khung nào bị giật |
  | Tìm và trượt tới một người | 0,18 giây | 0,6 giây |

- Thời gian tạo file lịch iCal (bước 7, Node trên máy dev, chưa tính đọc D1):

  | Dữ liệu | Thời gian | Số sự kiện | Dung lượng |
  | --- | --- | --- | --- |
  | 500 người, 1/3 có ngày mất | ~7 ms | 201 | 139 KB |
  | 1.500 người, 1/3 có ngày mất | ~10–12 ms | 593 | 409 KB |
  | 5.000 người, 1/3 có ngày mất | ~30 ms | 1.964 | 1,4 MB |
  | 5.000 người, ai cũng có ngày mất | ~105 ms | 5.931 | 4 MB |

  Bản đầu liệt kê 4 năm, mất ~0,7 giây và 14 MB với 5.000 người; sau khi rút còn khoảng 13 tháng, gập dòng theo byte nhanh hơn và chỉ đọc các cột cần thiết thì được như bảng trên.

## 12. Lộ trình triển khai

1. **Khởi tạo project:** Vite + React + Hono Worker + D1 + Drizzle + Tailwind; cấu hình lint và test.
2. **Thư viện dùng chung:** FlexDate, âm lịch, quy tắc giỗ, tính đời, tìm không dấu; viết test đầy đủ.
3. **Database và API:** migration, CRUD, `/api/tree` có ETag, nhật ký thay đổi, ràng buộc dữ liệu.
4. **Đăng nhập:** Better Auth, vai trò, middleware kiểm tra quyền. Ban đầu đăng nhập Google và mời bằng email; sau bước 9 đổi sang tên đăng nhập và mật khẩu (§6).
5. **Giao diện nhập liệu:** form người, thêm vợ/chồng, con, cha mẹ; trang hồ sơ.
6. **Phả đồ:** cách xem theo dòng họ (có công tắc dòng nam, thu gọn nhánh, tìm kiếm), rồi cách xem quanh một người.
7. **Ngày giỗ:** trang giỗ sắp tới, link lịch iCal.
8. **PWA:** cài lên màn hình chính, xem offline.
9. **Triển khai:** hướng dẫn deploy lên Cloudflare, tạo admin đầu tiên ([huong-dan-trien-khai.md](huong-dan-trien-khai.md)). `npm run deploy` kiểm tra `wrangler.jsonc` (còn để `database_id` toàn số 0 thì dừng), build, chạy migration lên D1 rồi deploy; `/api/health` cho biết còn thiếu gì; trang chủ của admin khi chưa có dữ liệu hiện mục **Bắt đầu**.

## 13. Rủi ro và câu hỏi còn mở

- **Mật khẩu yếu, gửi mật khẩu qua tin nhắn:** admin tạo và gửi mật khẩu ban đầu cho từng người; nên dặn mọi người tự đổi mật khẩu sau lần đăng nhập đầu. Rate limit theo IP chỉ làm chậm việc dò mật khẩu, không chặn hẳn người dò từ nhiều IP.
- **Hiệu năng phả đồ** trên điện thoại cấu hình yếu: cần thử sớm với dữ liệu giả.
- **Đổi thủy tổ** sẽ làm thay đổi số đời của mọi người; cần cảnh báo admin trước khi đổi.
- **Giới hạn CPU 10 ms của gói miễn phí:** dòng họ trên khoảng 1.000–1.500 người có ngày mất thì lần tải lịch iCal (và `/api/tree`) có thể vượt giới hạn. Cách xử lý: dùng link lịch theo chi (`?chi=`), hoặc chuyển Workers sang gói trả phí (5 USD/tháng, giới hạn CPU cao hơn nhiều).
- **Safari xóa dữ liệu trang web:** Safari có thể xóa IndexedDB của trang không dùng 7 ngày; app đã cài lên màn hình chính thì không bị. Bị xóa thì lần sau cần có mạng để tải lại.
- **Lời nhắc trong lịch đăng ký:** Google Calendar thường bỏ qua lời nhắc (VALARM) của lịch đăng ký bằng link, nên người dùng Google Calendar có thể không được báo trước.
