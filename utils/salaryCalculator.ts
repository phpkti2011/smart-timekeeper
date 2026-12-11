
import {
  eachDayOfInterval,
  startOfMonth,
  endOfMonth,
  startOfDay,
  isSameDay,
  isSunday,
  isFuture,
  isSameMonth,
  differenceInYears,
  format,
  differenceInMonths,
  differenceInDays,
  subMonths,
  parseISO,
} from 'date-fns';
import {
  AttendanceLog,
  OTRequest,
  LateRequest,
  UserProfile,
  SalaryAdvanceRequest,
  BonusFine,
  MonthlySalaryReport,

  Holiday,
  OverrideLog,
  SalaryChange,
  LeaveRequest,
  SwapRequest
} from '../types';
import { calculateDailyStats } from './attendanceCalculator';
import { isPaidLeaveType, isInsuranceLeaveType, accruesAnnualLeave } from './leaveTypes';
import { resolveRestDay } from './restDay';

// Helper to determine the effective salary attributes based on history
// Returns the salary configuration that was active on the target date.
export const getEffectiveSalaryAttributes = (
  employee: UserProfile,
  date: Date,
  salaryHistory: SalaryChange[]
): { baseSalary: number; allowance: number; insuranceSalary: number } => {
  if (!salaryHistory || salaryHistory.length === 0) {
    return {
      baseSalary: employee.baseSalary || 0,
      allowance: employee.allowance || 0,
      insuranceSalary: employee.insuranceSalary || 0
    };
  }

  // 1. Find changes effective on or before the target date
  // We use the END of the target month to be generous, or START?
  // Usually salary applies for the whole month.
  // Logic: "Effective Date" means it starts applying from that day.
  // If effective date is 15th Jan, does it apply to whole Jan? Or pro-rated?
  // Constraint: Simple version -> Wins if effective <= EndOfMonth.
  // User asked for "apply from set time".
  // Let's assume standard practice: Valid for the month if valid at start/end.
  // Safer: Check against `endOfMonth(date)`.
  const validChanges = salaryHistory.filter(h =>
    h.userId === employee.id && new Date(h.effectiveDate) <= endOfMonth(date)
  );

  // 2. Sort by date desc (latest first)
  validChanges.sort((a, b) => new Date(b.effectiveDate).getTime() - new Date(a.effectiveDate).getTime());

  if (validChanges.length > 0) {
    const active = validChanges[0];
    return {
      baseSalary: Number(active.baseSalary),
      allowance: Number(active.allowance),
      insuranceSalary: Number(active.insuranceSalary)
    };
  }

  return {
    baseSalary: employee.baseSalary || 0,
    allowance: employee.allowance || 0,
    insuranceSalary: employee.insuranceSalary || 0
  };
};

// Helper to check if a date is a working day based on employee's workDays string "1,2,3,4,5,6"
// 0=Sun, 1=Mon, ..., 6=Sat
const isWorkingDay = (date: Date, workDaysStr: string = "1,2,3,4,5,6"): boolean => {
  const day = date.getDay(); // 0-6
  // Map JS Date day (0=Sun, 1=Mon) to our string format (1=Mon, ..., 7=Sun)
  let customDay = day === 0 ? 7 : day;

  return workDaysStr.split(',').map(s => parseInt(s.trim())).includes(customDay);
};

// Helper to calculate late count for a specific month
// Used for consecutive late penalty calculation and user notification
export const getLateCountForMonth = (
  targetMonth: Date,
  logs: AttendanceLog[],
  lateRequests: LateRequest[],
  overrides: OverrideLog[],
  holidays: Holiday[],
  employee: UserProfile,
  leaveRequests: LeaveRequest[],
  swapRequests: SwapRequest[] = []
): number => {
  const start = startOfMonth(targetMonth);
  const end = endOfMonth(targetMonth);
  const allDays = eachDayOfInterval({ start, end });

  let lateCount = 0;

  allDays.forEach(day => {
    if (isFuture(day) && !isSameDay(day, new Date())) return;

    const dayLogs = logs.filter(l => isSameDay(l.timestamp, day));
    const dayOtReqs: OTRequest[] = []; // Not needed for late count
    const dayLateReqs = lateRequests.filter(r => isSameDay(r.date, day));
    const override = overrides.find(o => isSameDay(o.date, day));

    const stats = calculateDailyStats(
      day,
      dayLogs,
      employee.role,
      holidays,
      0,
      dayOtReqs,
      dayLateReqs,
      leaveRequests,
      override,
      swapRequests
    );

    if (stats.isLate && !stats.isExcused) {
      lateCount++;
    }
  });

  return lateCount;
};


