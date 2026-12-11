# QUY CHẾ THƯỞNG & PHẠT — PHẦN MỀM CHẤM CÔNG P&D

*Tổng hợp ngày 06/12/2026, theo đúng cách phần mềm đang tính (đã đối chiếu với code, không chỉ tài liệu).*

---

## 1. Thưởng phạt nằm ở đâu trong lương

```
Thực lãnh = (Lương theo công + Phụ cấp theo công + THƯỞNG)
          − (PHẠT ĐI TRỄ + Bảo hiểm 10,5% + Ứng lương + PHẠT KHÁC)
```

Mọi khoản tiền được làm tròn về **1.000đ** gần nhất.

**Bảo hiểm 10,5%** là phần nhân viên đóng theo luật: BHXH 8% + BHYT 1,5% + BHTN 1%, tính trên lương đóng BH. Bảng lương ghi tách 3 mục này. **Tháng nghỉ việc** mà làm **dưới 14 công** (gồm cả phép có lương và lễ) thì không trừ bảo hiểm. Từ 14 công trở lên thì trừ đủ. Người **đang làm** mà trong tháng **nghỉ từ 14 ngày làm việc trở lên theo đơn đã duyệt** loại *BHXH chi trả* (thai sản, ốm...) hoặc *không lương* thì tháng đó cũng không trừ bảo hiểm. Vắng không có đơn thì vẫn trừ. Nếu tổng khoản trừ lớn hơn thu nhập, thực lĩnh được giữ **số âm** (người đó còn nợ công ty) và bảng lương cảnh báo để kiểm tra.

---

## 2. CÁC KHOẢN THƯỞNG

### 2.1. Thưởng sinh nhật (phần mềm tự động cộng)

Không cần Admin nhập. Phần mềm tự cộng vào lương **tháng có ngày sinh nhật**.

| Thâm niên **kể từ ngày ký HĐ chính thức** (tính đến cuối tháng sinh nhật) | Mức thưởng |
|---|---|
| Dưới 1 năm | Không có |
| 1 năm đến dưới 2 năm | **100.000đ** |
| 2 năm đến dưới 5 năm | **200.000đ** |
| Từ 5 năm trở lên | **300.000đ** |

**Điều kiện:**
- Loại hợp đồng là **Hợp đồng chính thức**. Thử việc, Part-time và CTV không có thưởng sinh nhật.
- **Thời gian thử việc không tính** vào thâm niên.
- Hồ sơ có **ngày sinh**.
- Hồ sơ chưa nhập **Ngày ký HĐ chính thức** thì phần mềm tạm tính từ **ngày vào làm** (giống cách tính phép năm). Admin nên nhập đủ ngày này, nếu không người có thời gian thử việc sẽ được tính thâm niên dài hơn thực tế.
- Nhân viên đã nghỉ việc **trước** ngày sinh nhật thì không có thưởng.

**Ví dụ:** Nhân viên sinh 15/11, vào làm thử việc 03/2024, ký HĐ chính thức 05/2025.

| Cách tính | Thâm niên đến 30/11/2026 | Thưởng tháng 11/2026 |
|---|---|---|
| Từ ngày ký HĐ chính thức (**đang áp dụng**) | 1 năm 6 tháng | **100.000đ** |
| Nếu chưa nhập ngày ký HĐ chính thức (tính từ ngày vào làm) | 2 năm 8 tháng | 200.000đ |

**Trên bảng lương ghi:**
```
Thưởng sinh nhật 15/11 🎂                                    100.000 đ
Thâm niên 1–2 năm, ký HĐ chính thức 05/2025 · Công ty tự động thưởng
```

> Nếu trước đây Admin đã nhập tay khoản thưởng sinh nhật thì phải xóa bản nhập tay, nếu không nhân viên sẽ nhận **2 lần**.

### 2.2. Thưởng do Admin nhập

Dùng cho mọi khoản thưởng khác (thưởng lễ, thưởng doanh số, thưởng đột xuất…). Phần mềm **không có mức cố định**: Admin tự nhập số tiền và lý do.

- **Từng người:** Nhân sự › chọn nhân viên › tab Thưởng & Phạt › Thêm mới.
- **Nhiều người một lúc:** Lương › nút "Thưởng/Phạt Hàng Loạt".
- Lý do nhập vào sẽ hiện nguyên văn trên bảng lương của nhân viên. Nên ghi rõ để nhân viên hiểu.

---

## 3. CÁC KHOẢN PHẠT

### 3.1. Phạt đi trễ (phần mềm tự động trừ)

**Thế nào là trễ:**

| Ca | Giờ vào | Không tính trễ nếu chấm vào trước | Trễ từ |
|---|---|---|---|
| Sáng | 08:00 | 08:05 | 08:06 |
| Chiều | 13:30 | 13:35 | 13:36 |

- Có 5 phút du di. Quá 5 phút thì tính trễ **toàn bộ** số phút, kể từ giờ vào ca. Ví dụ vào 08:07 là trễ 7 phút, không phải 2 phút.
- Trễ cả sáng lẫn chiều trong **cùng một ngày** chỉ tính **1 lần**.
- Đếm theo từng tháng, sang tháng mới đếm lại từ 0.
- **Không tính trễ** vào: ngày lễ, ngày nghỉ phép cả ngày, và **ngày nghỉ tuần** (Chủ Nhật, hoặc Thứ 7 đã đổi ngày nghỉ). Đi làm ngày nghỉ tuần là tăng ca ×2, không có giờ vào ca bắt buộc.
- Chủ Nhật **làm bù** theo đơn đổi ngày nghỉ được coi là ngày làm bình thường, nên vẫn tính trễ.

