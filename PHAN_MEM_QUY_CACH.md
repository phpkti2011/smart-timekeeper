# 📋 TÀI LIỆU QUY CÁCH, LOGIC & NGUYÊN TẮC PHẦN MỀM CHẤM CÔNG P&D

> **Phiên bản:** 4.3 | **Cập nhật:** 23/09/2026  
> **Công nghệ:** React + TypeScript + Vite + Supabase (PostgreSQL) + Gemini AI  
> **Tác giả:** Phạm Hồng Phúc

---

## MỤC LỤC

1. [Kiến trúc tổng quan](#1-kiến-trúc-tổng-quan)
2. [Xác thực & Phân quyền](#2-xác-thực--phân-quyền)
3. [Quy tắc chấm công](#3-quy-tắc-chấm-công)
4. [Quy tắc tăng ca (OT)](#4-quy-tắc-tăng-ca-ot)
5. [Quy tắc đi trễ](#5-quy-tắc-đi-trễ)
6. [Nghỉ phép](#6-nghỉ-phép)
   - [6b. Đổi ngày nghỉ hàng tuần](#6b-đổi-ngày-nghỉ-hàng-tuần)
   - [6c. Đổi thông tin cá nhân](#6c-đổi-thông-tin-cá-nhân)
   - [6d. Nhóm làm Chủ Nhật (A/B)](#6d-nhóm-làm-chủ-nhật-ab)
7. [Ngày lễ](#7-ngày-lễ)
8. [Tính lương](#8-tính-lương)
9. [Thưởng / Phạt](#9-thưởng--phạt)
10. [Ứng lương](#10-ứng-lương)
11. [Admin Override (Điều chỉnh thủ công)](#11-admin-override)
12. [Chốt bảng lương (Payroll Lock)](#12-chốt-bảng-lương)
13. [Thay đổi lương theo lịch sử](#13-thay-đổi-lương-theo-lịch-sử)
14. [AI Assistant](#14-ai-assistant)
15. [Realtime & Thông báo](#15-realtime--thông-báo)
16. [Xác minh vị trí (GPS/IP)](#16-xác-minh-vị-trí)
17. [Cấu trúc dữ liệu (Database)](#17-cấu-trúc-dữ-liệu)
18. [Vai trò nhân viên](#18-vai-trò-nhân-viên)
19. [Backup & Import](#19-backup--import)

---

## 1. Kiến trúc tổng quan

```
┌─────────────────────────────────────────────┐
│              Frontend (React + Vite)         │
│  App.tsx (Main) → 29 Components              │
│  Utils: attendanceCalculator, salaryCalc...  │
├─────────────────────────────────────────────┤
│              Supabase (Backend)              │
│  Auth | PostgreSQL | Realtime | Storage      │
├─────────────────────────────────────────────┤
│              Gemini AI (Optional)            │
│  Báo cáo & Chatbot thông minh               │
└─────────────────────────────────────────────┘
```

### Danh sách bảng DB chính:
| Bảng | Mô tả |
|------|-------|
| `profiles` | Thông tin nhân viên (cột `weekend_group`: nhóm làm Chủ Nhật A/B, mục 6d) |
| `attendance_logs` | Log chấm công |
| `attendance_overrides` | Điều chỉnh công thủ công |
| `requests` | Đơn OT / Trễ / Nghỉ phép / Ứng lương / Đổi ngày nghỉ (`SWAP`) / Đổi thông tin cá nhân (`PROFILE`) |
| `bonuses` | Thưởng / Phạt |
| `holidays` | Ngày lễ |
| `salary_changes` | Lịch sử thay đổi lương |
| `payroll_periods` | Bảng lương đã chốt |
| `settings` | Cấu hình GPS/IP công ty (key `company_location`, `wifi_ip`) và **lịch nhóm làm Chủ Nhật** (key `weekend_schedule`, một bản JSON — mục 6d). Chỉ Admin ghi. |
| `employee_directory` | **VIEW** danh bạ rút gọn (8 cột: id, tên, ảnh, chức vụ, trạng thái, mã NV, ngày sinh, ngày nghỉ việc — **không** lương/email/SĐT). Nhân viên thường đọc đồng nghiệp qua đây. Xem mục 2. |
| Storage `avatars` | Bucket **công khai** chứa ảnh đại diện: `{uid}/pending-{ts}.jpg` (chờ duyệt) và `{uid}/{ts}.jpg` (đã duyệt / Admin đổi). Xem mục 6c. |

### Tải dữ liệu theo tháng
- Lúc mở app: chỉ tải **tháng hiện tại** (từ ngày 1). Riêng đơn chờ duyệt, đơn nghỉ và đơn đổi ngày nghỉ cả năm, ngày lễ, lịch sử lương vẫn tải sẵn vì ít dòng và cần cho phép năm, lịch.
- Xem tháng nào ở **Tác vụ, Lịch sử, Duyệt đơn, Nhân sự → chi tiết, Lương** thì app tải tháng đó (`fetchMonthData`). Tháng đã tải không tải lại cho tới khi làm mới.
- **Cảnh báo trễ 3/6 tháng liên tiếp** (Tác vụ, Báo cáo trễ, Nhân sự → chi tiết, Lương của NV) cần số lần trễ 5 tháng trước. Các tháng đó chỉ tải **bản rút gọn**: log chấm công 4 cột (id, nhân viên, loại, giờ) + đơn + sửa công, không tải thưởng/phạt. Đủ để đếm trễ y hệt bản đầy đủ. Mở xem hẳn tháng đó thì bản đầy đủ thay bản rút gọn.
- Bấm làm mới (hoặc thao tác tự đồng bộ lại) thì xoá dữ liệu tháng cũ và tải lại; lần tải tháng cũ đang chạy dở bị bỏ để không ghép dữ liệu cũ.
- Chi tiết khi tải một tháng:
  - Log chấm công, thưởng/phạt, sửa công: tải **có phân trang**. Supabase trả tối đa 1.000 dòng mỗi lần, mà cả công ty một tháng có hơn 1.000 lần chấm.
  - Đơn: lọc theo **ngày áp dụng**, không theo ngày tạo. OT/Trễ/Đổi ngày nghỉ lấy theo cột `date`; Nghỉ phép lấy theo khoảng `start_date`–`end_date` có giao với tháng; Ứng lương/Đổi thông tin lấy theo `created_at`.
  - Tải lỗi thì không đánh dấu "đã tải", mở lại tháng đó sẽ tự thử lại.

### Giao diện theo kích thước màn hình
| Khổ màn hình | Bố cục |
|------|-------|
| Điện thoại (< 768px) | Một cột rộng tối đa 448px, thanh tab dưới đáy. |
| Máy tính bảng (768–1023px) | Nội dung giãn hết chiều ngang, vẫn dùng thanh tab dưới đáy. |
| Máy tính (≥ 1024px, mốc `lg` của Tailwind) | **Thanh điều hướng bên trái** + thanh tiêu đề trắng gọn (tên trang, GPS, cấu hình, thông báo, đăng xuất); thanh dưới và dải xanh ẩn. Nội dung rộng tối đa 1600px. Các màn nhiều dữ liệu đổi sang **dạng bảng** (xem dưới). |

App tự chọn bố cục theo **độ rộng cửa sổ** (CSS), không theo loại thiết bị: thu nhỏ cửa sổ máy tính dưới 1024px là về giao diện điện thoại.

**Màn dạng bảng trên máy tính** — điện thoại vẫn dùng đúng thẻ cũ (bảng bọc `hidden lg:block`, thẻ bọc `lg:hidden`). Bảng chỉ trình bày lại số đã tính sẵn (`MonthlySalaryReport`, `DailyStats`), **không tính lại** lương/công, nên luôn khớp với thẻ và Excel.

| Màn | Component | Nội dung |
|------|-------|-------|
| Tổng quan (chỉ Admin, chỉ máy tính) | `AdminDashboard` | Ô số: NV đang làm, đã chấm công / cần chấm, đi trễ, nghỉ phép, **thực lĩnh tạm tính tháng** (cộng `netSalary` bằng đúng `calculateMonthlySalary` và danh sách NV của Tác vụ — bằng "Tổng thực lãnh cần thanh toán" trong cửa sổ Tổng kết lương), đơn chờ duyệt. Bảng chấm công hôm nay (chưa chấm lên đầu, rồi trễ). Đơn chờ, lịch nghỉ 7 ngày tới, sinh nhật tháng. Trễ / nghỉ / ngày nghỉ tuần lấy từ `calculateDailyStats`. Admin mở trên máy tính vào thẳng tab này. NV tính = đang làm, trừ tài khoản Admin (giống bảng lương). |
| Tác vụ → Bảng Lương | `PayrollDesktopTable` | Một dòng/NV: xác nhận, đi làm, phép/lễ, công OT, lương đi làm/phép/OT, phụ cấp, thưởng, phạt trễ, phạt khác, BHXH 8%, BHYT 1,5%, BHTN 1%, trước ứng, đã ứng, **thực lĩnh** (âm thì tô đỏ + banner cảnh báo); dòng tổng; sắp xếp theo tên / công / thực lĩnh; bấm dòng xem lý do thưởng phạt + tách BHXH/BHYT/BHTN. |
| Lịch sử (NV) và Nhân sự → chi tiết → Bảng Công | `AttendanceDesktopTable` | Một dòng/ngày: 4 mốc giờ (giờ sửa tay tô đỏ), công chuẩn, công OT, tổng, ghi chú (trễ, giải trình, đơn OT, sửa tay); dòng tổng tháng; bấm dòng xem chi tiết OT, đơn trong ngày, log gốc. Cột thao tác: NV có Giải trình / Khai OT, Admin có Sửa. |
| Nhân sự | `renderEmployeeTable` trong `EmployeeManagement` | Mã NV, chức vụ, SĐT, ngày vào, HĐ, lương CB, phụ cấp, nhóm CN, thao tác; bấm dòng mở bảng công/lương. |
| Duyệt đơn | trong `RequestApproval` | Chọn nhiều, NV, loại, ngày, nội dung tóm tắt, lý do, giờ gửi/duyệt, Duyệt / Từ chối / Hoàn duyệt / Xoá ngay trên dòng. |

Danh sách tab nằm ở một chỗ (`navItems` trong `App.tsx`) cho cả thanh dưới lẫn thanh bên: thêm tab mới thì chỉ sửa ở đó (`desktopOnly: true` = chỉ hiện trên thanh bên).

---

## 2. Xác thực & Phân quyền

### Đăng ký
- Sử dụng **Supabase Auth** (email + password).
- Tài khoản mới có trạng thái mặc định: **`PENDING`** → Admin phải duyệt thành **`ACTIVE`**.
- Yêu cầu **xác thực email** trước khi đăng nhập.
- Avatar tự động tạo từ tên: `ui-avatars.com`.

### Đăng nhập
- Hỗ trợ **"Ghi nhớ tài khoản"** (lưu email/password vào `localStorage`).
- Sau khi đăng nhập → fetch profile từ bảng `profiles`.

### Trạng thái tài khoản (`UserStatus`)
| Trạng thái | Mô tả |
|------------|-------|
| `ACTIVE` | Được phép sử dụng hệ thống |
| `PENDING` | Chờ Admin duyệt |
| `LOCKED` | Bị khóa |

### Phân quyền
- **Admin**: Toàn quyền (duyệt đơn, quản lý nhân sự, cấu hình, bypass GPS, chốt lương).
- **Nhân viên thường**: Chỉ xem/chấm công/gửi đơn của chính mình. Xem và **đề nghị sửa**
  hồ sơ cá nhân (mục 6c); mọi thay đổi phải Admin duyệt.
- **Quản Lý Sản Xuất**: về dữ liệu giống nhân viên thường — **không** xem được lương của ai
  (họ chỉ cần biết ai nghỉ, thông tin đó nằm ở bảng đơn từ).

### Ai đọc được gì (RLS — từ 4.2, cần chạy `restrict_profile_salary_access.sql`)
Trước 4.2 mọi nhân viên đăng nhập đều tải về `profiles.select('*')` của cả công ty, tức là
đọc được lương cơ bản, lương BHXH của mọi người bằng DevTools. Từ 4.2:

| Dữ liệu | Chủ hồ sơ | Admin | Người khác (đã đăng nhập) |
|---|---|---|---|
| `profiles` đầy đủ (lương, phụ cấp, lương BHXH, email, SĐT) | ✅ | ✅ | ❌ |
| `employee_directory` (VIEW 8 cột, không lương/email/SĐT) | ✅ | ✅ | ✅ |
| `salary_changes`, `bonuses` | ✅ | ✅ | ❌ |
| Đơn ứng lương (`requests.type = 'ADVANCE'`) | ✅ | ✅ | ❌ |
| Đơn nghỉ / OT / trễ / đổi ngày nghỉ / đổi thông tin | ✅ | ✅ | ✅ (lịch công ty cần) |
| Ghi `profiles` (UPDATE) | ❌ | ✅ | ❌ |
| `settings` (GPS/IP, lịch nhóm làm CN) — đọc | ✅ | ✅ | ✅ |
| `settings` — ghi (từ 4.3, `add_weekend_groups.sql`) | ❌ | ✅ | ❌ |
| Ghi `bonuses` — thêm/sửa/xoá thưởng, phạt (`fix_bonuses_write_policies.sql`) | ❌ | ✅ | ❌ |
| Ghi `bonuses` — dòng xác nhận chốt lương của chính mình | ✅ (ép `amount = 0`, `type = 'BONUS'`, `reason LIKE 'CONFIRMATION:%'`) | ✅ | ❌ |

- Policy dùng hàm `public.is_admin()` (`SECURITY DEFINER`) thay vì SELECT `profiles` trực
  tiếp: policy đặt trên `profiles` mà tự đọc `profiles` sẽ gây lỗi `42P17 infinite
  recursion` và khoá cứng app.
- ⚠️ **GỠ POLICY `FOR ALL` LÀ GỠ LUÔN QUYỀN GHI.** Policy `ALL` gộp cả đọc lẫn ghi, nên
  vòng lặp "xoá policy đọc cũ" trong `restrict_profile_salary_access.sql` (lọc
  `polcmd IN ('r','*')`) lấy đi cả quyền ghi. Mỗi lần siết RLS một bảng **phải cấp lại**
  `GRANT` + policy ghi, nếu không: `INSERT` báo `42501`, còn `UPDATE`/`DELETE` hỏng **im
  lặng** (PostgREST trả về "thành công, 0 dòng"). Bẫy này đã vấp **4 lần**:
  `salary_changes` INSERT/UPDATE và `requests` (vá 02/10/2026), `bonuses` (vá 05/10/2026 bằng
  `fix_bonuses_write_policies.sql`), rồi `salary_changes` DELETE (vá cùng ngày bằng
  `add_delete_salary_change_policy.sql`). BƯỚC 9 của `fix_bonuses_write_policies.sql` có
  truy vấn quét mọi bảng đang bật RLS, đếm policy theo từng lệnh — chính nó tìm ra ca thứ
  tư. Bảng nào "có đọc, trống ghi" là ứng viên hỏng tiếp theo; chạy lại truy vấn đó sau
  mỗi lần siết RLS.
- Trong 8 vai trò ở `types.ts`, **chỉ `'Admin'`** là đặc quyền (`is_admin()` so chuỗi chính
  xác). `'Quản Lý Sản Xuất'` và `'Nhân Viên Kế Toán'` nghe như cấp quản lý nhưng với CSDL
  vẫn là nhân viên thường. Cần thêm người nhập thưởng thì **đặt role `'Admin'`** cho họ —
  mở policy theo vai trò khác là vô ích vì giao diện cũng khoá tab Nhân sự và tab Lương sau
  `isAdmin`.
- Hoàn chốt lương (nhãn "Đã chốt" → nút xoay ngược ở tab Lương) **chỉ Admin** làm được, vì
  nó xoá dòng `CONFIRMATION`. Nhân viên đã xác nhận thì không tự huỷ được — cố ý không cấp
  `DELETE` cho họ.
- Mọi lệnh xoá `bonuses` đều phải `.select()` rồi **đếm số dòng trả về** (`handleDeleteBonus`,
  `handleDeleteBonusBatch` trả `Promise<boolean>`). Lý do: nút "Cập nhật thay đổi" ở Nhập
  Thưởng Hàng Loạt xoá lô cũ rồi chèn lô mới — xoá hụt mà vẫn chèn tiếp là **thưởng nhân đôi,
  lương sai**. Nút "Hoàn chốt lương" cũng chỉ được báo thành công khi hàm trả `true`.
- VIEW `employee_directory` **cố ý không** đặt `security_invoker = true` (view phải bỏ qua
  RLS của bảng gốc). Supabase Advisor sẽ cảnh báo `security_definer_view` — **đừng "sửa cho
  hết warning"**, làm vậy danh bạ trống với mọi nhân viên và Admin ngừng nhận thông báo.
- Code chạy được với **cả hai** trạng thái DB (trước và sau khi chạy SQL): Admin đọc
  `profiles`; nhân viên đọc `employee_directory`, view chưa có thì lùi về `profiles` kèm
  `console.warn`. Hồ sơ danh bạ (`mapDirectoryRow`) gắn cờ `isDirectoryOnly`, lương để
  `undefined` (không phải 0) và **không bao giờ** đưa vào `calculateMonthlySalary`.
  `currentUser` luôn nạp bằng `mapFullProfileRow` từ dòng `profiles` của chính mình
  (`refreshCurrentUser`), không bao giờ spread từ mảng `employees`.
- Thông báo đẩy "có đơn mới" gửi cho Admin lấy danh sách Admin từ `employee_directory`
  (nhân viên thường không còn đọc được `profiles` người khác).
- Ngày sinh vẫn nằm trong danh bạ vì lịch sinh nhật công ty đang công khai sẵn.
- Thứ tự triển khai an toàn: deploy code → PHẦN A của SQL (tạo hàm + view, chưa siết) →
  đăng nhập bằng tài khoản nhân viên kiểm tra Lịch công ty còn đủ tên/ảnh/sinh nhật →
  PHẦN B (siết policy) → kiểm tra lại bằng DevTools. Cuối file SQL có khối **HOÀN TÁC**
  (5 giây, không mất dữ liệu). BƯỚC 7b (UPDATE `requests` chỉ Admin) chỉ chạy nếu BƯỚC 0
  cho thấy policy cũ đang mở cho mọi người.

---

## 3. Quy tắc chấm công

### Giờ làm việc chuẩn

| Ca | Bắt đầu | Kết thúc | Thời lượng |
|----|---------|----------|-----------|
| **Sáng** | 08:00 | 12:00 | 4 giờ (240 phút) |
| **Chiều** | 13:30 | 17:30 | 4 giờ (240 phút) |

### 6 loại chấm công (`AttendanceType`)
| Enum | Hiển thị | Mô tả |
|------|----------|-------|
| `OT_MORNING` | Tăng ca sáng | Chấm trước 08:00 |
| `IN_MORNING` | Vào sáng | Chấm vào ca sáng |
| `OUT_MORNING` | Ra sáng | Chấm ra ca sáng |
| `OT_AFTERNOON` | Tăng ca chiều | Chấm trước 13:30 |
| `IN_AFTERNOON` | Vào chiều | Chấm vào ca chiều |
| `OUT_AFTERNOON` | Ra chiều | Chấm ra ca chiều |

### Xác minh chấm công
Nhân viên **BẮT BUỘC** phải thỏa **ít nhất 1 trong 2** điều kiện:

1. **GPS**: Khoảng cách đến công ty ≤ `allowedRadiusMeters` (mặc định 100m).
2. **IP/Wifi**: IP công cộng trùng với `allowedIpPrefix` của công ty.

> **Ngoại lệ:** Admin được bypass toàn bộ kiểm tra vị trí.

### Xử lý dữ liệu thông minh (Data Sanitization)

1. **Loại bỏ trùng lặp**: Nếu cùng loại chấm công ≤ 5 phút:
   - Loại `IN`/`OT`: Giữ **lần đầu tiên** (check-in sớm nhất).
   - Loại `OUT`: Giữ **lần cuối cùng** (check-out muộn nhất).

2. **Lọc phiên ngắn (Spam)**: Nếu IN + OUT < 5 phút → Bị loại bỏ hoàn toàn.

### Snap-to-grid (Làm tròn công)
- Nếu thời gian làm việc 1 ca nằm trong khoảng **230–250 phút** → Tự động làm tròn lên **240 phút** (tính bằng 0.5 công).
- Giúp tránh thiệt thòi cho nhân viên khi chấm công lệch vài phút.

### Tính công chuẩn (standardWorkDays)
```
standardWorkDays = (morningMinutes + afternoonMinutes) / (240 × 2)
```
- Giá trị: `0`, `0.5`, hoặc `1.0` (tối đa 1.0/ngày).

### Ngày nghỉ tuần (mặc định Chủ Nhật)
- Ngày nghỉ tuần **KHÔNG** tính công chuẩn (`standardWorkDays = 0`).
- Toàn bộ thời gian làm việc ngày nghỉ tuần → Tự động chuyển sang **OT ngày nghỉ tuần** (hệ số ×2.0, hằng `OT_MULTIPLIERS.SUNDAY`).
- Mặc định ngày nghỉ tuần là Chủ Nhật. Nhân viên có **đơn đổi ngày nghỉ** đã duyệt (mục 6b)
  thì Thứ 7 tuần đó là ngày nghỉ tuần, còn Chủ Nhật là ngày làm việc thường.
- Trong code: `DailyStats.isSunday` là Chủ Nhật **theo lịch** (chỉ để hiện nhãn/màu); mọi chỗ
  tính tiền dùng `DailyStats.isRestDay` (ngày nghỉ tuần **thực tế**, từ `resolveRestDay` trong
  `utils/restDay.ts`). Cố ý tách hai khái niệm để không còn chỗ nào hỏi thẳng `isSunday(date)`
  rồi trả ×2 cho cả Thứ 7 lẫn Chủ Nhật.

### Chống double-tap
- Biến `isProcessingAttendance` ngăn chặn gửi 2 request cùng lúc.

---

## 4. Quy tắc tăng ca (OT)

### Hệ số OT (`OT_MULTIPLIERS`)
| Loại | Hệ số | Mô tả |
|------|-------|-------|
| Ngày thường | ×1.5 | Trước 08:00, trưa 12:00–13:30, sau 17:30 |
| Chủ nhật | ×2.0 | Toàn bộ thời gian làm việc CN |
| Ngày lễ | ×4.0 | Toàn bộ thời gian làm việc ngày lễ |
| **Khung đêm 22:00–06:00** | **×2.0** | Áp cho **mọi** loại OT — xem bên dưới |

### Hệ số khung đêm (`NIGHT_OT_WINDOW`, `utils/otRules.ts`)
Phút rơi vào khoảng **22:00–06:00** hưởng hệ số:
```
hệ số đêm = max(hệ số của ngày, 2.0)
```
Lấy `max` chứ **không** ghi đè và **không** nhân chồng:
- Ghi đè cứng thì làm đêm ngày lễ sẽ **tụt** từ ×4.0 xuống ×2.0.
- Nhân chồng thì lễ đêm thành ×8.0, tức 1 giờ làm lúc 23h bằng 1 ngày công.

**Hệ quả:** Chủ Nhật (2.0) và ngày lễ (4.0) **không đổi một con số nào**. Luật đêm
chỉ tác động lên OT ngày thường.

Khung vắt qua biên bị **cắt đôi** tính hai hệ số. Ví dụ ở lại công ty tới 23:00:
```
(270 phút × 1.5 + 60 phút × 2.0) / 480 = 1.094 công
```

### Công thức quy đổi OT sang ngày công
```
convertedOTDays = (phút ngày × hệ số ngày + phút đêm × hệ số đêm) / 480
```
> 480 phút = 1 ngày công (8 tiếng). Không có phút đêm thì công thức rút gọn về
> `(otMinutes × multiplier) / 480` như trước.

### Nhóm bị chặn OT tự động (`BLOCKED_OT_ROLES`)
| Vai trò | OT tự động? |
|---------|------------|
| **NV Kinh Doanh** | ❌ Bị chặn |
| **NV Kế Toán** | ❌ Bị chặn |
| **NV Marketing** | ❌ Bị chặn |
| NV Sản Xuất | ✅ Tự động |
| NV Bình File | ✅ Tự động |
| NV Thiết Kế | ✅ Tự động |
| Quản Lý Sản Xuất | ✅ Tự động |

### Logic chi tiết

#### OT Sáng sớm (trước 08:00)
- **Nhân viên được phép**: Cần có **đơn OT ca sáng** được duyệt.
- **Nhóm bị chặn**: Không tính dù có đơn (trừ khi Admin Override).

#### OT Trưa (12:00–13:30)
- Chỉ tính nếu:
  1. Không thuộc nhóm bị chặn.
  2. Có đơn OT ca sáng được duyệt.
  3. Thời gian ra > `12:15` (vượt ngưỡng auto-trigger 15 phút).

#### OT Chiều tối (sau 17:30)
- **Nhóm thường**: Tự động tính nếu ra ca sau `17:45` (vượt ngưỡng 15 phút).
- **Nhóm bị chặn**: Chỉ tính nếu có **đơn OT ca chiều** được duyệt.

#### OT Chủ nhật
- **Tất cả** thời gian làm việc CN (cả standard + OT) → Tính OT ×2.0.
- Công chuẩn CN = 0 (toàn bộ dồn vào OT).

#### Admin Override
- Nếu có Admin Override cho ngày đó → **Bypass toàn bộ kiểm tra** nhóm bị chặn.
- OT chỉ tính khi thời gian override > ngưỡng auto-trigger (15 phút).

### Tăng ca khai theo khung giờ (`ot_start` / `ot_end` / `ot_location`)

Dành cho tăng ca **không có giờ chấm công**: làm tiếp ở nhà buổi tối, hoặc ngày
nhân viên quên chấm công ra và Admin khai bù.

**Đâu là nguồn số phút — một câu:** có đủ `ot_start` **và** `ot_end` thì phút lấy
theo khung giờ khai; thiếu thì đơn chỉ là **cờ mở khoá**, phút suy từ giờ chấm công.

| Đơn | Có khung giờ? | Nguồn phút |
|---|---|---|
| Đơn cũ (trước tính năng này) | Không | Cờ mở khoá — *hành vi giữ nguyên* |
| NV gửi, tại công ty | Không nhập | Cờ mở khoá |
| NV gửi, tại nhà | Có | Khung giờ khai |
| Admin tạo hộ (cả OFFICE lẫn HOME) | Có | Khung giờ Admin khai |

- **Nhiều khung một ngày**: mỗi khung là **một dòng `requests`** riêng, duyệt lẻ được.
- `ot_end <= ot_start` nghĩa là khung **vắt qua nửa đêm**; toàn bộ phút vẫn thuộc ngày `date`.
- Phút khai báo vào bucket riêng `declaredMinutes`, **không** ảnh hưởng `standardWorkDays`
  → tổng công thực tế và phụ cấp không đổi.
- Cả **4 đường ra** của `calculateDailyStats` đều cộng OT khai báo: ngày lễ, ngày nghỉ
  phép, ngày không có log nào, và ngày bình thường. Riêng **ngày tương lai** thì không.
- Đơn do **Admin tạo hộ tự động duyệt**; đơn nhân viên tự gửi vẫn chờ duyệt.
- Luồng tại nhà / Admin **không** đi qua kiểm tra GPS/IP và **không** yêu cầu chấm công.

#### Ràng buộc (`validateOTRanges`)
| Kiểm tra | Nhân viên | Admin |
|---|---|---|
| Giờ kết thúc khác giờ bắt đầu | Chặn | Chặn |
| Chồng lấn với khung đã khai cùng ngày | Chặn | **Chặn** |
| Chồng lấn với khoảng đã chấm công | Chặn | **Chặn** |
| Tháng đã chốt lương (theo **ngày khai**) | Chặn | Chặn |
| Ngày tương lai | Chặn | Chặn |
| Một khung > 6 tiếng | Chặn | Miễn |
| Tổng > 6 tiếng/ngày | Chặn | Miễn |
| Khai bù quá 7 ngày | Chặn | Miễn |

Hai dòng chồng lấn **giữ chặn cả với Admin** vì đó là **đếm trùng tiền**, không phải
vấn đề chính sách. Khoảng đã chấm công = từ lần chấm đầu tới lần chấm cuối trong ngày:
người đang ở công ty thì không thể đồng thời làm ở nhà. Ngày quên chấm công ra thì
khoảng này hẹp lại nên khai bù buổi tối vẫn lọt — đúng ca cần khai bù nhất.

> **Cần chạy `add_ot_time_range.sql` trên Supabase trước khi deploy**, nếu không mọi
> lần gửi đơn tăng ca theo khung giờ sẽ lỗi.

---

## 5. Quy tắc đi trễ

### Ngưỡng trễ
- **Buffer**: 5 phút (đến 08:05 hoặc 13:35 vẫn OK).
- Sau buffer → Tính trễ **TOÀN BỘ** thời gian (tính từ giờ bắt đầu ca, không phải từ buffer).
- Trễ cả sáng lẫn chiều cùng một ngày = **1 lần**.
- **Ngày nghỉ tuần (CN, hoặc T7 đã đổi) KHÔNG tính trễ** (chốt 06/12/2026): đi làm ngày đó là
  tăng ca ×2.0, không có giờ vào ca bắt buộc. Trước đây vẫn đếm, nên NV đi làm thêm CN lúc 08:10
  bị cộng 1 lần trễ và có thể mất 20–100% phụ cấp. CN làm bù theo đơn đổi là ngày thường → vẫn tính trễ.

### Bậc phạt đi trễ (theo tháng)
| Lần trễ/tháng | Hình phạt |
|---------------|-----------|
| Lần 1 | ⚠️ Nhắc nhở (không phạt tiền) |
| Lần 2 | 💸 Trừ **20%** phụ cấp tháng |
| Lần 3 | 💸 Trừ **50%** phụ cấp tháng |
| Lần ≥ 4 | 🛑 Trừ **100%** phụ cấp tháng |

> Phạt trễ **không bao giờ** vượt quá tổng phụ cấp thực nhận (`grossAllowance`).

### Cảnh báo đi trễ liên tiếp
| Tình trạng | Hình thức xử lý |
|------------|-----------------|
| **3 tháng liên tiếp** ≥ 2 lần trễ/tháng | 🚨 Cắt thưởng các ngày lễ trong năm |
| **6 tháng liên tiếp** ≥ 2 lần trễ/tháng | 🔴 Họp Ban Giám Đốc xử lý |

### Đơn giải trình trễ
- Nhân viên có thể gửi đơn giải trình (`LateRequest`) với lý do.
- Nếu Admin duyệt → Trạng thái `isExcused = true` → **KHÔNG BỊ TÍNH TRỄ**.

---

## 6. Nghỉ phép

### Loại nghỉ phép (`LeaveType`)
| Loại | Mô tả | Công ty trả lương? | Trừ quỹ phép? |
|------|-------|--------------------|---------------|
| `PAID` | Phép năm | Có — 1.0 công | **Có** |
| `SPECIAL` | Nghỉ chế độ công ty trả: cưới, tang (Điều 115.1) | Có — 1.0 công | Không |
| `INSURANCE` | Nghỉ chế độ **BHXH chi trả**: thai sản, khám thai, vợ sinh con | **Không — 0 công** | Không |
| `UNPAID` | Nghỉ không hưởng lương (Điều 115.2, việc riêng) | Không — 0 công | Không |

> `isPaidLeaveType` viết theo **danh sách trắng** (`PAID` hoặc `SPECIAL`), cố ý không
> viết `t !== 'UNPAID'`. Kiểu loại trừ khiến mỗi loại nghỉ thêm mới mặc định được trả
> lương — chính là cái bẫy suýt làm công ty trả 6 tháng lương thai sản chồng lên tiền BHXH.

`INSURANCE` trả 0 công nhưng trạng thái ngày vẫn là **nghỉ**, không phải **vắng**.

### Danh mục lý do nghỉ chế độ (`SPECIAL_LEAVE_REASONS`)
Loại nghỉ lưu vào đơn lấy từ **lý do đã chọn**, không phải từ tab người dùng bấm.

| Nhóm | Lý do | Ngày | Loại |
|---|---|---|---|
| Hiếu hỉ | Cưới bản thân | 3 | `SPECIAL` |
| Hiếu hỉ | Cưới con | 1 | `SPECIAL` |
| Hiếu hỉ | Tang cha/mẹ (hai bên), vợ/chồng, con | 3 | `SPECIAL` |
| Thai sản (BHXH) | Thai sản (sinh con) | tự nhập | `INSURANCE` |
| Thai sản (BHXH) | Khám thai | 1 | `INSURANCE` |
| Thai sản (BHXH) | Sẩy thai / nạo, hút thai | tự nhập | `INSURANCE` |
| Thai sản (BHXH) | Vợ sinh con (lao động nam) | 5 | `INSURANCE` |
| Không hưởng lương | Tang ông bà nội/ngoại, anh/chị/em ruột | 1 | `UNPAID` |
| Không hưởng lương | Cưới của cha/mẹ | 1 | `UNPAID` |
| Không hưởng lương | Cưới anh/chị/em ruột | 1 | `UNPAID` |
| Khác | (nhập tay) | tự nhập | `SPECIAL` |

> **Cần chạy `add_insurance_leave_type.sql` trên Supabase trước khi deploy** — cột
> `leave_type` có thể đang có CHECK constraint chặn giá trị `INSURANCE`.

### Thời lượng nghỉ (`LeaveDuration`)
| Giá trị | Mô tả | Tính công |
|---------|-------|-----------|
| `FULL` | Cả ngày | PAID/SPECIAL → 1.0, INSURANCE/UNPAID → 0.0 |
| `MORNING` | Nửa sáng | PAID/SPECIAL → 0.5, INSURANCE/UNPAID → 0.0 |
| `AFTERNOON` | Nửa chiều | PAID/SPECIAL → 0.5, INSURANCE/UNPAID → 0.0 |

### Quỹ phép năm
- Tích luỹ **1 ngày cho mỗi tháng làm việc**, tối đa **12 ngày/năm**.
- **Cộng dồn trong năm**, tự **reset về 0 ngày 01/01** (không dồn qua năm).
- Không cộng thêm theo thâm niên.

### Trần sử dụng trong tháng
- Tối đa **2 ngày phép năm (`PAID`) mỗi tháng** — chỉ áp cho **nhân viên tự xin nghỉ**.
- **Admin tạo đơn hộ thì KHÔNG bị trần này**, chỉ bị giới hạn bởi quỹ phép năm còn lại.
  Admin tự xin nghỉ cho chính mình vẫn chịu trần (phân biệt theo "tạo hộ", không theo vai trò).
- Chỉ áp cho `PAID`. `SPECIAL`, `INSURANCE` và `UNPAID` đều được **miễn trừ**.
- Đếm cả đơn `APPROVED` + `PENDING` → Tránh gửi nhiều đơn bypass.
- Tính theo **tháng của ngày bắt đầu nghỉ**, không phải tháng hiện tại.
- Vượt trần hoặc hết quỹ → Hệ thống **CHẶN** gửi đơn PAID, yêu cầu chọn UNPAID.
- **Quỹ năm chặn cứng với mọi người**, kể cả Admin.

### Chống đơn nghỉ trùng ngày

Một ngày chỉ nghỉ được một lần. Ba lớp bảo vệ:

**1. Chặn khi tạo** (`findOverlappingLeave`, `utils/leaveTypes.ts`)

| Tình huống | Kết quả |
|---|---|
| Đè lên đơn `APPROVED` hoặc `PENDING` của cùng người | **Chặn** |
| Đè lên đơn `REJECTED` | Cho qua — đơn bị từ chối không chiếm ngày |
| Chỉ đè đúng ngày Chủ Nhật hoặc ngày lễ cả ngày | Cho qua — những ngày đó không trừ phép |
| Người khác nghỉ cùng ngày | Cho qua |
| **Admin tạo đơn hộ** | **Vẫn chặn** |

Chặn cả Admin vì đây là **trùng dữ liệu**, không phải vấn đề chính sách — giống
luật chồng lấn của đơn tăng ca. Muốn sửa một kỳ nghỉ thì **xoá đơn cũ rồi tạo lại**.

Chốt chặn thật nằm ở `handleSubmitLeaveRequest` (`App.tsx`); `LeaveRequestModal`
chỉ cảnh báo sớm và khoá nút gửi.

**2. Đếm theo NGÀY, không theo ĐƠN**

`getPaidLeaveUsedThisYear` và `getPaidLeaveUsedThisMonth` gộp các đơn thành một
**bản đồ ngày** (`leaveDayMap` → `mergeLeaveDayMaps`) rồi mới cộng. Cộng theo đơn
thì hai đơn phủ cùng một ngày sẽ ăn quỹ hai lần.

Ngày bị nhiều đơn phủ lấy phần **lớn nhất**: nửa buổi rồi lại có đơn cả ngày thì
ngày đó là 1.0, không phải 1.5.

> Hạn chế đã biết: nửa buổi **sáng** + nửa buổi **chiều** cùng ngày ra 0.5 thay vì
> 1.0. Chấp nhận được vì trừ thiếu an toàn hơn trừ thừa, và ca này rất hiếm.

`LeaveUsageEntry` có hai trường số ngày:
- `deductedDays` — đơn này **tự nó** trừ bao nhiêu (dùng cho từng dòng trong bảng)
- `newDeductedDays` — phần **chưa bị đơn cũ hơn chiếm** (dùng cho con số **tổng**)
- `overlapDays > 0` → đơn có ngày trùng, màn lịch sử tô cảnh báo

**3. Khử trùng khi hiển thị**
- `CompanyCalendar`: **một người một thẻ mỗi ngày**; nhiều đơn thì lấy đơn mạnh
  nhất (`APPROVED` hơn `PENDING`, `FULL` hơn nửa buổi). **Không vẽ thẻ nghỉ vào
  Chủ Nhật** để khớp bảng công.
- `LeaveHistoryModal`: các con số tổng đếm theo ngày đã khử trùng; có băng cảnh
  báo khi phát hiện đơn trùng.

### Xoá đơn từ (Admin)

Nút **"Xoá đơn"** ở màn Duyệt Đơn, trên đơn đã xử lý, áp dụng cho **mọi loại đơn**
(nghỉ / tăng ca / đi trễ / ứng lương). Dùng cho đơn **nhập trùng hoặc nhập nhầm** —
khác với "Từ chối" (đơn có thật nhưng không duyệt) và "Hoàn duyệt" (đưa về chờ duyệt).

Ràng buộc: chỉ Admin thấy nút · hỏi xác nhận có tên và ngày cụ thể · chặn tháng đã
chốt lương · **không hoàn tác được**.

> **Cần chạy `add_delete_request_policy.sql` trên Supabase** — bảng `requests` trước
> đây chưa bao giờ bị xoá dòng nào nên có thể chưa có policy DELETE. Thiếu policy
> thì Postgres **không báo lỗi**, chỉ lặng lẽ xoá 0 dòng; phần mềm bắt được ca này
> và sẽ nhắc đúng tên file.

### Tính phép còn lại (`utils/leaveTypes.ts`)
```
remainingLeave = getAccruedLeaveThisYear - getPaidLeaveUsedThisYear - usedLeaveLegacy
```
- **Không lưu số dư trong DB** — luôn tính lại từ đơn đã duyệt nên không bao giờ lệch,
  kể cả đơn Admin tạo hộ (vào thẳng trạng thái `APPROVED`).
- `getAccruedLeaveThisYear`: 1 ngày/tháng, từ tháng ký HĐ (nếu ký trong năm nay) đến
  tháng hiện tại hoặc tháng nghỉ việc.
- `getPaidLeaveUsedThisYear`: tổng ngày phép `PAID` đã duyệt trong năm, đếm bằng
  `countLeaveDays` (**bỏ Chủ Nhật và ngày lễ** để khớp với cách tính công).
- `usedLeaveLegacy`: số ngày nhập tay cho dữ liệu cũ. Cũng là **ô điều chỉnh tay duy
  nhất** của Admin — nhập số âm để cộng thêm phép.
- Kết quả **có thể âm** → Admin nhìn thấy nhân viên đã nghỉ vượt quỹ (hiển thị đỏ).

### Xử lý nghỉ phép trong ngày
- **Nghỉ cả ngày**: Không tính chấm công, return sớm.
- **Nghỉ nửa ngày**: Tính công cho nửa ngày còn lại + cộng 0.5 (nếu PAID) cho nửa ngày nghỉ.

### Duyệt nghỉ phép
- Không có bước trừ số dư: phép còn lại được tính lại từ danh sách đơn `APPROVED`,
  nên duyệt / bác đơn là số phép tự cập nhật.
- Nếu duyệt đơn sẽ vượt quỹ năm hoặc trần 2 ngày/tháng → hiện cảnh báo xác nhận
  (cảnh báo, không chặn cứng).

---

## 6b. Đổi ngày nghỉ hàng tuần

Nghỉ **Thứ 7**, đi làm bù **Chủ Nhật** ngay sau đó. Dùng khi công ty xếp lịch làm Chủ Nhật.
Vì đây là **lịch do công ty xếp**, nhân viên chỉ gửi đơn để công ty xác nhận nên form
**không có ô lý do**: chỉ chọn Thứ 7 rồi gửi. Cột `reason` được điền sẵn hằng
`SWAP_DEFAULT_REASON` để các màn hình dùng chung không phải xử lý chuỗi rỗng.
Đơn loại `SWAP` trong bảng `requests`: cột `date` = Thứ 7 nghỉ bù, cột `swap_work_date` =
Chủ Nhật làm bù (= `date` + 1). Toàn bộ luật nằm ở `utils/restDay.ts` (module thuần, chạy
được bằng node).

> **Cần chạy `add_swap_request_type.sql` trên Supabase trước khi deploy** — thêm giá trị
> `SWAP` vào CHECK constraint của cột `type`, thêm cột `swap_work_date`, và unique index
> "mỗi nhân viên mỗi tuần một đơn còn hiệu lực". Thiếu thì insert bị từ chối và phần mềm
> nhắc đúng tên file.

### Hiệu lực khi đơn được duyệt (chỉ `APPROVED`)
| Ngày | Tính công |
|------|-----------|
| Thứ 7 (`restDate`) | Y hệt Chủ Nhật: công chuẩn 0; **mọi phút** chấm công (cả ca chuẩn lẫn OT) dồn vào một rổ **×2.0**, không tách khung đêm; đơn nghỉ phép rơi vào ngày này **vô hiệu**, không trừ quỹ phép; OT khai báo tại nhà ×2.0. |
| Chủ Nhật (`workDate`) | Y hệt ngày thường: công chuẩn tối đa 1.0; OT sáng sớm/trưa/chiều ×1.5, khung đêm ×2.0; đi trễ tính như thường; nghỉ phép **có hiệu lực và trừ quỹ**; không chấm công → **Vắng** ("Vắng — Ngày làm bù Chủ Nhật"). |

Đơn `PENDING` / `REJECTED` không ảnh hưởng gì tới tính công.

### Công chuẩn tháng
Đếm ngày T2–T7 theo `workDays` như cũ, **trừ** Thứ 7 có đơn nghỉ bù, **cộng** Chủ Nhật có
đơn làm bù. Trong cùng tháng thì bù trừ bằng 0. Đơn **vắt tháng** (T7 30/09 – CN 01/10):
tháng 9 giảm 1, tháng 10 tăng 1 — nhân viên làm đủ vẫn **đủ công cả hai tháng**, và nếu bỏ
làm Chủ Nhật thì phần thiếu rơi đúng vào tháng có Chủ Nhật.

Ví dụ lương cơ bản 26.000.000, cả hai tháng đều có 26 ngày T2–T7 theo lịch, làm đủ:

| | Tháng 9 (T7 30/09 nghỉ bù) | Tháng 10 (CN 01/10 làm bù) |
|---|---|---|
| Không có đơn | 26/26 → 26.000.000 | 26/26 → 26.000.000 |
| Có đơn, mẫu số theo lịch (cách **không** dùng) | 25/26 → 25.000.000 | 27/26 → 27.000.000 |
| Có đơn, mẫu số theo lịch của NV (**cách đang dùng**) | 25/25 → 26.000.000 | 27/27 → 26.000.000 |

### Quy trình
- Nhân viên tự tạo → `PENDING` → Admin duyệt ở màn Duyệt Đơn (tab "Đổi ngày nghỉ").
- Admin tạo hộ (màn chi tiết nhân viên, nút "Đổi Ngày Nghỉ") → `APPROVED` ngay.
- Khi Admin **duyệt** đơn `PENDING` → chạy lại toàn bộ luật validate: ngày lễ hoặc đơn nghỉ
  mới xuất hiện trong lúc chờ có thể làm đơn không còn hợp lệ.
- Duyệt rồi từ chối / hoàn duyệt → mọi màn hình tự tính lại từ state (không lưu số dư).
- Thông báo đẩy: tạo → quản lý; duyệt/từ chối → nhân viên (giống đơn nghỉ phép).

### Luật validate (`validateSwapRequest`, theo thứ tự kiểm tra)
| # | Luật | Admin miễn? |
|---|------|-------------|
| 1 | Ngày nghỉ bù phải là **Thứ 7** (Chủ Nhật tự suy = T7 + 1) | Không |
| 2 | Thứ 7 phải thuộc `workDays` của NV (lịch không có T7 thì "vốn đã nghỉ, không cần đổi") | Không |
| 3 | Thứ 7 và Chủ Nhật không trùng ngày lễ | Không |
| 4 | NV chỉ gửi trong vòng **7 ngày sau Chủ Nhật** làm bù (`MAX_SWAP_BACKDATE_DAYS`) | **Có** |
| 5 | Thứ 7 không quá 1 năm kể từ hôm nay (bắt gõ nhầm năm) | Không |
| 6 | **Mỗi tuần một đơn** còn hiệu lực (`APPROVED`/`PENDING`); đơn `REJECTED` không chiếm chỗ. DB có unique index làm lưới an toàn cuối. | Không — trùng dữ liệu |
| 7 | Thứ 7 không nằm trong đơn nghỉ phép (`APPROVED`/`PENDING`) | Không |
| 8 | Chủ Nhật không nằm trong đơn nghỉ phép | Không |

Ngoài ra ở `App.tsx`: **tháng đã chốt lương** chặn tạo/duyệt/từ chối/xoá — kiểm tra **cả
tháng của Thứ 7 lẫn tháng của Chủ Nhật**. Hệ quả: đơn vắt tháng phải tạo trước khi chốt
lương tháng có Thứ 7.

### Chéo với nghỉ phép (chặn cả Admin, hai chiều)
- Đơn nghỉ phép mới phủ lên **Thứ 7 đã đổi** → chặn (ngày đó đã là ngày nghỉ tuần).
- Đơn nghỉ phép mới phủ lên **Chủ Nhật đã đổi** → cho phép, trừ quỹ như ngày thường.
- Mọi hàm đếm ngày phép trong `utils/leaveTypes.ts` nhận predicate `isRestDay` (mặc định
  Chủ Nhật; có đơn đổi thì truyền `makeRestDayPredicate` từ `utils/restDay.ts`) để số phép
  ở mọi màn hình khớp với calculator.

### Ngày lễ thêm sau khi duyệt
Ngày lễ rơi vào Thứ 7 hoặc Chủ Nhật của đơn đã duyệt → đơn **vô hiệu cả hai ngày**
(`isSwapVoidedByHoliday`), hai ngày tính như không có đơn; màn Duyệt Đơn gắn nhãn
"Vô hiệu — trùng ngày lễ". Lý do: nếu không vô hiệu, ngày lễ trên Thứ 7 đã đổi bị cổng
`!isRestDay` ở `salaryCalculator` gạt mất 1.0 công lễ.

### Hiển thị
- Lịch sử tháng / Chi tiết NV: Thứ 7 đã đổi hiện "Nghỉ bù (đổi Chủ Nhật)" hoặc "Đi làm ngày
  nghỉ bù" (×2); Chủ Nhật đã đổi hiện "Làm bù Chủ Nhật" hoặc "Vắng mặt — Ngày làm bù Chủ Nhật".
- Lịch công ty: thẻ 🔁 "nghỉ bù" trên Thứ 7 và "làm CN" trên Chủ Nhật (mờ khi chờ duyệt);
  thẻ nghỉ phép không vẽ vào ngày nghỉ tuần thực tế của từng người.
- Báo cáo Telegram (`api/daily-report.ts`, chép tay luật vì không import được `utils/`):
  Thứ 7 đã đổi không bị báo "nghỉ không phép"; sáng Thứ 2 báo thêm Chủ Nhật vừa qua cho
  riêng NV làm bù; có mục "ĐỔI NGÀY NGHỈ TUẦN NÀY".

### Ghi chú
- Đi trễ trên ngày nghỉ tuần vẫn đếm trễ (Chủ Nhật hiện nay đã vậy; Thứ 7 đã đổi thừa hưởng
  y nguyên).
- Ba chỗ tính hạn mức ứng lương trong `App.tsx` trước đây thiếu tham số lịch sử lương và đơn
  nghỉ phép; khi thêm tham số đơn đổi ngày nghỉ đã truyền đủ, nên hạn mức ứng giờ tính cả
  phép có lương và lịch sử lương như màn Bảng Lương.
- Kiểm thử module thuần: `npm run test:pure` (`scripts/pure.test.ts`, chạy bằng `node:test`
  qua esbuild) — phủ phân loại ngày, luật validate, tính công ngày, lương tháng, vắt tháng
  và đếm ngày phép.

---

## 6c. Đổi thông tin cá nhân

Nhân viên bấm vào **ảnh/tên ở góc trên** để mở màn Hồ sơ: xem toàn bộ thông tin của mình
và **đề nghị sửa 4 trường**: họ tên, ngày sinh, số điện thoại, ảnh đại diện. Đề nghị là đơn
loại `PROFILE` trong bảng `requests`; **Admin duyệt thì phần mềm mới ghi vào `profiles`**,
nhân viên không tự sửa được gì. Các trường công ty quản lý (mã NV, email, chức vụ, loại HĐ,
ngày vào làm, ngày ký HĐ chính thức, ngày làm việc, lương) chỉ đọc — sai thì liên hệ Admin.
Toàn bộ luật nằm ở `utils/profileChange.ts` (module thuần, chạy được bằng node).

> **Cần chạy 4 file SQL trên Supabase, theo thứ tự:**
> 1. `add_profile_request_type.sql` — **trước khi deploy**: thêm `PROFILE` vào CHECK của
>    cột `type`; cột `requests.profile_changes` (JSONB); cột `profiles.phone` + unique index
>    chống trùng số; unique index "mỗi người một đơn PROFILE đang chờ"; policy cho nhân viên
>    tự xoá đơn PROFILE `PENDING` của mình. Thiếu thì insert bị từ chối và phần mềm nhắc
>    đúng tên file.
> 2. `add_processed_at.sql` — **trước khi deploy**: cột `requests.processed_at` (giờ Admin
>    duyệt/từ chối). App đọc cột này từ lâu nhưng nó **chưa bao giờ có trong DB**; từ bản này
>    MỌI loại đơn đều ghi nó khi đổi trạng thái. Thiếu thì mọi nút Duyệt/Từ chối báo lỗi nêu
>    đúng tên file (không hỏng dữ liệu, nhưng Admin bị kẹt) — vì vậy phải chạy TRƯỚC khi push.
> 3. `setup_avatar_storage.sql` — **trước khi deploy**: bucket `avatars` (công khai, 2 MB,
>    jpeg/png/webp) và 4 policy "đọc công khai; ghi/sửa/xoá trong thư mục của mình hoặc là
>    Admin".
> 4. `restrict_profile_salary_access.sql` — **sau khi deploy**, xem mục 2 "Ai đọc được gì".

### Dữ liệu đơn
Cột `date` = ngày gửi (để lọc tháng / sắp xếp như đơn khác). Cột `profile_changes` chỉ chứa
trường **có đổi**, lưu **cả giá trị cũ** để màn duyệt hiện "A → B" và để hoàn tác được:

```json
{ "name":   { "old": "Nguyễn Văn A", "new": "Nguyễn Văn An" },
  "phone":  { "old": null, "new": "0912345678" },
  "avatar": { "old": "https://…/1700.jpg", "new": "https://…/pending-1727.jpg",
              "newPath": "<uid>/pending-1727.jpg" } }
```

Lý do tuỳ chọn; để trống thì điền `PROFILE_DEFAULT_REASON` ("Cập nhật thông tin cá nhân")
và màn duyệt ẩn dòng lý do.

### Luật validate (`validateProfileRequest`)
| Trường | Luật |
|---|---|
| Chung | Phải có ít nhất một thay đổi. **Mỗi người một đơn `PENDING`** (chặn ở app; unique index ở DB là lưới cuối). |
| Họ tên | Không rỗng; ít nhất 2 từ; tối đa 50 ký tự; chỉ chữ, khoảng trắng, nháy, gạch nối. Gộp khoảng trắng trước khi so — đổi mỗi khoảng trắng không tính là thay đổi. |
| Ngày sinh | Ở quá khứ; tuổi 15–75; trước ngày vào làm. Luôn kèm cảnh báo "đổi ngày sinh làm đổi thưởng sinh nhật các tháng chưa chốt lương". |
| Số điện thoại | Chuẩn hoá về 10 số bắt đầu bằng 0 (`+84`, `84`, `0084`, dấu chấm/gạch/ngoặc/khoảng trắng đều chấp nhận; 11 số chỉ nhận đầu `02` cố định). Rỗng = xoá số. Đầu số lạ chỉ **cảnh báo**, không chặn. Trùng số người khác → DB từ chối lúc **duyệt** (mã 23505), Admin thấy "đã thuộc về nhân viên khác", đơn vẫn `PENDING`; màn duyệt cũng cảnh báo trước nếu thấy trùng trong danh sách. |
| Ảnh | JPG/PNG/WEBP, tối đa 10 MB trước khi nén; nén phía trình duyệt về 512×512 JPEG (~60 KB); URL phải https. |

### Quy trình
- Nhân viên gửi → `PENDING` → push cho **Admin** (chỉ Admin; QLSX không duyệt đơn nào).
  Đang có đơn chờ thì form khoá, hiện banner cam + nút **"Huỷ đề nghị"** (xoá đơn và xoá
  ảnh `pending-*` trên Storage).
- Admin duyệt (màn Duyệt Đơn, tab "Đổi thông tin"): ghi `profiles` **trước**, đổi status
  **sau** — ghi `profiles` lỗi thì đơn vẫn `PENDING`, không mất gì. Bước ghi **idempotent**
  (bỏ qua trường mà giá trị hiện tại đã bằng giá trị mới) nên bấm Duyệt lần hai an toàn.
- Đơn có đổi ngày sinh → hộp xác nhận liệt kê **chênh lệch thưởng sinh nhật từng tháng chưa
  chốt** trong năm (tính bằng `getVirtualBirthdayBonus` với ngày cũ và mới). Không chặn theo
  tháng chốt lương vì tháng đã chốt được đóng băng trong `payroll_details`.
- Từ chối: không chạm `profiles`; xoá ảnh `pending-*`.
- **Hoàn duyệt** đơn đã duyệt (nút "Hoàn tác & mở lại đơn"): trả lại giá trị cũ **chỉ với
  trường mà giá trị hiện tại vẫn bằng giá trị mới** — ai sửa tay sau đó thì bỏ qua và nói
  rõ; đơn về `PENDING`. Thứ tự cũng là `profiles` trước, status sau.
- Admin sửa trực tiếp trong tab Nhân sự (kể cả số điện thoại, ảnh) → ghi thẳng, không cần
  đơn.
- **Đổi trạng thái đơn — MỌI loại** (nghỉ phép, tăng ca, đi trễ, ứng lương, đổi ngày nghỉ, đổi
  thông tin) đi qua `updateRequestStatus` (`utils/requestPersistence.ts`): ghi `status`,
  `rejection_reason`, `processed_at` (giờ xử lý; hoàn duyệt về `PENDING` thì xoá về NULL) và
  **chỉ coi là xong khi máy chủ trả về dòng đã ghi** — RLS chặn lặng lẽ (0 dòng) hay thiếu cột
  đều hiện lỗi gốc rồi hoàn tác trạng thái trên màn hình. Màn Duyệt đơn và Lịch sử nghỉ phép
  hiện "Duyệt lúc" từ cột này.
  Bài học (lỗi 02/10/2026): mapper đọc cột kiểu `r.processed_at ? … : undefined` nên cột chưa
  tồn tại **không lộ khi đọc, chỉ lộ khi ghi** — và thông báo lỗi khi đó lại giấu
  `error.message`. Cột mới phải có file SQL kèm (`add_processed_at.sql`) và alert phải in lỗi gốc.
- Sau khi duyệt, hồ sơ của chính nhân viên được nạp lại (`refreshCurrentUser`) nên header
  đổi tên/ảnh ngay; đồng nghiệp thấy tên/ảnh mới khi tải lại (xem mục 15).

### Ảnh đại diện (Storage bucket `avatars`, công khai)
- Nhân viên chọn ảnh → nén phía trình duyệt (`utils/imageResize.ts`: chặn theo loại/dung
  lượng **trước** khi decode để ảnh 50 MP không sập tab điện thoại; giữ đúng chiều ảnh chụp
  dọc; cắt vuông căn giữa bằng `computeCoverCrop`) → tải lên `avatars/{uid}/pending-{ts}.jpg`
  **lúc gửi đơn**; đơn lưu cả URL lẫn `newPath`.
- Trước khi tải ảnh mới, xoá mọi `pending-*` cũ trong thư mục mình → mỗi người tối đa 1
  ảnh chờ.
- Duyệt: ghi URL vào `profiles.avatar`, file nằm nguyên. Từ chối / huỷ: xoá file.
- **Không ghi đè đường dẫn cố định** — nếu không ảnh sẽ đổi ngay khi chưa duyệt.
- Admin đổi ảnh cho NV trong tab Nhân sự → `avatars/{uid}/{ts}.jpg`, ghi thẳng. Nút "Dùng
  ảnh chữ cái" quay về `ui-avatars.com` như lúc đăng ký.
- Ảnh đã duyệt cũ không dọn tự động; cuối `setup_avatar_storage.sql` có câu dọn `pending-*`
  mồ côi để chạy tay.

### Ghi chú
- Trong lúc viết tính năng này phát hiện và sửa 3 lỗi có sẵn: (1) `fetchProfile` không nạp
  `dateOfBirth` nên màn Lương của chính nhân viên thiếu thưởng sinh nhật và `BirthdayAlert`
  của chính mình không bao giờ hiện; (2) `getVirtualBirthdayBonus` dùng `isSameMonth` so
  cả **năm** nên thưởng sinh nhật **chưa bao giờ** được cộng tự động (xem mục 9); (3)
  `sendPushToManagers` lọc vai trò `'Manager'` không tồn tại trong `UserRole`.
- Kiểm thử: `npm run test:pure` (54 test từ 4.3); phần đổi thông tin phủ chuẩn hoá, từng luật
  validate, diff, apply/revert idempotent, map dòng, thưởng sinh nhật đổi tháng, và test
  chống tái phát "map dòng danh bạ bằng mapper đầy đủ rồi spread lên `currentUser` làm mất
  lương".

---

## 6d. Nhóm làm Chủ Nhật (A/B)

Công ty xếp hai nhóm làm Chủ Nhật **luân phiên**. Nhóm chỉ là lớp **lập lịch + nhắc việc**
phía trên đơn đổi ngày nghỉ (mục 6b): ngày làm bù vẫn đi qua đơn `SWAP`, **không có luật
tiền mới**. Admin xếp người vào nhóm, chọn nhóm nào làm Chủ Nhật nào; phần mềm nhắc người
trong nhóm làm đơn cho tới khi có đơn; Admin có nút tạo đơn cho cả nhóm. Luật ở
`utils/weekendGroups.ts` (module thuần, chạy được bằng node).

> **Cần chạy `add_weekend_groups.sql` trên Supabase trước khi deploy** — thêm cột
> `profiles.weekend_group` (CHECK A/B), siết ghi bảng `settings` về Admin (trước đây không
> có policy nào trong repo → có thể ai đăng nhập cũng đổi được GPS công ty), nối cột
> `weekend_group` vào view `employee_directory` nếu view đã có, và đưa `settings` vào
> publication realtime. Thiếu cột thì Admin không xếp nhóm được và **sửa nhân viên bị từ
> chối** (payload có `weekend_group`), phần mềm nhắc đúng tên file. Cuối file có khối hoàn tác.

### Dữ liệu
- **Nhóm**: `profiles.weekend_group` = `'A'` | `'B'` | `NULL` (chưa xếp). Chỉ Admin sửa (tab
  "Nhóm làm CN" trong Cấu hình Admin, hoặc ô "Nhóm làm Chủ Nhật" ở form Nhân sự). Người nghỉ
  việc / bị khoá vẫn giữ cột nhưng **không tính là thành viên** (`isWorkingEmployee`).
- **Lịch**: một bản JSON ở `settings.key = 'weekend_schedule'`:

```json
{ "version": 1, "anchorSunday": "2026-09-27", "anchorGroup": "A",
  "overrides": { "2026-10-11": "NONE", "2026-11-01": "A" } }
```

| Luật | Ý nghĩa |
|------|---------|
| Mốc (`anchorSunday`, `anchorGroup`) | Chủ Nhật mốc làm nhóm mốc; các Chủ Nhật **sau** xen kẽ A/B theo tuần chẵn/lẻ (`differenceInCalendarDays / 7`). Chủ Nhật **trước** mốc = không nhóm nào (mốc là ngày bắt đầu, không vẽ lịch giả vào quá khứ). |
| Ghim (`overrides`) | Ghim tay từng Chủ Nhật: `A`, `B`, hoặc `NONE` (không nhóm nào làm, ví dụ tuần lễ). Ghim thắng luân phiên, lưu tường minh kể cả khi trùng luân phiên để đổi mốc sau này ghim vẫn giữ. Giao diện phân biệt "Tự động (A)" và "A (ghim)". |
| Chưa có mốc | Mọi Chủ Nhật = không nhóm nào; toàn bộ tính năng **im lặng** (không banner, không push, không dòng Telegram). |
| Đặt mốc mới | Xoá ghim từ mốc trở đi (hộp xác nhận nêu số ghim); ghim trước mốc giữ vì là lịch sử. |
| Tuần | Thứ 2 → Chủ Nhật (`endOfWeek`, `weekStartsOn: 1`). Chủ Nhật hôm nay vẫn thuộc "tuần này" — NV còn 7 ngày khai bù. |

**Nhóm làm Chủ Nhật D** ⇒ mỗi thành viên **nghỉ Thứ 7 D−1, làm bù CN D** bằng đơn `SWAP`.
"Chưa có đơn" = không có đơn `APPROVED`/`PENDING` cho tuần đó (`REJECTED` không tính). Thứ 7
hoặc CN trùng **ngày lễ** → không nhắc, không tạo đơn (6b đã vô hiệu đơn trùng lễ). Thành
viên có `workDays` không chứa Thứ 7 bị `validateSwapRequest` từ chối kể cả khi Admin tạo hộ →
tab nhóm gắn nhãn đỏ cạnh tên.

### Nhắc việc (người chưa có đơn trong nhóm làm CN tuần này)
| Kênh | Khi nào | Nội dung |
|------|---------|----------|
| Push ngay | Admin lưu lịch làm đổi nhóm của một CN trong 8 tuần tới; Admin xếp người vào/ra nhóm | Nhóm mới: "Bạn được xếp làm CN dd/MM, … — nhớ làm đơn đổi ngày nghỉ"; nhóm cũ: "CN dd/MM: nhóm bạn không còn làm". **Một push mỗi người**, gộp tối đa 4 ngày + "…" (`groupPushMessages`). |
| Push sáng | Cron `api/daily-report.ts` 07:40 Thứ 2 → Thứ 7 (cron báo cáo Telegram sẵn có, **không thêm cron**) | "Nhắc: CN dd/MM nhóm A đi làm — bạn chưa có đơn đổi ngày nghỉ". Gửi trực tiếp bằng `web-push` với client service-role (không tự gọi HTTP vào `/api/send-push-notification`). |
| Telegram | Cùng báo cáo sáng | Mục "📆 NHÓM LÀM CN dd/MM: Nhóm A (n người) — chưa làm đơn: tên, tên" / "đã đủ đơn ✅". Bỏ mục khi chưa xếp lịch hoặc CN đó không nhóm nào làm. |
| Banner trong app | Mỗi lần mở app, tắt được theo ngày (`localStorage['weekend_duty_dismissed']`) | **Chỉ nhân viên** (`WeekendDutyAlert`, góc dưới phải): "Chủ Nhật dd/MM nhóm bạn đi làm. Nghỉ bù Thứ 7 dd/MM. Bạn chưa có đơn." + nút **"Làm đơn ngay"** mở form đổi ngày nghỉ đã điền sẵn Thứ 7 (`SwapRequestModal.initialRestDate`). Admin không có banner: đã có Telegram, số đếm trong tab nhóm và tên người thiếu đơn ở footer Lịch công ty. |

### Tạo đơn cho cả nhóm (Admin, từng Chủ Nhật)
- Chặn nếu tháng của Thứ 7 **hoặc** Chủ Nhật đã chốt lương; chặn nếu trùng lễ.
- Với mỗi thành viên chưa có đơn: chạy `validateSwapRequest({isAdmin: true})`; hộp xác nhận
  liệt kê người sẽ tạo và người bị bỏ qua kèm lý do. Đơn tạo ra `APPROVED` ngay (Admin tạo hộ
  = tự duyệt, đúng 6b), `reason` = `SWAP_DEFAULT_REASON`.
- Insert **từng người một**, không gộp một lệnh: một người vừa tự tạo đơn (unique index
  `requests_swap_one_per_week`, mã `23505`) thì chỉ người đó bị bỏ qua "đã có đơn (vừa tạo)",
  những người còn lại vẫn được tạo. Xong push từng người, một hộp tổng kết.
- Nút chỉ bật khi lịch **đã lưu** (đang sửa dở thì phải lưu trước, vì đơn tạo theo lịch đã lưu).

### Đổi lịch khi đã có đơn
Chuyển CN từ nhóm A sang B/`NONE` khi thành viên A (hoặc người chưa xếp nhóm) đã có đơn cho
CN đó → hộp xác nhận liệt kê **tên người đã có đơn** ("Lịch vẫn được lưu; huỷ/từ chối đơn
trong Duyệt Đơn nếu họ không đi làm"). **Không xoá tự động** — đơn là chứng từ tính lương.
Dòng lịch giữ nhãn "j đơn ngoài nhóm" cho tới khi dọn.

### Hiển thị
- **Cấu hình Admin → tab "Nhóm làm CN"** (`WeekendGroupPanel`): hai cột thành viên A | B
  (chọn là lưu ngay), khối "Bắt đầu luân phiên" (chọn Chủ Nhật mốc + nhóm), 12 Chủ Nhật tới
  với ô chọn "Tự động (X) / A / B / Không", nhãn trùng lễ / tháng đã chốt, dòng "n thành viên
  · m có đơn · k chưa", nút "Tạo đơn cho k người". Lịch sửa trên bản nháp, nút "Lưu lịch" ghi
  **một** upsert và bắn **một** đợt push.
- **Nhân sự**: chip "CN: A" cạnh mã NV; form có ô "Nhóm làm Chủ Nhật". **Chi tiết NV**: chip
  "👥 Nhóm A".
- **Lịch công ty**: ô Chủ Nhật có thẻ hổ phách "👥 Nhóm A làm" (viền đậm nếu là nhóm của
  mình); footer "Lịch làm Chủ Nhật tháng MM" liệt kê từng CN, Admin/QLSX thấy thêm "m/n có
  đơn" và tên người chưa có đơn.
- **Hồ sơ cá nhân**: dòng "Nhóm làm Chủ Nhật: Nhóm A — Lần tới: CN dd/MM (nghỉ bù T7 dd/MM)
  — đã có đơn ✓ / chưa có đơn".

### Ghi chú
- `api/daily-report.ts` **chép tay** hàm `sundayGroupFor` (serverless không import được
  `utils/`) — sửa luật luân phiên ở `utils/weekendGroups.ts` thì sửa cả bên đó. Cron đọc
  lịch và nhóm bằng truy vấn **tách riêng**; chưa chạy SQL thì chỉ mất mục nhóm, báo cáo còn
  lại vẫn gửi.
- Realtime: `settings` được thêm vào channel; nếu bảng chưa nằm trong publication thì lịch
  mới hiện khi tải lại, riêng máy Admin đã set state ngay sau khi lưu.
- Kiểm thử: `npm run test:pure` — 54 test; phần nhóm phủ parse phòng thủ, luân phiên / trước
  mốc / ghim, đặt mốc lại, tuần, thành viên, "chưa có đơn", đơn ngoài nhóm, nhiệm vụ tuần,
  diff lịch + gộp push, và cột `weekendGroup` qua cả hai mapper.

---

## 7. Ngày lễ

### Loại ngày lễ
| Loại | Tính công | OT |
|------|-----------|-----|
| `FULL` (cả ngày) | 1.0 công | Nếu đi làm → OT ×4.0 |
| `MORNING` (nửa sáng) | 0.5 công (phần lễ) | Phần lễ → OT ×4.0, phần còn lại → Tính bình thường |
| `AFTERNOON` (nửa chiều) | 0.5 công (phần lễ) | Tương tự |

### Ngày lễ mặc định
- 01/01: Tết Dương Lịch
- 30/04: Ngày Giải Phóng
- 01/05: Quốc Tế Lao Động

> Admin có thể thêm/xóa ngày lễ qua giao diện `CompanyCalendar`. Hỗ trợ thêm khoảng ngày (range).

---

## 8. Tính lương

### Công thức tổng quát

```
Thực lãnh = Thu nhập - Khấu trừ

Thu nhập = Lương theo công + Phụ cấp theo công + Thưởng
Khấu trừ = Phạt trễ + BHXH + Ứng lương + Phạt khác
```

### Chi tiết từng thành phần

#### Công chuẩn tháng (`standardDaysInMonth`)
- Đếm số ngày trong tháng nằm trong `workDays` của nhân viên.
- Mặc định: Thứ 2–Thứ 7 (6 ngày/tuần) → ~26 ngày.
- Có đơn đổi ngày nghỉ đã duyệt (mục 6b): **trừ** Thứ 7 nghỉ bù, **cộng** Chủ Nhật làm bù
  (đơn vắt tháng làm tháng có T7 giảm 1, tháng có CN tăng 1).
- Nếu bằng 0 → Fallback = 26.

#### Đơn giá ngày
```
salaryPerDay  = baseSalary / standardDaysInMonth
allowancePerDay = allowance / standardDaysInMonth
```

#### Lương theo công (`grossSalary`)
```
grossSalary = salaryPerDay × (totalActualWorkDays + totalConvertedOTDays)
```
> Làm tròn đến **1.000đ** gần nhất.

#### Phụ cấp theo công (`grossAllowance`)
```
grossAllowance = allowancePerDay × totalActualWorkDays
```
> Phụ cấp **KHÔNG** nhân theo OT, chỉ tính trên công thực tế (standard).

#### Tổng công thực tế (`totalActualWorkDays`)
```
totalActualWorkDays = totalRealWorkDays + totalPaidLeaveDays
```
- `totalRealWorkDays`: Ngày thực sự đi làm.
- `totalPaidLeaveDays`: Ngày nghỉ có lương + ngày lễ.

#### BHXH (`insuranceDeduction`)
```
insuranceDeduction = insuranceSalary × 10.5%
```
- `insuranceSalary` ở đây là mức **hiệu lực của tháng đang tính** (`effectiveInsuranceSalary`,
  tra lịch sử `salary_changes`, xem §13), không phải giá trị hiện tại trên hồ sơ.
- Hàm `computeInsuranceDeduction` (salaryCalculator.ts). Tách 3 mục, trả trong `insuranceBreakdown`:
  BHXH 8% + BHYT 1,5% + BHTN 1% (phần nhân viên đóng theo luật). Tổng vẫn là `insuranceSalary × 10,5%`
  làm tròn nghìn như trước. BHYT và BHTN tròn nghìn riêng, **BHXH = tổng − BHYT − BHTN**, để 3 dòng
  luôn cộng đúng tổng (VD 4.960.000 → 521.000 = 397.000 + 74.000 + 50.000).
- **Tháng nghỉ việc dưới 14 công thì không trừ** (anh Phúc chốt 07/12/2026, theo quy định BHXH: không
  làm việc và không hưởng lương từ 14 ngày trở lên trong tháng thì không đóng). Điều kiện:
  có `resignationDate` ≤ cuối tháng đang tính **và** `totalActualWorkDays` (đi làm + phép có lương + lễ)
  **< 14**. Đủ 14 công thì trừ đủ, không chia theo tỷ lệ. Bảng lương ghi lý do (`exemptReason`).

  | Nghỉ việc (tháng 11/2025, BH 5.000.000đ) | Công | Trừ BH |
  |---|---|---|
  | 05/11 | 4 | 0đ |
  | 15/11 | 13 | 0đ |
  | 17/11 | 14 | 525.000đ |
  | Chưa nghỉ việc, chỉ đi 8 công | 8 | 525.000đ |

- **Đang làm mà nghỉ từ 14 ngày làm việc theo đơn thì không trừ** (anh Phúc chốt 11/12/2026, cùng quy
  định BHXH; thai sản thì BHYT do quỹ BHXH đóng). `countNoPayLeaveDays` đếm ngày làm việc có đơn
  **ĐÃ DUYỆT** loại **BHXH chi trả** (`INSURANCE`: thai sản, ốm...) hoặc **không lương** (`UNPAID`),
  gộp cả hai loại; nửa ngày = 0,5; bỏ ngày nghỉ tuần (kể cả T7 đã đổi) và ngày lễ cả ngày; chỉ trong
  khoảng ngày vào → ngày nghỉ việc. Đếm **cả tháng, kể cả ngày chưa tới**, nên tạm tính giữa tháng vẫn
  đúng (đơn thai sản duyệt trước). Không dùng mốc "dưới 14 công" cho người đang làm vì giữa tháng ai
  cũng dưới 14 công. **Vắng mà không có đơn → vẫn trừ đủ** (phần mềm không đoán lý do vắng: Admin tạo
  đơn đúng loại thì tự được miễn). Đơn chờ duyệt, phép năm, nghỉ chế độ có lương **không** tính.

  | Tháng 11/2025 (25 ngày làm việc, BH 5.000.000đ) | Ngày nghỉ theo đơn | Trừ BH |
  |---|---|---|
  | Thai sản cả tháng, 0 công | 25 | 0đ → thực lĩnh 0 (trước đây −525.000) |
  | Không lương 01→17/11 | 14 | 0đ |
  | Không lương 01→15/11 | 13 | 525.000đ |
  | BHXH chi trả 01→08 + không lương 10→17 | 7 + 7 = 14 | 0đ |
  | Không lương 13 ngày + thêm nửa ngày | 13,5 | 525.000đ |
  | Thai sản cả tháng nhưng đơn **chờ duyệt** | 0 | 525.000đ |
  | Vắng cả tháng, không có đơn | 0 | 525.000đ (thực lĩnh âm) |

- **Thực lĩnh âm** (khoản trừ > thu nhập) **giữ nguyên số âm** — người đó đang nợ công ty, chặn về 0
  sẽ mất dấu khoản ứng/phạt chưa thu hồi (anh Phúc chốt 11/12/2026). Bảng lương (máy tính) hiện
  banner đỏ liệt kê người âm, ô thực lĩnh tô đỏ; thẻ lương điện thoại ghi "Thực lĩnh âm — kiểm tra
  lại"; ô tiền ở Tổng quan báo số người âm.
- **Hiển thị tách 3 khoản ở mọi nơi**: phiếu lương, thẻ lương, bảng lương máy tính (3 cột BHXH 8% /
  BHYT 1,5% / BHTN 1%, tháng miễn hiện "Miễn BH" kèm lý do khi rê chuột), cửa sổ Tổng kết lương
  (3 dòng con), file Excel (3 cột sau "Bảo Hiểm").

#### Xuất Excel Tổng (tab Lương, Admin)
File CSV `Bang_Luong_Thang_MM_yyyy.csv` (UTF-8 có BOM, Excel mở được). Các cột theo thứ tự:
`Mã NV, Họ Tên, Chức Vụ, Công Chuẩn, Công Thực Tế, Công Quy Đổi OT, Lương Theo Công, Phụ Cấp,
Thưởng, Phạt, Lương Đóng BH, Bảo Hiểm, BHXH 8%, BHYT 1,5%, BHTN 1%, Ứng Lương, Thực Lãnh`.
- **BHXH 8% / BHYT 1,5% / BHTN 1%** lấy từ `insuranceBreakdown`, cộng lại đúng bằng cột Bảo Hiểm;
  tháng được miễn thì cả ba bằng 0.
- **Lương Đóng BH** = `effectiveInsuranceSalary` của tháng đang xem; **để trống** nếu nhân viên
  không có mức đóng BH (không ghi 0). **Bảo Hiểm** = mức này × 10,5% (làm tròn nghìn), nên dòng
  nào Lương Đóng BH trống thì Bảo Hiểm bằng 0. Tháng được miễn (nghỉ việc dưới 14 công, hoặc nghỉ
  từ 14 ngày theo đơn) thì Bảo Hiểm = 0 dù cột Lương Đóng BH vẫn có số.
- Đừng "sửa" thành `emp.insuranceSalary`: giá trị trên hồ sơ là mức hiện tại, xuất bảng lương
  tháng cũ sẽ ra số sai nếu mức BH đã đổi giữa chừng.

#### Rounding (Làm tròn)
- **Tất cả** các khoản tiền → Làm tròn về **1.000đ** gần nhất (`roundToThousands`).
- Công số → Làm tròn 2 chữ số thập phân.

### Xử lý nhân viên nghỉ việc
- Nếu có `resignationDate` → Bỏ qua tất cả ngày sau ngày nghỉ việc.
- Thưởng sau ngày nghỉ việc → Không tính.
- Thưởng sinh nhật: Chỉ tính nếu sinh nhật ≤ ngày nghỉ việc.

---

## 9. Thưởng / Phạt

### Loại (`BonusFine.type`)
| Loại | Mô tả |
|------|-------|
| `BONUS` | Thưởng (cộng vào thu nhập) |
| `PENALTY` | Phạt (khấu trừ) |
| `SALARY_CONFIRM` | Xác nhận chốt lương (đánh dấu) |

### Thưởng sinh nhật tự động (`getVirtualBirthdayBonus`)
- Tự động thêm vào tháng sinh nhật (không cần Admin tạo).
- **Sửa ở 4.2:** trước đây so tháng bằng `isSameMonth` của date-fns — hàm này so cả **năm**
  (03/1995 ≠ 03/2026) nên khoản này **chưa bao giờ** được cộng tự động từ commit đầu. Nay so
  đúng tháng. Hệ quả: từ tháng chưa chốt đầu tiên sau khi deploy, nhân viên đủ thâm niên sẽ
  **tự có** thưởng sinh nhật trong bảng lương; nếu Admin từng thêm tay khoản này thì phải
  xoá bản thêm tay để khỏi trùng. Tháng đã chốt không đổi.
- Điều kiện (chốt 06/12/2026, trước đó code **không** kiểm tra loại HĐ và tính từ ngày vào làm):
  - Loại HĐ = **Hợp đồng chính thức** (thử việc / Part-time / CTV không có). Loại HĐ để trống
    (hồ sơ cũ) coi như chính thức — dùng chung `accruesAnnualLeave` với phép năm.
  - Thâm niên ≥ 1 năm, tính từ **ngày ký HĐ chính thức** (`officialContractDate`) đến **cuối
    tháng sinh nhật**. Chưa nhập ngày này → tạm dùng `contractDate` (giống phép năm).
  - Có ngày sinh.
- Hệ quả khi deploy: tháng **chưa chốt** của NV có thời gian thử việc dài có thể **giảm bậc hoặc
  mất** thưởng sinh nhật. Tháng đã chốt không đổi.

| Thâm niên | Mức thưởng |
|-----------|-----------|
| 1 năm đến dưới 2 năm | 100.000đ |
| 2 năm đến dưới 5 năm | 200.000đ |
| Từ 5 năm | 300.000đ |

- **Lời ghi trên bảng lương** (để NV tự hiểu, không phải hỏi): 2 dòng
  `Thưởng sinh nhật 15/11 🎂` + `Thâm niên 1–2 năm, ký HĐ chính thức 05/2025 · Công ty tự động thưởng`
  (chưa nhập ngày ký chính thức thì ghi `vào làm MM/yyyy` — ghi đúng mốc đang dùng để NV đối chiếu).
  Nhãn ghi theo khoảng ("1–2 năm"), không ghi "1 năm" trơn để NV làm 1 năm 8 tháng khỏi tưởng sai.
- Khoản này **không lưu** trong bảng `bonuses` nên mọi màn hiển thị phải tự thêm bằng
  `getBirthdayBonusForMonth` (đã bỏ nếu nghỉ việc trước sinh nhật, khớp đúng số đã cộng):
  màn Lương của NV, Admin › Bảng lương, Admin › Chi tiết NV › Thưởng & Phạt (chỉ xem, không sửa/xoá).

### Thưởng/Phạt hàng loạt (Bulk)
- Admin có thể thêm thưởng/phạt cho nhiều nhân viên cùng lúc.
- Hỗ trợ nhóm theo `createdAt` để hiển thị lịch sử bulk.
- **Sửa lô = xoá lô cũ + chèn lô mới.** Vì vậy `handleDeleteBonusBatch` phải xoá **đủ** số
  dòng mới được chèn tiếp (trả `Promise<boolean>`, modal `return` ngay khi gặp `false`).
  Bỏ qua bước này thì lô cũ còn nguyên bên cạnh lô mới ⇒ **thưởng nhân đôi, lương sai** mà
  không ai được báo.

### Quyền ghi (từ 4.4, `fix_bonuses_write_policies.sql`)
- Thêm / sửa / xoá thưởng, phạt: **chỉ Admin** (`profiles.role = 'Admin'`). Giao diện cũng
  đã khoá: tab Nhân sự và tab Lương chỉ hiện với `isAdmin`.
- Ngoại lệ duy nhất của nhân viên thường: tự chèn dòng **xác nhận chốt lương** của chính
  mình — policy ép `user_id = auth.uid()`, `amount = 0`, `type = 'BONUS'`,
  `reason LIKE 'CONFIRMATION:%'` nên không lách thành thưởng tiền được.
- Nhân viên **không** xoá được dòng xác nhận của mình: đã chốt là chốt, chỉ Admin hoàn tác.

---

## 10. Ứng lương

### Quy tắc
- Số tiền ứng **KHÔNG ĐƯỢC** vượt quá `netSalary` (thực lãnh) hiện tại.
- Hệ thống tính: `maxAllowed = netSalary - pendingAdvances`.
- Nếu vượt → **CHẶN** không cho tạo đơn.

### Quy trình
| Người tạo | Trạng thái ban đầu |
|-----------|-------------------|
| Nhân viên tự tạo | `PENDING` (chờ Admin duyệt) |
| Admin tạo hộ | `APPROVED` (tự động duyệt) |

---

## 11. Admin Override

### Mô tả
- Admin có thể **điều chỉnh thủ công** giờ chấm công cho bất kỳ ngày nào.
- Override tạo "mock logs" với thời gian do Admin nhập → Thay thế hoàn toàn logs thật.

### Cấu trúc Override
```typescript
{
  userId: string,
  date: Date,
  in1: "08:00",   // Vào sáng
  out1: "12:00",  // Ra sáng
  in2: "13:30",   // Vào chiều
  out2: "17:30",  // Ra chiều
  workDays: number, // Số công thủ công
  note: string
}
```

### Hiệu ứng Override
- **Bypass nhóm bị chặn OT** → Tất cả vai trò đều tính OT khi có override.
- **Tự động duyệt OT** → Override ngầm duyệt cả đơn OT sáng + chiều.
- **OT chỉ tính** khi thời gian override > ngưỡng auto-trigger (15 phút).
- Lưu bằng **UPSERT** (cùng `user_id` + `date` → Cập nhật, không tạo mới).

---

## 12. Chốt bảng lương

### Quy trình
1. Admin chọn tháng → Hệ thống tính lương tất cả nhân viên.
2. Admin xác nhận chốt → Tạo `PayrollPeriod` + `PayrollDetail` cho từng người.
3. Tháng đã chốt → **KHÔNG** thể sửa đổi.

### Xác nhận cá nhân
- Nhân viên có thể **"Xác nhận lương"** trên bảng lương của mình.
- Xác nhận được lưu dưới dạng `BonusFine` với type `BONUS`, amount = 0, reason chứa `"CONFIRMATION"`.
- **Nhắc xác nhận lương** (Admin, tab Lương): nút "Nhắc N NV xác nhận" cạnh badge `x/y NV đã
  xác nhận` (nhắc cả lô) và nút "Nhắc xác nhận" trên thẻ từng nhân viên chưa xác nhận. Gửi
  push qua `sendPushToUser` — không cần SQL hay backend mới. Logic thuần ở
  `utils/salaryReminder.ts` (có test).
  - **Chỉ bật cho tháng đã qua và chưa chốt** — đúng điều kiện nút "Xác nhận lương" bên nhân
    viên mới hiện (`SalaryView.isPastMonth`). Tháng hiện tại: nút tắt kèm dòng giải thích.
    Admin không nằm trong danh sách nhắc (`payrollEmployees` loại role `'Admin'`).
  - Có hộp thoại xác nhận trước khi gửi (thông báo THẬT tới điện thoại nhân viên).
  - Thông báo ghi rõ **tháng** và đường đi ("Lương → chọn tháng MM/yyyy → Xác nhận lương"),
    vì bấm vào thông báo chỉ mở trang chủ, tháng mặc định là tháng hiện tại; app chưa đọc URL
    để chọn tab/tháng.
  - Push chỉ tới người **đã bật thông báo**. Admin không đọc được `push_subscriptions` của
    người khác (RLS) nên dựa vào phản hồi của API: `sendPushToUser` trả `PushResult | null`
    và hộp thoại tổng kết liệt kê tên **người chưa bật thông báo** (cần nhắc trực tiếp) và
    **người gửi lỗi** (sai khoá API/mạng).
- **Hoàn chốt** (nhãn "Đã chốt" → nút xoay ngược ở tab Lương) = **xoá** dòng `CONFIRMATION`
  đó, nên **chỉ Admin** làm được. Nhân viên đã xác nhận thì không tự huỷ được.
- Chỉ báo *"Đã hoàn chốt thành công!"* khi lệnh xoá trả về `true`. Từ 23/09 đến 05/10/2026
  nút này báo thành công vô điều kiện trong khi RLS đang chặn xoá, nên Admin bấm xong F5 là
  nhãn "Đã chốt" quay lại — xem `fix_bonuses_write_policies.sql`.

---

## 13. Thay đổi lương theo lịch sử

### Logic (`getEffectiveSalaryAttributes`)
- Mỗi thay đổi lương có `effectiveDate`.
- Khi tính lương tháng X → Tìm bản ghi lương có `effectiveDate ≤ cuối tháng X` **mới nhất**.
- Nếu không có lịch sử → Dùng giá trị trên profile hiện tại.

### Upsert
- Cùng `user_id` + `effective_date` → Cập nhật (không tạo bản ghi trùng).

### Quyền ghi
- Thêm / sửa: chỉ Admin (`fix_salary_changes_rls.sql`).
- **Xoá mốc: chỉ Admin** (`add_delete_salary_change_policy.sql`, từ 4.4). Lịch sử lương là
  căn cứ tính lương ngược về quá khứ nên nhân viên không đụng được, kể cả dòng của mình.
- `handleDeleteSalaryChange` phải `.select()` rồi đếm số dòng: RLS chặn xoá thì **không**
  báo lỗi, chỉ xoá 0 dòng — Admin sẽ thấy "Đã xóa" trong khi mốc lương vẫn còn sau F5.

---

## 14. AI Assistant

### Công nghệ
- **Gemini 2.0 Flash** qua `@google/genai`.
- API Key qua biến môi trường `VITE_GOOGLE_AI_KEY`.

### Chức năng
1. **Báo cáo chấm công**: Tóm tắt lịch trình làm việc hôm nay.
2. **Chatbot**: Trả lời câu hỏi về quy định, nhân sự (có ngữ cảnh thực).

### Ngữ cảnh chatbot
- Thông tin nhân viên hiện tại (tên, chức vụ).
- Trạng thái hôm nay.
- Báo cáo hiệu suất cá nhân.
- Báo cáo quản trị (chỉ Admin).
- Lịch sử tháng trước.

---

## 15. Realtime & Thông báo

### Supabase Realtime
Lắng nghe thay đổi realtime trên 6 bảng:

| Bảng | Hành động |
|------|-----------|
| `attendance_logs` | Cập nhật logs khi có chấm công mới |
| `requests` | Cập nhật đơn OT/Trễ/Phép/Ứng lương/Đổi ngày nghỉ/Đổi thông tin (kể cả DELETE khi NV huỷ đề nghị) |
| `bonuses` | Cập nhật thưởng/phạt |
| `attendance_overrides` | Cập nhật override |
| `profiles` | Cập nhật khi có nhân viên mới đăng ký / Admin sửa hồ sơ. **Sau khi siết RLS (mục 2)** nhân viên thường chỉ còn nhận sự kiện trên dòng của **chính mình** (→ `refreshCurrentUser`); tên/ảnh mới của đồng nghiệp chỉ hiện khi tải lại trang. |
| `payroll_periods` | Cập nhật khi chốt/mở lương |
| `settings` | Lịch nhóm làm Chủ Nhật (`weekend_schedule`) — chỉ có sự kiện nếu bảng nằm trong publication (`add_weekend_groups.sql` BƯỚC 5) |

### Thông báo
1. **Browser Notification** (nếu được cấp quyền).
2. **Audio Alert** (file `notification.mp3`).
3. **In-app Toast** (tự động ẩn sau 5 giây).

### Ai nhận thông báo gì?
| Sự kiện | Admin | Nhân viên |
|---------|-------|-----------|
| Có chấm công mới | ✅ | ❌ |
| Có đơn mới | ✅ | ❌ |
| Đơn được duyệt/từ chối | ❌ | ✅ (của mình) |
| Thưởng/Phạt mới | ❌ | ✅ (của mình) |
| Nhân viên mới đăng ký | ✅ | ❌ |
| Chốt lương | ❌ | ✅ |
| Xếp vào / bỏ khỏi nhóm làm CN; đổi lịch CN của nhóm | ❌ | ✅ (push, một lần mỗi người) |
| Sáng T2–T7: chưa có đơn đổi ngày nghỉ cho CN tuần này | Telegram (danh sách tên) | ✅ (push từ cron) |

---

## 16. Xác minh vị trí

### GPS (Haversine)
- Tính khoảng cách bằng **công thức Haversine** (bán kính Trái Đất = 6371km).
- Cấu hình: `enableHighAccuracy: true`, timeout: 10s.
- Tự động refresh mỗi 60 giây.

### IP
- Lấy IP công cộng qua **ipify** (Primary) → **ipapi** (Fallback).
- So sánh prefix IP (vd: `113.161`).
- Nếu offline → Fallback: `127.0.0.1 (Offline)`.

### Cấu hình (Admin)
- GPS tọa độ công ty + bán kính cho phép.
- IP prefix wifi công ty.
- Lưu vào bảng `settings` trên Supabase.

---

## 17. Cấu trúc dữ liệu

### Profile nhân viên (`UserProfile`)
| Trường | Kiểu | Mô tả |
|--------|------|-------|
| `id` | UUID | ID Supabase Auth |
| `name` | string | Họ tên |
| `employeeCode` | string | Mã NV (NV001...) |
| `role` | UserRole | Vai trò |
| `status` | UserStatus | ACTIVE/PENDING/LOCKED |
| `email` | string | Email |
| `baseSalary` | number | Lương cơ bản |
| `allowance` | number | Phụ cấp |
| `insuranceSalary` | number | Lương đóng BHXH |
| `workDays` | string | "1,2,3,4,5,6" |
| `contractType` | string | Loại hợp đồng |
| `contractDate` | string | Ngày ký HĐ |
| `dateOfBirth` | string | Ngày sinh |
| `usedLeaveLegacy` | number | Phép đã dùng trước khi dùng phần mềm / điều chỉnh tay |
| `resignationDate` | string | Ngày nghỉ việc |
| `phone` | string \| null | Số điện thoại, 10 số bắt đầu bằng 0; **không trùng** (unique index `profiles_phone_unique`); null = chưa khai |
| `isDirectoryOnly` | boolean | `true` = hồ sơ rút gọn từ view `employee_directory` — không có lương/email/SĐT, **không** đưa vào tính lương |
| `weekendGroup` | 'A' \| 'B' \| null | Nhóm làm Chủ Nhật luân phiên (cột `weekend_group`); null = chưa xếp. Chỉ Admin sửa. Xem mục 6d. |

### Loại hợp đồng (`contractType`)
| Giá trị | Mô tả |
|---------|-------|
| `Hợp đồng chính thức` | Đủ quyền lợi |
| `Hợp đồng thử việc` | Thử việc |
| `Part-time` | Bán thời gian |
| `CTV` | Cộng tác viên |

---

## 18. Vai trò nhân viên

| Vai trò | OT tự động | Ghi chú |
|---------|-----------|---------|
| `Admin` | ✅ | Toàn quyền hệ thống |
| `Nhân Viên Kinh Doanh` | ❌ | Bị chặn OT |
| `Nhân Viên Sản Xuất` | ✅ | |
| `Nhân Viên Bình File` | ✅ | |
| `Nhân Viên Thiết Kế` | ✅ | |
| `Nhân Viên Kế Toán` | ❌ | Bị chặn OT |
| `Nhân Viên Marketing` | ❌ | Bị chặn OT |
| `Quản Lý Sản Xuất` | ✅ | |

---

## 19. Backup & Import

### Backup JSON
- Xuất toàn bộ dữ liệu (nhân sự, logs, đơn, thưởng/phạt, lễ, override) thành file JSON.
- Tên file: `smart-timekeeper-backup-YYYY-MM-DD-HHmm.json`.

### Import Excel
- Hỗ trợ nhập chấm công từ file Excel (.xlsx).
- Cột hỗ trợ (tiếng Anh & Việt): `Email`, `Name/Tên`, `Code/Mã NV`, `Timestamp/Ngày`, `Type/Loại`.
- Khớp nhân viên theo: Email → Mã NV → Tên (ưu tiên theo thứ tự).
- Hỗ trợ cả serial date (Excel) và ISO date string.

---

## Phụ lục: Hằng số quan trọng

```typescript
TIME_RULES = {
  MORNING_START: "08:00",
  MORNING_END: "12:00",
  AFTERNOON_START: "13:30",
  AFTERNOON_END: "17:30",
  LATE_BUFFER_MINUTES: 5,        // Buffer trễ: 5 phút
  OT_AUTO_TRIGGER_MINUTES: 15,   // Ngưỡng tự động tính OT: 15 phút
  SNAP_MIN_MINUTES: 230,         // Snap-to-grid min: ~3h50
  SNAP_MAX_MINUTES: 250,         // Snap-to-grid max: ~4h10
  SESSION_FULL_MINUTES: 240      // 1 ca = 4 tiếng
}

OT_MULTIPLIERS = {
  WEEKDAY: 1.5,   // Ngày thường
  SUNDAY: 2.0,    // Chủ nhật
  HOLIDAY: 4.0    // Ngày lễ
}

INSURANCE_RATE = 10.5%  // Tỷ lệ đóng BHXH
LEAVE_DAYS_PER_MONTH = 1        // Tích luỹ 1 ngày phép/tháng làm việc
LEAVE_MAX_DAYS_PER_YEAR = 12    // Trần quỹ phép 1 năm
MONTHLY_PAID_LEAVE_QUOTA = 2    // Trần 2 ngày phép năm/tháng (chỉ áp cho NV tự xin nghỉ)
MAX_SWAP_BACKDATE_DAYS = 7      // NV chỉ gửi đơn đổi ngày nghỉ trong 7 ngày sau CN làm bù (utils/restDay.ts)
```