// Helper to check for birthday bonus eligibility
export const getVirtualBirthdayBonus = (
  employee: UserProfile,
  targetDate: Date
): BonusFine | null => {
  // Chỉ HĐ chính thức mới có thưởng sinh nhật (thử việc / Part-time / CTV không có).
  // Dùng chung luật với phép năm: contractType rỗng (hồ sơ cũ) coi như chính thức.
  if (!accruesAnnualLeave(employee)) return null;
  // Thâm niên tính từ ngày ký HĐ CHÍNH THỨC, không tính thời gian thử việc (anh Phúc
  // chốt 06/12/2026). Chưa nhập ngày này thì tạm dùng ngày vào làm — giống phép năm,
  // để hồ sơ cũ chỉ có một ô ngày không bị mất thưởng oan.
  const seniorityStart = employee.officialContractDate || employee.contractDate;
  if (!employee.dateOfBirth || !seniorityStart) return null;

  // Cột DATE về dạng 'YYYY-MM-DD' → parseISO đọc theo giờ LOCAL. new Date('1995-03-01')
  // là nửa đêm UTC nên ở múi giờ âm sẽ lùi về 28/02 và trượt sang tháng khác.
  const dob = parseISO(employee.dateOfBirth);
  if (isNaN(dob.getTime())) return null;

  // So THÁNG, KHÔNG so năm. Trước đây dùng isSameMonth(targetDate, dob): hàm này của
  // date-fns so cả năm, nên 03/1995 ≠ 03/2026 và thưởng sinh nhật KHÔNG BAO GIỜ được
  // cộng tự động (lỗi có từ commit đầu, test "getVirtualBirthdayBonus" trong
  // scripts/pure.test.ts bắt được).
  if (dob.getMonth() !== targetDate.getMonth()) return null;

  // Thâm niên đo tới CUỐI tháng sinh nhật, phải đủ 1 năm.
  // parseISO: đọc 'YYYY-MM-DD' theo giờ local, tránh lệch ngày ở múi giờ âm.
  const seniorityDate = parseISO(seniorityStart);
  if (isNaN(seniorityDate.getTime())) return null;
  const yearsOfService = differenceInYears(endOfMonth(targetDate), seniorityDate);
  if (yearsOfService < 1) return null;

  let amount = 0;
  let tierLabel = '';

  // Nhãn ghi theo KHOẢNG, không ghi "1 năm" trơn: NV làm 1 năm 8 tháng đọc "1 năm"
  // sẽ tưởng phần mềm tính sai thâm niên.
  if (yearsOfService >= 5) {
    amount = 300000;
    tierLabel = 'từ 5 năm';
  } else if (yearsOfService >= 2) {
    amount = 200000;
    tierLabel = '2–5 năm';
  } else {
    amount = 100000;
    tierLabel = '1–2 năm';
  }

  const birthday = new Date(targetDate.getFullYear(), dob.getMonth(), dob.getDate()); // sinh nhật trong năm đang tính
  // parseISO: đọc 'YYYY-MM-DD' theo giờ local, tránh lùi tháng ở múi giờ âm
  // Ghi rõ mốc nào đang được dùng để NV tự đối chiếu được
  const startLabel = employee.officialContractDate
    ? `, ký HĐ chính thức ${format(seniorityDate, 'MM/yyyy')}`
    : `, vào làm ${format(seniorityDate, 'MM/yyyy')}`;

  return {
    id: `virtual-birthday-${employee.id}-${format(targetDate, 'yyyy-MM')}`,
    userId: employee.id,
    date: birthday,
    amount: amount,
    type: 'BONUS',
    reason: `Thưởng sinh nhật ${format(birthday, 'dd/MM')} 🎂`,
    detail: `Thâm niên ${tierLabel}${startLabel} · Công ty tự động thưởng`
  };
};

/** Khoản tự động (không có trong bảng bonuses) → giao diện không cho sửa/xoá. */
export const isVirtualBonus = (b: BonusFine): boolean => b.id.startsWith('virtual-');