**Mức phạt (trừ vào phụ cấp tháng đó):**

| Số lần trễ trong tháng | Hình thức |
|---|---|
| Lần 1 | Nhắc nhở, **không trừ tiền** |
| 2 lần | Trừ **20%** phụ cấp |
| 3 lần | Trừ **50%** phụ cấp |
| Từ 4 lần | Trừ **100%** phụ cấp |

**Lưu ý:** phần trăm được tính trên **phụ cấp thực nhận theo công**, không phải phụ cấp ghi trên hợp đồng. Tiền phạt trễ không bao giờ vượt quá phụ cấp thực nhận, nên không trừ vào lương chính.

**Ví dụ:** phụ cấp hợp đồng 1.300.000đ, công chuẩn 26 ngày.

| Trường hợp | Phụ cấp thực nhận | Trễ 2 lần | Trễ 3 lần | Trễ 4 lần trở lên |
|---|---|---|---|---|
| Đi đủ 26 công | 1.300.000 | −260.000 | −650.000 | −1.300.000 |
| Chỉ đi 20 công | 1.000.000 | −200.000 | −500.000 | −1.000.000 |

**Được miễn tính trễ khi:** nhân viên gửi **đơn giải trình đi trễ** và Admin **duyệt**. Lần trễ đó không bị đếm.

**Không bị trừ thêm tiền công:** chấm vào trễ ít (một buổi làm từ 3 giờ 50 phút trở lên) thì phần mềm vẫn làm tròn thành đủ nửa ngày công. Trễ nhiều hơn thì chỉ mất số phút không làm, ngoài khoản phạt phụ cấp ở trên.

### 3.2. Đi trễ nhiều tháng liên tiếp (chỉ cảnh báo, Admin tự xử lý)

"Tháng có trễ" ở đây nghĩa là tháng bị trễ **từ 2 lần** trở lên.

| Tình trạng | Hình thức theo quy định | Phần mềm làm gì |
|---|---|---|
| 3 tháng liên tiếp | Cắt thưởng các ngày lễ trong năm | Hiện **cảnh báo** cho Admin, **không tự trừ** |
| 6 tháng liên tiếp | Họp Ban Giám Đốc xử lý | Hiện **cảnh báo** cho Admin |

Muốn cắt thưởng lễ thì Admin phải **tự không nhập** (hoặc tự xóa) khoản thưởng lễ của người đó.

### 3.3. Phạt do Admin nhập

Giống thưởng ở mục 2.2: Admin tự nhập số tiền và lý do, từng người hoặc hàng loạt. Khoản này hiện trên bảng lương của nhân viên ở mục "Phạt / Vi phạm", kèm lý do.

### 3.4. Không phải phạt nhưng làm giảm lương

Các trường hợp sau **không bị phạt thêm tiền**, chỉ là không có công nên không có lương ngày đó:
- Vắng không phép.
- Nghỉ không lương (việc riêng, tang ông bà, cưới anh chị em…).
- Nghỉ chế độ do BHXH chi trả (thai sản, khám thai, vợ sinh con): công ty không trả, BHXH trả.

---

## 4. Quyền và quy trình

| Việc | Ai làm được |
|---|---|
| Thêm / sửa / xóa thưởng, phạt | **Chỉ Admin** |
| Sửa thưởng sinh nhật tự động | **Không ai**: chỉ xem được, muốn đổi thì sửa ngày sinh / ngày vào làm trong hồ sơ |
| Duyệt đơn giải trình đi trễ | Admin |
| Xác nhận đã đồng ý bảng lương | Nhân viên (sau khi hết tháng) |

- **Tháng đã chốt lương thì khóa:** không thêm, sửa hay xóa được thưởng phạt của tháng đó.
- Nhân viên đã bấm "Xác nhận lương" thì không tự hủy được, chỉ Admin hoàn tác.
- Đổi ngày sinh có thể làm thưởng sinh nhật chuyển sang tháng khác (chỉ ảnh hưởng tháng chưa chốt). Lúc duyệt đơn đổi thông tin, phần mềm sẽ hiện số tiền chênh lệch.

---

## 5. ⚠️ Điểm anh cần xem lại

Đây là những chỗ cách phần mềm đang tính có thể **khác với quy chế giấy** của công ty. Anh xác nhận giúp xem đúng ý chưa:

1. ✅ *Đã sửa 06/12/2026:* đi làm Chủ Nhật vào trễ **không còn** bị đếm là đi trễ.
2. ✅ *Đã sửa 06/12/2026:* thưởng sinh nhật chỉ dành cho hợp đồng chính thức, thâm niên tính từ ngày ký HĐ chính thức. **Việc cần làm:** Admin kiểm tra và nhập đủ "Ngày ký HĐ chính thức" (tab Phép năm) cho mọi nhân viên từng có thời gian thử việc.
3. **Cắt thưởng lễ khi trễ 3 tháng liên tiếp không tự động.** Phần mềm chỉ cảnh báo, Admin phải nhớ tự xử lý khi nhập thưởng lễ.
4. **Phạt trễ tính trên phụ cấp thực nhận**, không phải phụ cấp hợp đồng. Người nghỉ nhiều trong tháng mà trễ thì bị trừ ít hơn (xem ví dụ mục 3.1).
5. **Không có mức thưởng/phạt cố định nào khác** ngoài thưởng sinh nhật và phạt đi trễ. Các khoản như thưởng lễ, thưởng chuyên cần, phạt quên chấm công… nếu công ty có thì hiện Admin đang nhập tay.