/**
 * Thưởng sinh nhật THỰC SỰ được cộng vào lương tháng này: như getVirtualBirthdayBonus
 * nhưng bỏ nếu NV đã nghỉ việc trước sinh nhật. Màn hình hiển thị phải dùng hàm này
 * (không dùng getVirtualBirthdayBonus trực tiếp) để dòng ghi chú khớp đúng con số
 * calculateMonthlySalary đã cộng.
 */
export const getBirthdayBonusForMonth = (employee: UserProfile, targetDate: Date): BonusFine | null => {
  const bonus = getVirtualBirthdayBonus(employee, targetDate);
  if (!bonus) return null;
  const resignDate = employee.resignationDate ? new Date(employee.resignationDate) : null;
  if (resignDate && new Date(bonus.date) > resignDate) return null;
  return bonus;
};

// Helper to round to nearest 1000 VND
const roundToThousands = (amount: number): number => {
  return Math.round(amount / 1000) * 1000;
};

/** Số ngày công tối thiểu trong tháng nghỉ việc để vẫn phải đóng bảo hiểm. */
export const INSURANCE_MIN_PAID_DAYS = 14;

export interface InsuranceBreakdown {
  total: number;
  bhxh: number; // 8%
  bhyt: number; // 1,5%
  bhtn: number; // 1%
  /** Có giá trị khi tháng này không trừ bảo hiểm — dòng giải thích cho bảng lương. */
  exemptReason?: string;
}

/**
 * Phần bảo hiểm nhân viên đóng: BHXH 8% + BHYT 1,5% + BHTN 1% = 10,5% lương đóng BH.
 *
 * Theo hướng dẫn BHXH, ai không làm việc và không hưởng lương (hoặc nghỉ hưởng
 * thai sản) từ 14 ngày làm việc trở lên trong tháng thì tháng đó không đóng.
 * Hai đường miễn:
 *  1. NV ĐÃ NGHỈ VIỆC (chốt 07/12/2026): công hưởng lương (đi làm + phép có lương
 *     + lễ) dưới 14.
 *  2. NV đang làm (chốt 11/12/2026): nghỉ từ 14 ngày làm việc trở lên theo đơn ĐÃ
 *     DUYỆT loại "BHXH chi trả" (thai sản, ốm...) hoặc "không lương" — đếm cả ngày
 *     chưa tới trong tháng (xem countNoPayLeaveDays) nên tạm tính giữa tháng vẫn đúng.
 *     Vắng mà KHÔNG có đơn thì vẫn trừ đủ: phần mềm không đoán lý do vắng.
 *
 * Làm tròn: tổng giữ nguyên như trước (10,5% rồi tròn nghìn) để không đổi số
 * cũ; BHYT, BHTN tròn nghìn riêng, BHXH = phần còn lại để 3 dòng cộng đúng tổng.
 */
export const computeInsuranceDeduction = (
  insuranceSalary: number,
  paidDays: number,
  resignationDate: Date | null,
  targetDate: Date,
  noPayLeaveDays: number = 0 // ngày làm việc nghỉ theo đơn BHXH chi trả / không lương
): InsuranceBreakdown => {
  if (resignationDate && resignationDate <= endOfMonth(targetDate) && paidDays < INSURANCE_MIN_PAID_DAYS) {
    return {
      total: 0, bhxh: 0, bhyt: 0, bhtn: 0,
      exemptReason: `Nghỉ việc ${format(resignationDate, 'dd/MM/yyyy')}, tháng này làm ${paidDays} công (dưới ${INSURANCE_MIN_PAID_DAYS}) nên không đóng BH`,
    };
  }
  if (noPayLeaveDays >= INSURANCE_MIN_PAID_DAYS) {
    return {
      total: 0, bhxh: 0, bhyt: 0, bhtn: 0,
      exemptReason: `Tháng này nghỉ ${noPayLeaveDays} ngày theo đơn (BHXH chi trả / không lương), từ ${INSURANCE_MIN_PAID_DAYS} ngày trở lên nên không đóng BH`,
    };
  }
  const total = roundToThousands(insuranceSalary * 0.105);
  const bhyt = roundToThousands(insuranceSalary * 0.015);
  const bhtn = roundToThousands(insuranceSalary * 0.01);
  return { total, bhxh: total - bhyt - bhtn, bhyt, bhtn };
};

/**
 * Số NGÀY LÀM VIỆC trong tháng nghỉ theo đơn ĐÃ DUYỆT loại BHXH chi trả hoặc không
 * lương — căn cứ miễn bảo hiểm (computeInsuranceDeduction, đường 2).
 * Đếm CẢ THÁNG, kể cả ngày chưa tới: đơn thai sản đã duyệt thì biết trước, tạm tính
 * giữa tháng phải ra đúng. Cùng quy tắc nhận đơn với calculateDailyStats (đơn APPROVED
 * phủ ngày đó; ngày nghỉ tuần — kể cả T7 đã đổi — và ngày lễ cả ngày không tính), nhưng
 * KHÔNG gọi calculateDailyStats: hàm đó coi ngày không có log là "vắng" và bỏ mất đơn
 * nửa ngày. Đơn nửa ngày (1 ngày, sáng/chiều) tính 0,5. Ngoài thời gian làm việc
 * (trước ngày vào / sau ngày nghỉ việc) không đếm.
 */
export const countNoPayLeaveDays = (
  targetDate: Date,
  employee: UserProfile,
  leaveRequests: LeaveRequest[],
  holidays: Holiday[] = [],
  swapRequests: SwapRequest[] = []
): number => {
  const contract = employee.contractDate ? startOfDay(new Date(employee.contractDate)) : null;
  const resign = employee.resignationDate ? startOfDay(new Date(employee.resignationDate)) : null;
  const mine = leaveRequests.filter(r => r.userId === employee.id || !r.userId);
  let days = 0;
  eachDayOfInterval({ start: startOfMonth(targetDate), end: endOfMonth(targetDate) }).forEach(day => {
    if (contract && day < contract) return;
    if (resign && day > resign) return;
    if (resolveRestDay(day, swapRequests, holidays).isRestDay) return;
    const holiday = holidays.find(h => isSameDay(h.date, day));
    if (holiday && (!holiday.duration || holiday.duration === 'FULL')) return;
    const lv = mine.find(r =>
      r.status === 'APPROVED' &&
      day >= startOfDay(r.startDate) && day <= startOfDay(r.endDate));
    if (!lv || !(isInsuranceLeaveType(lv.leaveType) || lv.leaveType === 'UNPAID')) return;
    const fullDay = lv.duration === 'FULL' || !isSameDay(lv.startDate, lv.endDate);
    days += fullDay ? 1 : 0.5;
  });
  return days;
};

export const calculateMonthlySalary = (
  targetDate: Date,
  logs: AttendanceLog[],
  otRequests: OTRequest[],
  lateRequests: LateRequest[],
  advances: SalaryAdvanceRequest[],
  bonusesFines: BonusFine[], // All bonuses for this user, need filtering
  employee: UserProfile,
  overrides: OverrideLog[] = [],
  holidays: Holiday[] = [],
  salaryChanges: SalaryChange[] = [],
  leaveRequests: LeaveRequest[] = [], // NEW: Leave Requests
  swapRequests: SwapRequest[] = [], // Đơn đổi ngày nghỉ (chỉ APPROVED có hiệu lực)
  generateMockDataForPast: boolean = false // không dùng, giữ ở cuối để không phá thứ tự tham số
): MonthlySalaryReport => {
  const start = startOfMonth(targetDate);
  const end = endOfMonth(targetDate);
  const allDays = eachDayOfInterval({ start, end });

  // --- AUTOMATIC BONUSES ---
  // Inject Birthday Bonus if eligible (only if not resigned before birthday)
  // (đã bỏ nếu nghỉ việc trước sinh nhật — xem getBirthdayBonusForMonth)
  const birthdayBonus = getBirthdayBonusForMonth(employee, targetDate);
  let effectiveBonuses = [...bonusesFines];
  if (birthdayBonus) effectiveBonuses.push(birthdayBonus);

  const workDaysStr = employee.workDays || "1,2,3,4,5,6";
  // Phòng thủ: đơn đổi của NV khác lọt vào sẽ biến Thứ 7 của NV này thành ×2.0
  const mySwaps = swapRequests.filter(s => s.userId === employee.id);

  // 0. Get Effective Salary Attributes (Debugging)
  const { baseSalary, allowance } = getEffectiveSalaryAttributes(employee, targetDate, salaryChanges);
  console.log(`[CalcSalary] ${employee.name} | Month: ${format(targetDate, 'MM/yyyy')}`);
  console.log(` - Profile Base: ${employee.baseSalary} | History Count: ${salaryChanges?.length}`);
  console.log(` - Effective Base: ${baseSalary} | Allowance: ${allowance}`);

  // 1. Calculate Standard Days in Month (CongChuan)
  // Công chuẩn tháng = đếm tất cả ngày làm việc trong tháng (T2-T7, trừ CN)
  // Không trừ ngày sau nghỉ việc — lương/ngày luôn chia cho công chuẩn cả tháng
  //
  // Đơn đổi ngày nghỉ ĐÃ DUYỆT sửa lịch của riêng NV này: Thứ 7 nghỉ bù không
  // đếm, Chủ Nhật làm bù có đếm. Trong cùng tháng thì bù trừ bằng 0. Khi đơn
  // vắt tháng (T7 30/09 – CN 01/10): tháng 9 giảm 1, tháng 10 tăng 1 — nhờ vậy
  // NV làm đủ vẫn đủ công cả hai tháng, và nếu bỏ làm CN thì thiếu công rơi
  // đúng vào tháng 10 chứ không đổ ngược về tháng 9.
  const employeeResignDate = employee.resignationDate ? new Date(employee.resignationDate) : null;
  let standardDaysInMonth = 0;
  allDays.forEach(day => {
    const kind = mySwaps.length > 0 ? resolveRestDay(day, mySwaps, holidays).kind : 'WORKDAY';
    if (kind === 'SWAP_REST') return;
    if (kind === 'SWAP_WORK' || isWorkingDay(day, workDaysStr)) {
      standardDaysInMonth++;
    }
  });

  // Avoid division by zero
  if (standardDaysInMonth === 0) standardDaysInMonth = 26;

  let totalActualWorkDays = 0;
  let totalRealWorkDays = 0;
  let totalPaidLeaveDays = 0;
  let totalConvertedOTDays = 0;
  let totalLateCount = 0;

  // 2. Pre-group data by date for O(1) lookup instead of O(n) filter per day
  const logsByDate = new Map<string, typeof logs>();
  logs.forEach(l => {
    const key = format(l.timestamp, 'yyyy-MM-dd');
    if (!logsByDate.has(key)) logsByDate.set(key, []);
    logsByDate.get(key)!.push(l);
  });
  const otReqsByDate = new Map<string, typeof otRequests>();
  otRequests.forEach(r => {
    const key = format(r.date, 'yyyy-MM-dd');
    if (!otReqsByDate.has(key)) otReqsByDate.set(key, []);
    otReqsByDate.get(key)!.push(r);
  });
  const lateReqsByDate = new Map<string, typeof lateRequests>();
  lateRequests.forEach(r => {
    const key = format(r.date, 'yyyy-MM-dd');
    if (!lateReqsByDate.has(key)) lateReqsByDate.set(key, []);
    lateReqsByDate.get(key)!.push(r);
  });
  const overridesByDate = new Map<string, (typeof overrides)[0]>();
  overrides.forEach(o => {
    overridesByDate.set(format(o.date, 'yyyy-MM-dd'), o);
  });

  // Nếu nhân viên có ngày vào làm, không tính ngày trước đó (bao gồm cả ngày lễ)
  const employeeContractDate = employee.contractDate ? new Date(employee.contractDate) : null;

  // Aggregate Daily Stats
  allDays.forEach(day => {
    // If future, skip
    if (isFuture(day) && !isSameDay(day, new Date())) return;

    // If employee resigned, skip all days AFTER resignation date
    if (employeeResignDate && day > employeeResignDate) return;

    // Nếu nhân viên vào làm sau ngày này → bỏ qua (không tính lương lễ, không tính công)
    if (employeeContractDate && day < employeeContractDate && !isSameDay(day, employeeContractDate)) return;

    // O(1) lookup instead of O(n) filter
    const dayKey = format(day, 'yyyy-MM-dd');
    const dayLogs = logsByDate.get(dayKey) || [];
    const dayOtReqs = otReqsByDate.get(dayKey) || [];
    const dayLateReqs = lateReqsByDate.get(dayKey) || [];
    const override = overridesByDate.get(dayKey);

    // Calculate Stats
    const stats = calculateDailyStats(
      day,
      dayLogs,
      employee.role,
      holidays,
      0, // approvedLeave placeholder
      dayOtReqs,
      dayLateReqs,
      leaveRequests, // Pass actual leave requests
      override,
      mySwaps
    );

    // Aggregate — ngày nghỉ tuần (CN hoặc T7 đã đổi) không góp công chuẩn;
    // Chủ Nhật đã đổi thành ngày làm thì isRestDay = false nên được cộng.
    if (!stats.isRestDay) {
      totalActualWorkDays += stats.standardWorkDays;

      // Split Real vs Leave
      if (stats.status === 'leave' && stats.leaveRequest && isPaidLeaveType(stats.leaveRequest.leaveType)) {
        // Chỉ cộng đúng phần nghỉ phép (0.5 nếu nửa ngày, 1.0 nếu cả ngày)
        // KHÔNG cộng cả standardWorkDays vì có thể bao gồm phần đi làm thực tế (vd: nghỉ chiều, sáng đi làm)
        const leavePortion = stats.leaveRequest.duration === 'FULL' ? 1.0 : 0.5;
        totalPaidLeaveDays += leavePortion;
        // Phần đi làm còn lại tính vào Real Work Days
        const workPortion = stats.standardWorkDays - leavePortion;
        if (workPortion > 0) {
          totalRealWorkDays += workPortion;
        }
      } else if (stats.status === 'holiday') {
        // Holiday counts as paid leave equivalent usually, or separate?
        // Usually Paid Holiday = Paid Leave in generic sense, but let's keep it in "Real" or separate?
        // "Real Work" implies presence. Holiday is paid absence.
        // Let's count Holiday as Paid Leave for this visual breakdown, or Keep it in Real?
        // User asked to separate "Công nghỉ phép". Holiday is "Công Lễ".
        // Let's put Holiday in Paid Leave bucket for now or create another?
        // Simpler: If status is 'holiday', add to Paid Leave Days?
        // Or just keep it in Actual Work but not Real Work?
        // Let's assume User mainly cares about APPROVED LEAVE.
        // For now, if Holiday -> Add to Paid Leave Days to separate it from "Real Work".
        totalPaidLeaveDays += stats.standardWorkDays;
      } else {
        totalRealWorkDays += stats.standardWorkDays;
      }
    }
    totalConvertedOTDays += stats.otBreakdown.totalConvertedDays;

    if (stats.isLate && !stats.isExcused) {
      totalLateCount++;
    }
  });

  // ROUNDING STEP: Ensure calculation matches the 2-decimal display
  // This "WYSIWYG" approach prevents confusion when users manually check based on displayed numbers.
  totalActualWorkDays = Math.round(totalActualWorkDays * 100) / 100;
  totalRealWorkDays = Math.round(totalRealWorkDays * 100) / 100;
  totalPaidLeaveDays = Math.round(totalPaidLeaveDays * 100) / 100;
  totalConvertedOTDays = Math.round(totalConvertedOTDays * 100) / 100;

  // 3. Calculate Rates (USING HISTORY)
  const effectiveAttributes = getEffectiveSalaryAttributes(employee, targetDate, salaryChanges);

  const salaryPerDay = effectiveAttributes.baseSalary / standardDaysInMonth;
  const allowancePerDay = effectiveAttributes.allowance / standardDaysInMonth;

  // 4. Calculate Income
  // 4. Calculate Income
  const rawGrossSalary = salaryPerDay * (totalActualWorkDays + totalConvertedOTDays);
  const rawGrossAllowance = allowancePerDay * totalActualWorkDays; // Allowance usually strictly on standard days

  const grossSalary = roundToThousands(rawGrossSalary);
  const grossAllowance = roundToThousands(rawGrossAllowance);

  // Bonuses (Filter by month + resignation date)
  let totalBonus = 0;
  let otherFines = 0;
  const resignationDate = employee.resignationDate ? new Date(employee.resignationDate) : null;

  effectiveBonuses.forEach(bf => {
    if (isSameMonth(bf.date, targetDate)) {
      if (bf.type === 'BONUS') {
        // Skip bonuses after resignation date
        if (resignationDate && new Date(bf.date) > resignationDate) {
          return; // Don't count this bonus
        }
        totalBonus += Math.abs(bf.amount);
      } else {
        otherFines += Math.abs(bf.amount);
      }
    }
  });

  // Apply rounding to accumulated bonuses/fines
  totalBonus = roundToThousands(totalBonus);
  otherFines = roundToThousands(otherFines);

  // 5. Calculate Deductions

  // Late Penalty Tier (Updated Feb 2026)
  // Lần 1: Nhắc nhở. Lần 2: 20% phụ cấp. Lần 3: 50% phụ cấp. Lần 4: 100% phụ cấp.
  let latePenalty = 0;

  if (totalLateCount === 1) {
    latePenalty = 0; // Nhắc nhở
  } else if (totalLateCount === 2) {
    latePenalty = grossAllowance * 0.2; // Trừ 20% phụ cấp 1 tháng
  } else if (totalLateCount === 3) {
    latePenalty = grossAllowance * 0.5; // Trừ 50% phụ cấp 1 tháng
  } else if (totalLateCount >= 4) {
    latePenalty = grossAllowance; // Trừ 100% phụ cấp 1 tháng
  }

  // --- Consecutive late months check (for warnings/flags, not auto-deduction) ---
  // 3 tháng liên tiếp có trễ (≥2 lần/tháng) → cắt thưởng lễ (admin handles manually)
  // 6 tháng liên tiếp có trễ (≥2 lần/tháng) → họp BGĐ (admin handles manually)
  const prevMonths = Array.from({ length: 5 }, (_, i) => subMonths(targetDate, i + 1));
  const prevMonthLateCounts = prevMonths.map(m =>
    getLateCountForMonth(m, logs, lateRequests, overrides, holidays, employee, leaveRequests, mySwaps)
  );

  const currentHasLate = totalLateCount >= 2;
  const consecutiveLateMonths = currentHasLate
    ? 1 + prevMonthLateCounts.findIndex(c => c < 2)
    : 0;
  // If findIndex returns -1 (all months have late), consecutiveLateMonths = 1 + (-1) = 0 → fix:
  const actualConsecutive = currentHasLate
    ? (prevMonthLateCounts.every(c => c >= 2) ? prevMonthLateCounts.length + 1 : consecutiveLateMonths)
    : 0;

  const isConsecutive3Months = actualConsecutive >= 3;
  const isConsecutive6Months = actualConsecutive >= 6;

  if (isConsecutive6Months) {
    console.warn(`[CẢNH BÁO] ${employee.name}: 6 tháng liên tiếp có đi trễ → Cần họp BGĐ xử lý!`);
  } else if (isConsecutive3Months) {
    console.warn(`[CẢNH BÁO] ${employee.name}: 3 tháng liên tiếp có đi trễ → Cắt thưởng lễ trong năm!`);
  }

  // Cap Penalty at Gross Allowance (cannot deduct more than earned)
  if (latePenalty > grossAllowance) {
    latePenalty = grossAllowance;
  }

  latePenalty = roundToThousands(latePenalty);

  // Insurance — 10,5% lương đóng BH (theo lịch sử lương); miễn khi nghỉ việc dưới 14 công
  // hoặc nghỉ từ 14 ngày làm việc theo đơn BHXH chi trả / không lương
  const insurance = computeInsuranceDeduction(
    effectiveAttributes.insuranceSalary, totalActualWorkDays, employeeResignDate, targetDate,
    countNoPayLeaveDays(targetDate, employee, leaveRequests, holidays, mySwaps)
  );
  const insuranceDeduction = insurance.total;



  // Advances (Sum only Approved Advances for the target month)
  let totalAdvances = 0;
  advances.forEach(adv => {
    if (adv.status === 'APPROVED' && isSameMonth(adv.date, targetDate)) {
      totalAdvances += adv.amount;
    }
  });

  // 6. Final Net
  const totalIncome = grossSalary + grossAllowance + totalBonus;
  const totalDeductions = latePenalty + insuranceDeduction + totalAdvances + otherFines;
  const netSalary = totalIncome - totalDeductions;

  return {
    month: start,
    standardDaysInMonth,
    totalActualWorkDays,
    totalRealWorkDays,
    totalPaidLeaveDays,
    totalConvertedOTDays,
    totalLateCount,
    salaryPerDay,
    allowancePerDay,
    grossSalary,
    grossAllowance,
    totalBonus,
    latePenalty,
    insuranceDeduction,
    insuranceBreakdown: insurance,
    totalAdvances,
    otherFines,
    netSalary,

    // Effective Rates
    effectiveBaseSalary: effectiveAttributes.baseSalary,
    effectiveAllowance: effectiveAttributes.allowance,
    effectiveInsuranceSalary: effectiveAttributes.insuranceSalary,

    // Consecutive Late Warnings
    isConsecutive3Months,
    isConsecutive6Months
  };
};