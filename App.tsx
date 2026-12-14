
import React, { useEffect, useState, useRef, useMemo } from 'react';
import * as XLSX from 'xlsx';
import {
  LogIn,
  LogOut,
  MapPin,
  Wifi,
  Sparkles,
  RefreshCw,
  AlertCircle,
  AlertTriangle,
  X,
  Settings,
  Home,
  CalendarDays,
  FileCheck,
  Sunrise,
  Sunset,
  Users,
  DollarSign,
  Calendar,
  Navigation,
  Briefcase,
  Lock,
  CheckCircle,
  Bell, // Added
  Info, // Added
  Repeat,
  ChevronRight,
  LayoutDashboard
} from 'lucide-react';
import { DigitalClock } from './components/DigitalClock';
import { TimeButton } from './components/TimeButton';
import { AttendanceHistory } from './components/AttendanceHistory';
import { MonthlyHistory } from './components/MonthlyHistory';
import { AiAssistant } from './components/AiAssistant'; // Added
import { AdminPanel } from './components/AdminPanel';
import { AdminDashboard } from './components/AdminDashboard';
import { RequestApproval } from './components/RequestApproval';
import { AdminPayrollManagement } from './components/AdminPayrollManagement';
import { OTRequestModal, OTModalMode, OTSubmitPayload } from './components/OTRequestModal';
import { LateExplanationModal } from './components/LateExplanationModal';
import { EmployeeManagement } from './components/EmployeeManagement';
import { AdminEmployeeDetail } from './components/AdminEmployeeDetail';
import { SalaryView } from './components/SalaryView';
import { BonusPenaltyModal } from './components/BonusPenaltyModal';
import { LeaveRequestModal } from './components/LeaveRequestModal';
import { SwapRequestModal, SwapSubmitPayload } from './components/SwapRequestModal';
import { ProfileScreen } from './components/ProfileScreen';
import { SalaryAdvanceModal } from './components/SalaryAdvanceModal'; // New Import
import { CompanyCalendar } from './components/CompanyCalendar';
import { HolidayAlert } from './components/HolidayAlert';
import { LeaveAlert } from './components/LeaveAlert';
import { BirthdayAlert } from './components/BirthdayAlert';
import { WeekendDutyAlert } from './components/WeekendDutyAlert';
import { AuthScreen } from './components/AuthScreen';
import { PushNotificationToggle } from './components/PushNotificationToggle';
import { InstallPrompt } from './components/InstallPrompt';
import { SalaryConfirmationModal } from './components/SalaryConfirmationModal';
import { AttendanceLog, AttendanceType, Coordinates, OTRequest, LateRequest, SalaryAdvanceRequest, RequestStatus, UserProfile, BonusFine, LeaveRequest, LeaveType, LeaveDuration, OverrideLog, Holiday, SalaryChange, SwapRequest, ProfileChangeRequest, ProfileChangeSet, ProfileField, WeekendGroup, WeekendSchedule } from './types';

import { COMPANY_SETTINGS, MOCK_USER, MOCK_EMPLOYEES, MOCK_BONUSES, MOCK_ADVANCES, MOCK_HOLIDAYS } from './constants';
import { calculateDistance, getCurrentPosition, getPublicIP } from './utils/geo';
import { generateAttendanceReport } from './services/geminiService';
import { calculateMonthlySalary } from './utils/salaryCalculator';
import { startOfMonth, eachDayOfInterval, endOfMonth, isFuture, isSameDay, differenceInDays, format, isSameMonth, subDays, subMonths, addDays } from 'date-fns';
import { getVirtualBirthdayBonus, getBirthdayBonusForMonth } from './utils/salaryCalculator';
import { accruesAnnualLeave, countLeaveDays, getPaidLeaveUsedThisMonth, getRemainingLeave, findOverlappingLeave, LEAVE_TYPE_LABEL, getRequestStatusText, MONTHLY_PAID_LEAVE_QUOTA } from './utils/leaveTypes';
import { validateOTRanges, toMinuteOfDay } from './utils/otRules';
import { parseRequestDate, formatVNDate } from './utils/dateInput';
import { mapLeaveRow } from './utils/leaveQueries';
import { fetchRecentAndPendingRequests, persistLeaveRequest, leaveSubmitErrorMessage, LeaveSubmission, updateRequestStatus, requestStatusErrorMessage } from './utils/requestPersistence';
import { mapSalaryChangeRow, saveSalaryChange, salarySaveErrorMessage, SalaryChangeInput } from './utils/salaryChanges';
import { mapSwapRow, toSwapRow, validateSwapRequest, describeSwap, describeSwapShort, findSwapBlockingLeave, makeRestDayPredicate, pairedSunday, SWAP_DEFAULT_REASON } from './utils/restDay';
import { parseWeekendSchedule, EMPTY_WEEKEND_SCHEDULE, WEEKEND_SCHEDULE_KEY, PUSH_HORIZON_WEEKS, diffSchedules, groupPushMessages, membersOf, membersWithoutSwap, swapsOfOtherGroup, sundayGroupFor, sundayOfWeek, saturdayBefore, findDutyHoliday, weekendGroupLabel, describeSundayDuty } from './utils/weekendGroups';
import { mapProfileRow, toProfileRow, validateProfileRequest, applyProfileChanges, revertProfileChanges, patchToColumns, describeProfileChangesShort, PROFILE_FIELD_LABEL } from './utils/profileChange';
import { removeAvatarPath, removePendingAvatars } from './utils/avatarStorage';
import { isResignedAndHidden, isWorkingEmployee, mapFullProfileRow, mapDirectoryRow } from './utils/employeeFilters';
import { supabase } from './utils/supabaseClient';
import { sendPushToUser, sendPushToManagers } from './utils/pushNotifications';

// Helper: Lấy tên gọi (từ cuối) và so sánh theo bảng chữ cái tiếng Việt
const getGivenName = (fullName: string): string => {
  const parts = (fullName || '').trim().split(/\s+/);
  return parts.length ? parts[parts.length - 1] : '';
};
const compareByGivenName = (a: UserProfile, b: UserProfile): number => {
  const cmp = getGivenName(a.name).localeCompare(getGivenName(b.name), 'vi', { sensitivity: 'base' });
  return cmp !== 0 ? cmp : (a.name || '').localeCompare(b.name || '', 'vi');
};

// Helper: Kiểm tra tháng đã chốt lương chưa
const isMonthLocked = (date: Date, lockedMonths: string[]): boolean => {
  return lockedMonths.includes(format(date, 'MM-yyyy'));
};

const LOCKED_MONTH_MSG = '🔒 THÁNG ĐÃ CHỐT LƯƠNG!\n\nKhông thể thực hiện thao tác này vì tháng đã được chốt.\nVui lòng liên hệ Admin để hoàn chốt lương trước khi sửa đổi.';

/**
 * CSDL nhận lệnh xoá nhưng không xoá dòng nào — RLS chặn im lặng (không báo lỗi,
 * chỉ trả về 0 dòng). Phải báo ra màn hình: nếu im luôn thì nút "Cập nhật thay đổi"
 * ở Nhập Thưởng Hàng Loạt sẽ xoá hụt lô cũ rồi chèn lô mới ⇒ thưởng NHÂN ĐÔI, lương sai.
 */
const BONUS_DELETE_BLOCKED_MSG = '⚠️ KHÔNG XOÁ ĐƯỢC THƯỞNG/PHẠT.\n\nCơ sở dữ liệu từ chối quyền xoá (RLS).\nCần chạy file fix_bonuses_write_policies.sql trên Supabase → SQL Editor, rồi thử lại.';


/** Dòng attendance_logs → AttendanceLog. Bản rút gọn (chỉ id/user_id/type/timestamp)
 *  để vị trí/IP trống — chỉ dùng đếm trễ, mở xem tháng đó sẽ tải lại bản đầy đủ. */
const mapLogRow = (l: any): AttendanceLog => ({
  id: l.id,
  userId: l.user_id,
  type: l.type,
  timestamp: new Date(l.timestamp),
  location: { lat: l.location_lat, lng: l.location_lng },
  ip: l.ip,
  isValidLocation: l.is_valid_location,
  note: l.note
});

/**
 * Bộ lọc đơn thuộc một tháng theo NGÀY ÁP DỤNG, không theo ngày tạo: đơn nghỉ tạo
 * từ tháng trước, đơn khai tăng ca gửi sang tháng sau vẫn phải thuộc tháng này.
 *   OT / LATE / SWAP: cột date. LEAVE: khoảng start_date–end_date giao tháng.
 *   ADVANCE / PROFILE: không có ngày áp dụng → theo created_at.
 * Cột date có dòng lưu dạng giờ UTC (lệch về ngày hôm trước) nên nới mỗi đầu 1
 * ngày. Lấy thừa không sao: các màn hình tự lọc theo ngày, ghép theo id.
 */
const monthRequestFilter = (month: Date): string => {
  const start = startOfMonth(month);
  const end = endOfMonth(month);
  const wideStart = format(subDays(start, 1), 'yyyy-MM-dd');
  const wideEnd = format(addDays(end, 1), 'yyyy-MM-dd');
  return `and(date.gte.${wideStart},date.lte.${wideEnd}),` +
    `and(type.eq.LEAVE,start_date.lte.${wideEnd},end_date.gte.${wideStart}),` +
    `and(created_at.gte.${start.toISOString()},created_at.lte.${end.toISOString()})`;
};

const App: React.FC = () => {
  // Authentication State
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [showResetPassword, setShowResetPassword] = useState(false);
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [resetConfirmPassword, setResetConfirmPassword] = useState('');
  const [resetError, setResetError] = useState('');
  const [resetSuccess, setResetSuccess] = useState(false);

  // Main Data State
  const [logs, setLogs] = useState<AttendanceLog[]>([]);
  const [otRequests, setOtRequests] = useState<OTRequest[]>([]);
  const [lateRequests, setLateRequests] = useState<LateRequest[]>([]);
  const [advanceRequests, setAdvanceRequests] = useState<SalaryAdvanceRequest[]>(MOCK_ADVANCES);
  const [leaveRequests, setLeaveRequests] = useState<LeaveRequest[]>([]);
  const [requestLoadError, setRequestLoadError] = useState('');
  const [swapRequests, setSwapRequests] = useState<SwapRequest[]>([]); // Đơn đổi ngày nghỉ tuần
  const [profileRequests, setProfileRequests] = useState<ProfileChangeRequest[]>([]); // Đơn đổi thông tin cá nhân
  const [overrides, setOverrides] = useState<OverrideLog[]>([]); // New State
  const [holidays, setHolidays] = useState<Holiday[]>(MOCK_HOLIDAYS); // New State
  const [salaryChanges, setSalaryChanges] = useState<SalaryChange[]>([]); // New State: Salary History
  const [lockedMonths, setLockedMonths] = useState<string[]>([]); // New State: Locked Payroll Months
  const [weekendSchedule, setWeekendSchedule] = useState<WeekendSchedule>(EMPTY_WEEKEND_SCHEDULE); // Lịch nhóm làm CN (settings.weekend_schedule)
  const [swapInitialRestDate, setSwapInitialRestDate] = useState<string | null>(null); // Thứ 7 điền sẵn khi mở form từ banner nhắc nhóm

  // Employees "Database" - Initialize with Mock Data
  const [employees, setEmployees] = useState<UserProfile[]>(MOCK_EMPLOYEES);

  const [bonuses, setBonuses] = useState<BonusFine[]>(MOCK_BONUSES);

  // Location/Device State
  const [currentLocation, setCurrentLocation] = useState<Coordinates | null>(null);
  const [currentIp, setCurrentIp] = useState<string>('Detecting...');
  const [distance, setDistance] = useState<number | null>(null);
  const [loadingLocation, setLoadingLocation] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Admin mở trên máy tính (≥ 1024px) thì vào thẳng Tổng quan; điện thoại giữ Chấm công
  useEffect(() => {
    if (currentUser?.role === 'Admin' && window.innerWidth >= 1024) {
      setActiveTab(prev => (prev === 'today' ? 'overview' : prev));
    }
  }, [currentUser?.id, currentUser?.role]);

  // Admin / Manual Mode State
  const [isAdminOpen, setIsAdminOpen] = useState(false);
  const [isManualMode, setIsManualMode] = useState(false);
  const [manualCoords, setManualCoords] = useState<Coordinates | null>(null);
  const [manualIp, setManualIp] = useState<string>('');

  // Selected Employee for View Mode
  const [viewingEmployee, setViewingEmployee] = useState<UserProfile | null>(null);

  // UI State
  const [activeTab, setActiveTab] = useState<'today' | 'history' | 'requests' | 'hr' | 'salary' | 'calendar' | 'payroll' | 'overview'>('today');
  const [aiReport, setAiReport] = useState<string | null>(null);
  const [isGeneratingReport, setIsGeneratingReport] = useState(false);

  // Modals State
  const [isOtModalOpen, setIsOtModalOpen] = useState(false);
  const [pendingOtType, setPendingOtType] = useState<AttendanceType | null>(null);
  // Chế độ modal tăng ca. OFFICE giữ nguyên luồng cũ (chấm công trước);
  // HOME/ADMIN đi đường khai theo khung giờ, KHÔNG qua guard GPS/IP.
  const [otModalMode, setOtModalMode] = useState<OTModalMode>('OFFICE');
  const [otRequestTargetUser, setOtRequestTargetUser] = useState<UserProfile | null>(null);
  const [otDefaultDate, setOtDefaultDate] = useState<string | undefined>(undefined);

  const [isLateModalOpen, setIsLateModalOpen] = useState(false);
  const [pendingLateDate, setPendingLateDate] = useState<Date | null>(null);
  const [pendingLateMinutes, setPendingLateMinutes] = useState<number>(0);

  const [isGeneralBonusModalOpen, setIsGeneralBonusModalOpen] = useState(false);
  const [isLeaveModalOpen, setIsLeaveModalOpen] = useState(false);
  const [isSwapModalOpen, setIsSwapModalOpen] = useState(false); // Đổi ngày nghỉ tuần
  const [isProfileOpen, setIsProfileOpen] = useState(false); // Màn thông tin cá nhân (bấm avatar ở header)
  const [isAdvanceModalOpen, setIsAdvanceModalOpen] = useState(false); // New State
  const [currentAdvanceLimit, setCurrentAdvanceLimit] = useState(0); // Store limit when opening prompt

  // Salary Month Selection State
  const [currentSalaryMonth, setCurrentSalaryMonth] = useState(new Date());
  const [requestTargetUser, setRequestTargetUser] = useState<UserProfile | null>(null); // State for Admin creating request for others
  const [leaveRequestTargetUser, setLeaveRequestTargetUser] = useState<UserProfile | null>(null); // NEW: Target for Leave Requests
  const [swapRequestTargetUser, setSwapRequestTargetUser] = useState<UserProfile | null>(null); // Admin tạo hộ đơn đổi ngày nghỉ

  // Failure Modal State
  const [isFailureModalOpen, setIsFailureModalOpen] = useState(false);
  const [failureReasons, setFailureReasons] = useState<string[]>([]);
  const [isSuccessModalOpen, setIsSuccessModalOpen] = useState(false); // Success Modal State
  const [isProcessingAttendance, setIsProcessingAttendance] = useState(false); // Double-tap prevention
  const [successMsg, setSuccessMsg] = useState(""); // Success Msg State
  const [isSalaryConfirmModalOpen, setIsSalaryConfirmModalOpen] = useState(false); // Salary Confirm Modal State

  // Other Existing Functions...



  // History Month Selection State
  const [viewingMonth, setViewingMonth] = useState(new Date());

  // Config State (Loaded from DB)
  const [companyConfig, setCompanyConfig] = useState(COMPANY_SETTINGS);

  const containerRef = useRef<HTMLDivElement>(null);

  // --- Logic ---

  // Supabase Auth Listener
  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      fetchProfile(session);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') {
        setShowResetPassword(true);
        setAuthLoading(false);
        return;
      }
      fetchProfile(session);
    });

    return () => subscription.unsubscribe();
  }, []);

  const fetchProfile = async (session: any) => {
    if (!session?.user) {
      setCurrentUser(null);
      setAuthLoading(false);
      return;
    }

    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', session.user.id)
        .single();

      if (data) {
        // Map ĐỦ trường (kể cả dateOfBirth, employeeCode, phone). Trước đây thiếu
        // dateOfBirth nên màn Lương của chính mình không có thưởng sinh nhật và
        // popup sinh nhật của chính mình không bao giờ hiện.
        setCurrentUser(mapFullProfileRow(data, {
          email: session.user.email,
          avatarUrl: session.user.user_metadata?.avatar_url
        }));
      } else {
        // Fallback if profile not found (sign up trigger lag?)
        setCurrentUser(null);
      }
    } catch (error) {
      console.error('Error fetching profile:', error);
    } finally {
      setAuthLoading(false);
    }
  };


  // Fetch Data from Supabase
  useEffect(() => {
    if (currentUser) {
      fetchAllData();
    }
  }, [currentUser?.id]); // Only refetch if ID changes (login), not on every user update to avoid loops

  /**
   * Nạp lại hồ sơ ĐẦY ĐỦ của chính mình. Dòng của mình luôn đọc được kể cả sau
   * khi siết RLS trên profiles.
   *
   * Thay cho effect cũ merge từ mảng `employees` bằng spread: với nhân viên
   * thường, mảng đó là danh bạ RÚT GỌN không có lương, spread lên currentUser
   * sẽ ghi đè undefined lên baseSalary → màn Lương của chính họ hiện 0đ.
   */
  const refreshCurrentUser = async (uid: string) => {
    const { data } = await supabase.from('profiles').select('*').eq('id', uid).single();
    if (data) {
      setCurrentUser(prev => prev ? mapFullProfileRow(data, { email: prev.email, avatarUrl: prev.avatar }) : prev);
    }
  };

  // === Nhân viên đã sắp xếp theo bảng chữ cái (tên gọi, chuẩn VN) ===
  const sortedEmployees = useMemo(() => [...employees].sort(compareByGivenName), [employees]);

  // === Nhân viên hiển thị (ẩn NV nghỉ việc đã hết tháng) ===
  const visibleEmployees = useMemo(() => sortedEmployees.filter(emp => !isResignedAndHidden(emp)), [sortedEmployees]);

  // === NV có thể chuyển đổi trong cửa sổ chi tiết (khớp tab "Danh sách nhân viên") ===
  const switchableEmployees = useMemo(
    () => sortedEmployees.filter(isWorkingEmployee),
    [sortedEmployees]
  );

  // === PERFORMANCE: Memoized filters for current user ===
  const myLogs = useMemo(() => logs.filter(l => l.userId === currentUser?.id), [logs, currentUser?.id]);
  const myOtRequests = useMemo(() => otRequests.filter(r => r.userId === currentUser?.id), [otRequests, currentUser?.id]);
  const myLateRequests = useMemo(() => lateRequests.filter(r => r.userId === currentUser?.id), [lateRequests, currentUser?.id]);
  const myLeaveRequests = useMemo(() => leaveRequests.filter(r => r.userId === currentUser?.id), [leaveRequests, currentUser?.id]);
  const mySwapRequests = useMemo(() => swapRequests.filter(r => r.userId === currentUser?.id), [swapRequests, currentUser?.id]);
  const myProfileRequests = useMemo(() => profileRequests.filter(r => r.userId === currentUser?.id), [profileRequests, currentUser?.id]);
  const myAdvanceRequests = useMemo(() => advanceRequests.filter(r => r.userId === currentUser?.id), [advanceRequests, currentUser?.id]);
  const myOverrides = useMemo(() => overrides.filter(o => o.userId === currentUser?.id), [overrides, currentUser?.id]);
  const myBonuses = useMemo(() => bonuses.filter(b => b.userId === currentUser?.id), [bonuses, currentUser?.id]);

  // Calculate Salary for Advance Limit Check
  const advanceTargetSalaryReport = useMemo(() => {
    if (!isAdvanceModalOpen) return null;

    const target = requestTargetUser || currentUser;
    if (!target) return null;

    // Filter Data for Target
    const targetLogs = logs.filter(l => l.userId === target.id);
    const targetOt = otRequests.filter(r => r.userId === target.id);
    const targetLate = lateRequests.filter(r => r.userId === target.id);
    const targetAdvances = advanceRequests.filter(r => r.userId === target.id); // Filter globally
    const targetBonuses = bonuses.filter(b => b.userId === target.id);
    const targetOverrides = overrides.filter(o => o.userId === target.id);

    // Calculate for CURRENT REAL MONTH (Always advance for current period)
    const now = new Date();

    return calculateMonthlySalary(
      now,
      targetLogs,
      targetOt,
      targetLate,
      targetAdvances,
      targetBonuses,
      target,
      targetOverrides,
      holidays,
      salaryChanges,
      leaveRequests.filter(r => r.userId === target.id),
      swapRequests.filter(r => r.userId === target.id)
    );

  }, [
    isAdvanceModalOpen,
    requestTargetUser,
    currentUser,
    logs,
    otRequests,
    lateRequests,
    advanceRequests,
    bonuses,
    overrides,
    holidays,
    salaryChanges,
    leaveRequests,
    swapRequests
  ]);


  // === PERFORMANCE: tải theo tháng ===
  // Mở app chỉ tải THÁNG HIỆN TẠI. Xem tháng nào thì tải tháng đó (fetchMonthData).
  // Dùng ref thay vì state: fetchMonthData được gọi từ useEffect của nhiều màn
  // hình, đọc state qua closure cũ sẽ tải trùng hoặc bỏ sót. Ref luôn là giá trị mới nhất.
  const loadedMonthsRef = useRef<Set<string>>(new Set());          // đã tải ĐỦ
  const loadingMonthsRef = useRef<Map<string, Promise<void>>>(new Map());
  const lateLoadedMonthsRef = useRef<Set<string>>(new Set());      // đã tải bản rút gọn cho cảnh báo trễ
  // Mỗi lần fetchAllData làm mới toàn bộ thì tăng thế hệ: lần tải tháng nào bắt
  // đầu từ thế hệ cũ sẽ bị bỏ, tránh ghép dữ liệu cũ vào rồi đánh dấu "đã tải".
  const dataGenRef = useRef(0);
  const refreshPromiseRef = useRef<Promise<void> | null>(null);

  const fetchAllData = (): Promise<void> => {
    dataGenRef.current++;
    const gen = dataGenRef.current;
    loadedMonthsRef.current = new Set();
    loadingMonthsRef.current = new Map();
    lateLoadedMonthsRef.current = new Set();
    const p = fetchAllDataInner().finally(() => {
      if (dataGenRef.current === gen) {
        loadedMonthsRef.current.add(format(new Date(), 'yyyy-MM'));
        refreshPromiseRef.current = null;
      }
    });
    refreshPromiseRef.current = p;
    return p;
  };

  const fetchAllDataInner = async () => {
    setLoadingLocation(true);

    // Chỉ tải từ NGÀY 1 tháng hiện tại. Tháng cũ tải khi mở xem (fetchMonthData).
    const cutoffDate = startOfMonth(new Date());
    const cutoffISO = cutoffDate.toISOString();
    const cutoffDateStr = format(cutoffDate, 'yyyy-MM-dd');

    try {
      // 1. Fetch Employees — Admin lấy hồ sơ đầy đủ; nhân viên thường chỉ lấy
      // DANH BẠ (view employee_directory: tên/ảnh/chức vụ/sinh nhật, KHÔNG có
      // lương). RLS chặn ở DB, đây chỉ là đường đọc hợp lệ. View chưa tồn tại
      // (chưa chạy restrict_profile_salary_access.sql) thì lùi về profiles để
      // bản deploy này chạy được trên CẢ HAI trạng thái DB — nhờ đó hoàn tác
      // SQL không cần hoàn tác code và ngược lại.
      const isAdminUser = currentUser?.role === 'Admin';
      let empData: any[] = [];
      if (isAdminUser) {
        const { data } = await supabase.from('profiles').select('*');
        empData = data || [];
        setEmployees(empData.map((e: any) => mapFullProfileRow(e)));
      } else {
        const { data, error } = await supabase.from('employee_directory').select('*');
        if (error || !data) {
          console.warn('[DIRECTORY] Chưa có employee_directory, dùng profiles:', error?.message);
          const fb = await supabase.from('profiles').select('*');
          empData = fb.data || [];
          setEmployees(empData.map((e: any) => mapFullProfileRow(e)));
        } else {
          empData = data;
          setEmployees(empData.map(mapDirectoryRow));
        }
      }

      // 2. Fetch Logs (Unlimited - Recursive Pagination)
      let allFetchedLogs: any[] = [];
      let page = 0;
      const pageSize = 1000;
      let hasMore = true;

      while (hasMore) {
        const { data: chunk, error: chunkError } = await supabase
          .from('attendance_logs')
          .select('*')
          .gte('timestamp', cutoffISO)
          .order('timestamp', { ascending: false })
          .range(page * pageSize, (page + 1) * pageSize - 1);

        if (chunkError) {
          console.error("Error fetching logs page:", page, chunkError);
          break;
        }

        if (chunk && chunk.length > 0) {
          allFetchedLogs = [...allFetchedLogs, ...chunk];
          // If we got less than requested, it's the last page
          if (chunk.length < pageSize) hasMore = false;
          else page++;
        } else {
          hasMore = false;
        }
      }

      console.log(`FETCH COMPLETE: Retrieved ${allFetchedLogs.length} logs in ${page + 1} pages.`);

      setLogs(allFetchedLogs.map(mapLogRow));

      // 3. Fetch Salary Changes (History)
      const { data: salaryData } = await supabase.from('salary_changes').select('*');
      if (salaryData) {
        setSalaryChanges(salaryData.map(mapSalaryChangeRow));
      }

      // 8. Fetch Locked Months
      const { data: periodData, error: periodError } = await supabase.from('payroll_periods').select('month');
      if (periodError) console.error("Error fetching periods:", periodError);
      if (periodData) {
        setLockedMonths(periodData.map((p: any) => format(new Date(p.month), 'MM-yyyy')));
      }

      // Nạp cả đơn chờ duyệt ngoài cửa sổ lịch sử, có phân trang.
      // Cộng thêm đơn có NGÀY ÁP DỤNG trong tháng này nhưng tạo từ tháng trước
      // (vd đơn khai tăng ca gửi trước cho ngày 01).
      const reqData = await Promise.all([
        fetchRecentAndPendingRequests(supabase, cutoffISO),
        fetchAllRows(() => supabase.from('requests').select('*').or(monthRequestFilter(cutoffDate)))
      ]).then(([recent, byDate]) => {
        const seen = new Set(recent.map((r: any) => r.id));
        return [...recent, ...byDate.filter((r: any) => !seen.has(r.id))];
      }).catch((error: any) => {
        setRequestLoadError(`Không tải được danh sách đơn. Vui lòng tải lại. Chi tiết: ${error.message}`);
        throw error;
      });
      setRequestLoadError('');
      if (reqData) {
        // Filter into specific categories
        const ots = reqData.filter((r: any) => r.type === 'OT').map((r: any) => ({
          ...mapBaseRequest(r, empData),
          id: r.id,
          date: parseRequestDate(r.date),
          shift: r.shift,
          reason: r.reason,
          status: r.status,
          otStart: r.ot_start || null,
          otEnd: r.ot_end || null,
          otLocation: r.ot_location || 'OFFICE',
          rejectionReason: r.rejection_reason || null
        }));
        setOtRequests(ots);

        const lates = reqData.filter((r: any) => r.type === 'LATE').map((r: any) => {
          // Handle timezone: Parse the date and extract local date components
          const dateStr = r.date;
          let parsedDate: Date;

          if (dateStr.length === 10) {
            // Pure date string like '2026-01-22' - parse as local midnight
            parsedDate = new Date(dateStr + 'T00:00:00');
          } else {
            // ISO UTC string like '2026-01-21T17:00:00.000Z'
            // Convert to local Date, then extract local date components
            const utcDate = new Date(dateStr);
            parsedDate = new Date(utcDate.getFullYear(), utcDate.getMonth(), utcDate.getDate());
          }

          return {
            ...mapBaseRequest(r, empData),
            id: r.id,
            date: parsedDate,
            reason: r.reason,
            status: r.status,
            minutesLate: r.minutes_late,
            rejectionReason: r.rejection_reason || null
          };
        });
        setLateRequests(lates);

        const mapLeave = (r: any): LeaveRequest => mapLeaveRow(r, empData);

        const leaves = reqData.filter((r: any) => r.type === 'LEAVE').map(mapLeave);

        // Quỹ phép được tính lại từ đơn đã duyệt của CẢ NĂM, nhưng truy vấn ở trên chỉ
        // lấy 3 tháng gần nhất → phải nạp thêm đơn nghỉ từ đầu năm, nếu không phép
        // đã dùng đầu năm sẽ biến mất và số phép còn lại bị thổi phồng.
        const yearStartISO = new Date(new Date().getFullYear(), 0, 1).toISOString();
        const { data: yearLeaveData } = await supabase
          .from('requests')
          .select('*')
          .eq('type', 'LEAVE')
          .gte('end_date', yearStartISO);

        const seenLeaveIds = new Set(leaves.map((l: LeaveRequest) => l.id));
        const extraLeaves = (yearLeaveData || [])
          .filter((r: any) => !seenLeaveIds.has(r.id))
          .map(mapLeave);

        setLeaveRequests([...leaves, ...extraLeaves]);

        // Đơn đổi ngày nghỉ: nạp thêm cả năm theo cột date (Thứ 7 nghỉ bù) vì
        // (1) predicate đếm ngày phép cần thấy đơn cũ, (2) đơn tạo sớm cho tuần
        // sắp tới có created_at cũ hơn cửa sổ 3 tháng vẫn phải có mặt.
        const mapSwap = (r: any): SwapRequest => mapSwapRow(r, empData);
        const swaps = reqData.filter((r: any) => r.type === 'SWAP').map(mapSwap);
        const yearStartDateStr = format(new Date(new Date().getFullYear(), 0, 1), 'yyyy-MM-dd');
        const { data: yearSwapData } = await supabase
          .from('requests')
          .select('*')
          .eq('type', 'SWAP')
          .gte('date', yearStartDateStr);
        const seenSwapIds = new Set(swaps.map((s: SwapRequest) => s.id));
        const extraSwaps = (yearSwapData || [])
          .filter((r: any) => !seenSwapIds.has(String(r.id)))
          .map(mapSwap);
        setSwapRequests([...swaps, ...extraSwaps]);

        // Đơn đổi thông tin cá nhân — 3 tháng gần nhất là đủ (chỉ để duyệt và xem lịch sử)
        setProfileRequests(reqData.filter((r: any) => r.type === 'PROFILE').map((r: any) => mapProfileRow(r, empData)));

        const advances = reqData.filter((r: any) => r.type === 'ADVANCE').map((r: any) => ({
          ...mapBaseRequest(r, empData),
          id: r.id,
          date: new Date(r.created_at),
          amount: r.amount,
          reason: r.reason,
          status: r.status,
          rejectionReason: r.rejection_reason || null
        }));
        setAdvanceRequests(advances);
      }

      // 4. Fetch Holidays
      const { data: holData } = await supabase.from('holidays').select('*');
      if (holData) {
        setHolidays(holData.map((h: any) => ({
          id: h.id,
          date: new Date(h.date),
          name: h.name,
          duration: h.duration // Map duration
        })));
      }

      // 5. Fetch Bonuses (only recent)
      const { data: bonusData } = await supabase.from('bonuses').select('*').gte('date', cutoffDateStr);
      if (bonusData) {
        setBonuses(bonusData.map((b: any) => ({
          id: b.id,
          userId: b.user_id,
          date: new Date(b.date),
          amount: b.amount,
          type: b.type,
          reason: b.reason,
          createdAt: b.created_at ? new Date(b.created_at) : undefined
        })));
      }

      // 6. Fetch Overrides (only recent)
      const { data: overrideData } = await supabase.from('attendance_overrides').select('*').gte('date', cutoffDateStr);
      if (overrideData) {
        setOverrides(overrideData.map((o: any) => ({
          id: o.id,
          userId: o.user_id,
          date: new Date(o.date),
          in1: o.in1,
          out1: o.out1,
          in2: o.in2,
          out2: o.out2,
          workDays: o.work_days,
          note: o.note
        })));
      }

      // 7. Fetch Settings (GPS/IP)
      const { data: settingsData } = await supabase.from('settings').select('*');
      if (settingsData && settingsData.length > 0) {
        const newConfig = { ...COMPANY_SETTINGS };

        const locSetting = settingsData.find(s => s.key === 'company_location');
        if (locSetting && locSetting.value) {
          newConfig.location = {
            latitude: locSetting.value.lat,
            longitude: locSetting.value.lng
          };
          newConfig.allowedRadiusMeters = locSetting.value.radius || 100;
        }

        const ipSetting = settingsData.find(s => s.key === 'wifi_ip');
        if (ipSetting && ipSetting.value) {
          newConfig.allowedIpPrefix = ipSetting.value;
        }

        setCompanyConfig(newConfig);

        // Lịch nhóm làm CN — chưa có key thì lịch trống, tính năng im lặng
        const schedSetting = settingsData.find(s => s.key === WEEKEND_SCHEDULE_KEY);
        setWeekendSchedule(parseWeekendSchedule(schedSetting?.value));
      }

      // 8. Nạp lại hồ sơ đầy đủ của chính mình — KHÔNG lấy từ mảng employees
      if (currentUser?.id) await refreshCurrentUser(currentUser.id);

    } catch (error) {
      console.error("Error fetching data:", error);
    } finally {
      setLoadingLocation(false);
    }
  };

  // === LAZY-LOAD: xem tháng nào tải tháng đó ===
  // withLateHistory: bảng lương / báo cáo trễ cần đếm trễ của 5 tháng TRƯỚC để
  // cảnh báo "trễ 3/6 tháng liên tiếp". Các tháng đó chỉ tải bản RÚT GỌN (4 cột:
  // id, nhân viên, loại chấm, giờ — đủ để tính trễ y hệt bản đầy đủ) thay vì cả dòng.
  const fetchMonthData = async (month: Date, opts?: { withLateHistory?: boolean }): Promise<void> => {
    // Đang làm mới toàn bộ thì chờ xong rồi mới tải, kẻo bị ghi đè
    if (refreshPromiseRef.current) await refreshPromiseRef.current.catch(() => {});
    const tasks: Promise<void>[] = [ensureMonthLoaded(month, 'full')];
    if (opts?.withLateHistory) {
      for (let i = 1; i <= 5; i++) tasks.push(ensureMonthLoaded(subMonths(month, i), 'late'));
    }
    await Promise.all(tasks);
  };

  const ensureMonthLoaded = (month: Date, mode: 'full' | 'late'): Promise<void> => {
    const monthKey = format(month, 'yyyy-MM');
    if (loadedMonthsRef.current.has(monthKey)) return Promise.resolve();
    if (mode === 'late' && lateLoadedMonthsRef.current.has(monthKey)) return Promise.resolve();
    // Nhiều màn hình cùng gọi một tháng → dùng chung một lần tải. Đang tải đủ thì
    // bản rút gọn cũng chờ luôn lần đó.
    const inFlight = loadingMonthsRef.current.get(`full:${monthKey}`)
      || (mode === 'late' ? loadingMonthsRef.current.get(`late:${monthKey}`) : undefined);
    if (inFlight) return inFlight;
    const key = `${mode}:${monthKey}`;
    const p = loadMonthData(month, monthKey, mode).finally(() => {
      loadingMonthsRef.current.delete(key);
    });
    loadingMonthsRef.current.set(key, p);
    return p;
  };

  /**
   * Tải đủ mọi dòng của một truy vấn. Supabase trả tối đa 1.000 dòng mỗi lần: cả
   * công ty một tháng có hơn 1.000 lần chấm công, trước đây không phân trang nên
   * tháng cũ bị cụt ngẫu nhiên → bảng công thiếu ngày đi làm, bảng lương sai.
   */
  const fetchAllRows = async (build: () => any): Promise<any[]> => {
    const rows: any[] = [];
    const pageSize = 1000;
    for (let from = 0; ; from += pageSize) {
      const { data, error } = await build().order('id', { ascending: true }).range(from, from + pageSize - 1);
      if (error) throw error;
      rows.push(...(data || []));
      if (!data || data.length < pageSize) return rows;
    }
  };

  const loadMonthData = async (month: Date, monthKey: string, mode: 'full' | 'late') => {
    const gen = dataGenRef.current;
    const start = startOfMonth(month);
    const end = endOfMonth(month);
    const startISO = start.toISOString();
    const endISO = end.toISOString();
    const startDateStr = format(start, 'yyyy-MM-dd');
    const endDateStr = format(end, 'yyyy-MM-dd');

    let logRows: any[], reqRows: any[], bonusRows: any[], overrideRows: any[];
    try {
      [logRows, reqRows, bonusRows, overrideRows] = await Promise.all([
        fetchAllRows(() => supabase.from('attendance_logs')
          .select(mode === 'full' ? '*' : 'id,user_id,type,timestamp')
          .gte('timestamp', startISO).lte('timestamp', endISO)),
        fetchAllRows(() => supabase.from('requests').select('*').or(monthRequestFilter(month))),
        mode === 'full'
          ? fetchAllRows(() => supabase.from('bonuses').select('*').gte('date', startDateStr).lte('date', endDateStr))
          : Promise.resolve([]),
        fetchAllRows(() => supabase.from('attendance_overrides').select('*')
          .gte('date', startDateStr).lte('date', endDateStr)),
      ]);
    } catch (error: any) {
      // KHÔNG đánh dấu đã tải → lần sau mở lại tháng này sẽ thử tải lại
      console.error(`[MONTH ${monthKey}] Lỗi tải dữ liệu tháng:`, error);
      return;
    }
    // Trong lúc tải đã có một lần làm mới toàn bộ → bỏ kết quả này
    if (dataGenRef.current !== gen) return;

    if (logRows.length > 0) {
      const newLogs: AttendanceLog[] = logRows.map(mapLogRow);
      setLogs(prev => {
        if (mode === 'full') {
          // Bản đầy đủ THAY bản rút gọn cùng id (để có vị trí, IP, ghi chú)
          const newIds = new Set(newLogs.map(l => l.id));
          return [...prev.filter(l => !newIds.has(l.id)), ...newLogs];
        }
        const existingIds = new Set(prev.map(l => l.id));
        return [...prev, ...newLogs.filter(l => !existingIds.has(l.id))];
      });
    }

    const reqsData = reqRows.filter((r: any) => r.type !== 'SWAP');
    const swapData = reqRows.filter((r: any) => r.type === 'SWAP');

    if (reqsData.length > 0) {
      const empData = employees;
      const mapReq = (r: any) => {
        const user = empData.find(p => p.id === r.user_id);
        return { userId: r.user_id, userName: user?.name || 'Unknown', userAvatar: user?.avatar || '', userRole: user?.role || 'Employee', createdAt: r.created_at ? new Date(r.created_at) : undefined, processedAt: r.processed_at ? new Date(r.processed_at) : undefined };
      };
      const newOts = reqsData.filter((r: any) => r.type === 'OT').map((r: any) => ({ ...mapReq(r), id: r.id, date: parseRequestDate(r.date), shift: r.shift, reason: r.reason, status: r.status, otStart: r.ot_start || null, otEnd: r.ot_end || null, otLocation: r.ot_location || 'OFFICE', rejectionReason: r.rejection_reason || null }));
      const newLates = reqsData.filter((r: any) => r.type === 'LATE').map((r: any) => {
        const dateStr = r.date;
        let parsedDate = dateStr.length === 10 ? new Date(dateStr + 'T00:00:00') : (() => { const d = new Date(dateStr); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); })();
        return { ...mapReq(r), id: r.id, date: parsedDate, reason: r.reason, status: r.status, minutesLate: r.minutes_late, rejectionReason: r.rejection_reason || null };
      });
      const newLeaves = reqsData.filter((r: any) => r.type === 'LEAVE').map((r: any) => mapLeaveRow(r, empData));
      const newAdvances = reqsData.filter((r: any) => r.type === 'ADVANCE').map((r: any) => ({ ...mapReq(r), id: r.id, date: new Date(r.created_at), amount: r.amount, reason: r.reason, status: r.status, rejectionReason: r.rejection_reason || null }));
      const newProfiles = reqsData.filter((r: any) => r.type === 'PROFILE').map((r: any) => mapProfileRow(r, empData));

      if (newOts.length) setOtRequests(prev => { const ids = new Set(prev.map(r => r.id)); return [...prev, ...newOts.filter(r => !ids.has(r.id))]; });
      if (newLates.length) setLateRequests(prev => { const ids = new Set(prev.map(r => r.id)); return [...prev, ...newLates.filter(r => !ids.has(r.id))]; });
      if (newLeaves.length) setLeaveRequests(prev => { const ids = new Set(prev.map(r => r.id)); return [...prev, ...newLeaves.filter(r => !ids.has(r.id))]; });
      if (newAdvances.length) setAdvanceRequests(prev => { const ids = new Set(prev.map(r => r.id)); return [...prev, ...newAdvances.filter(r => !ids.has(r.id))]; });
      if (newProfiles.length) setProfileRequests(prev => { const ids = new Set(prev.map(r => r.id)); return [...prev, ...newProfiles.filter(r => !ids.has(r.id))]; });
    }

    if (swapData.length > 0) {
      const newSwaps = swapData.map((r: any) => mapSwapRow(r, employees));
      setSwapRequests(prev => { const ids = new Set(prev.map(r => r.id)); return [...prev, ...newSwaps.filter(r => !ids.has(r.id))]; });
    }

    if (bonusRows.length > 0) {
      const newBonuses = bonusRows.map((b: any) => ({ id: b.id, userId: b.user_id, date: new Date(b.date), amount: b.amount, type: b.type, reason: b.reason, createdAt: b.created_at ? new Date(b.created_at) : undefined }));
      setBonuses(prev => { const ids = new Set(prev.map(b => b.id)); return [...prev, ...newBonuses.filter(b => !ids.has(b.id))]; });
    }

    if (overrideRows.length > 0) {
      const newOverrides = overrideRows.map((o: any) => ({ id: o.id, userId: o.user_id, date: new Date(o.date), in1: o.in1, out1: o.out1, in2: o.in2, out2: o.out2, workDays: o.work_days, note: o.note }));
      setOverrides(prev => { const ids = new Set(prev.map(o => o.id)); return [...prev, ...newOverrides.filter(o => !ids.has(o.id))]; });
    }

    if (mode === 'full') loadedMonthsRef.current.add(monthKey);
    else lateLoadedMonthsRef.current.add(monthKey);
  };

  // Màn Lương của chính mình: chỉ tải khi đang mở màn đó (không tải lúc mở app),
  // gồm tháng đang xem + bản rút gọn 5 tháng trước (cảnh báo trễ liên tiếp)
  useEffect(() => {
    if (currentUser && activeTab === 'salary') fetchMonthData(currentSalaryMonth, { withLateHistory: true });
  }, [currentSalaryMonth, currentUser?.id, activeTab]);

  const mapBaseRequest = (req: any, allProfiles: any[]) => {
    const user = allProfiles?.find((p: any) => p.id === req.user_id);
    return {
      userId: req.user_id,
      userName: user?.name || 'Unknown',
      userAvatar: user?.avatar || '',
      userRole: user?.role || 'Employee',
      createdAt: req.created_at ? new Date(req.created_at) : undefined,
      processedAt: req.processed_at ? new Date(req.processed_at) : undefined
    };
  };

  const fetchRealLocationData = async () => {
    if (isManualMode) return; // Don't fetch if in manual mode

    setLoadingLocation(true);
    setErrorMsg(null);
    try {
      // Get IP
      const ip = await getPublicIP();
      setCurrentIp(ip);

      // Get GPS
      const pos = await getCurrentPosition();
      const userCoords = {
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude
      };
      setCurrentLocation(userCoords);

      const dist = calculateDistance(userCoords, companyConfig.location);
      setDistance(dist);
    } catch (err: any) {
      console.warn("Location/IP Fetch Error:", err?.message || err);
      setErrorMsg("Không thể lấy vị trí. Vui lòng bật GPS.");
      setDistance(null);
      setCurrentLocation(null);
    } finally {
      setLoadingLocation(false);
    }
  };

  useEffect(() => {
    if (currentUser) {
      fetchRealLocationData();
      const interval = setInterval(() => {
        if (!isManualMode) fetchRealLocationData();
      }, 60000);
      return () => clearInterval(interval);
    }
  }, [isManualMode, currentUser]);


  // Auth Handlers
  const handleLogin = (user: UserProfile) => {
    setCurrentUser(user);
  };

  const handleRegister = (newUser: UserProfile) => {
    // Only add to database, do NOT auto login
    setEmployees(prev => [...prev, newUser]);
  };

  const handleLogout = async () => {
    // Remove confirmation to prevent sandbox issues
    await supabase.auth.signOut();
    setCurrentUser(null);
    setActiveTab('today');
    setLogs([]);
    setIsManualMode(false); // Reset manual mode to re-enable strict location checks
  };

  // Notification State
  const [notification, setNotification] = useState<{ title: string; body: string } | null>(null);

  // --- REALTIME & NOTIFICATIONS ---
  const triggerNotification = (title: string, body: string) => {
    // 1. Browser Notification
    if ('Notification' in window && Notification.permission === 'granted') {
      try {
        new Notification(title, { body, icon: '/vite.svg' });
      } catch (e) {
        console.warn("Native notification failed (likely mobile restriction):", e);
      }
    }

    // 2. Audio Alert
    try {
      const audio = new Audio('/notification.mp3'); // Try to play if exists, silent fail if not
      audio.play().catch(() => { });
    } catch (e) { }

    // 3. In-App Toast
    setNotification({ title, body });
    setTimeout(() => setNotification(null), 5000);
  };

  useEffect(() => {
    if (!currentUser) return;

    // Push notification is now managed by PushNotificationToggle component

    const channel = supabase.channel('realtime_updates')
      // 1. Logs
      .on('postgres_changes', { event: '*', schema: 'public', table: 'attendance_logs' }, (payload) => {
        const { eventType, new: newRec, old: oldRec } = payload;

        if (eventType === 'INSERT') {
          const log: AttendanceLog = {
            id: newRec.id,
            userId: newRec.user_id,
            type: newRec.type,
            timestamp: new Date(newRec.timestamp),
            location: { lat: newRec.location_lat, lng: newRec.location_lng },
            ip: newRec.ip,
            isValidLocation: newRec.is_valid_location,
            note: newRec.note
          };
          setLogs(prev => {
            if (prev.find(l => l.id === log.id)) return prev; // Dedup
            return [...prev, log];
          });

          if (currentUser.role === 'Admin' && log.userId !== currentUser.id) {
            const user = employees.find(e => e.id === log.userId);
            triggerNotification('Chấm công mới', `${user?.name || 'Nhân viên'} vừa chấm công`);
          }
        } else if (eventType === 'DELETE') {
          setLogs(prev => prev.filter(l => l.id !== oldRec.id));
        }
      })
      // 2. Requests (OT, Late, Leave, Advance)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'requests' }, (payload) => {
        const { eventType, new: newRec, old: oldRec } = payload;

        if (eventType === 'DELETE') {
          setOtRequests(prev => prev.filter(r => r.id !== oldRec.id));
          setLateRequests(prev => prev.filter(r => r.id !== oldRec.id));
          setLeaveRequests(prev => prev.filter(r => r.id !== oldRec.id));
          setAdvanceRequests(prev => prev.filter(r => r.id !== oldRec.id));
          setSwapRequests(prev => prev.filter(r => r.id !== String(oldRec.id)));
          setProfileRequests(prev => prev.filter(r => r.id !== String(oldRec.id)));
          return;
        }

        const user = employees.find(e => e.id === newRec.user_id);
        const baseReq = {
          userId: newRec.user_id,
          userName: user?.name || 'Unknown',
          userAvatar: user?.avatar || '',
          userRole: user?.role || 'Employee',
          status: newRec.status,
          // Giữ mốc giờ và lý do khi realtime dựng lại object — thiếu thì "Tạo lúc" thành N/A và "Duyệt lúc" vừa hiện đã mất
          rejectionReason: newRec.rejection_reason ?? null,
          createdAt: newRec.created_at ? new Date(newRec.created_at) : undefined,
          processedAt: newRec.processed_at ? new Date(newRec.processed_at) : undefined
        };

        if (newRec.type === 'OT') {
          const req = { ...baseReq, id: newRec.id, date: parseRequestDate(newRec.date), shift: newRec.shift, reason: newRec.reason, otStart: newRec.ot_start || null, otEnd: newRec.ot_end || null, otLocation: newRec.ot_location || 'OFFICE' } as OTRequest;
          setOtRequests(prev => eventType === 'UPDATE' ? prev.map(r => r.id === req.id ? req : r) : [...prev, req]);
        } else if (newRec.type === 'LATE') {
          const req = { ...baseReq, id: newRec.id, date: new Date(newRec.date), minutesLate: newRec.minutes_late, reason: newRec.reason } as LateRequest;
          setLateRequests(prev => eventType === 'UPDATE' ? prev.map(r => r.id === req.id ? req : r) : [...prev, req]);
        } else if (newRec.type === 'LEAVE') {
          const req = mapLeaveRow(newRec, employees);
          setLeaveRequests(prev => [...prev.filter(r => r.id !== req.id), req]);
        } else if (newRec.type === 'ADVANCE') {
          const req = { ...baseReq, id: newRec.id, date: new Date(newRec.created_at), amount: newRec.amount, reason: newRec.reason } as SalaryAdvanceRequest;
          setAdvanceRequests(prev => eventType === 'UPDATE' ? prev.map(r => r.id === req.id ? req : r) : [...prev, req]);
        } else if (newRec.type === 'SWAP') {
          const req = mapSwapRow(newRec, employees);
          // Insert của chính mình đã được thêm qua .select() → khử trùng theo id
          setSwapRequests(prev => eventType === 'UPDATE'
            ? prev.map(r => r.id === req.id ? req : r)
            : (prev.some(r => r.id === req.id) ? prev : [...prev, req]));
        } else if (newRec.type === 'PROFILE') {
          const req = mapProfileRow(newRec, employees);
          setProfileRequests(prev => eventType === 'UPDATE'
            ? prev.map(r => r.id === req.id ? req : r)
            : (prev.some(r => r.id === req.id) ? prev : [...prev, req]));
        }

        if (eventType === 'INSERT' && currentUser.role === 'Admin' && newRec.user_id !== currentUser.id) {
          triggerNotification('Yêu cầu mới', `${baseReq.userName} vừa gửi yêu cầu ${newRec.type}`);
        } else if (eventType === 'UPDATE' && newRec.user_id === currentUser.id && newRec.status !== 'PENDING') {
          triggerNotification('Kết quả duyệt đơn', `Đơn ${newRec.type} của bạn đã được ${newRec.status === 'APPROVED' ? 'DUYỆT' : 'TỪ CHỐI'}`);
        }
      })
      // 3. Bonuses
      .on('postgres_changes', { event: '*', schema: 'public', table: 'bonuses' }, (payload) => {
        const { eventType, new: newRec, old: oldRec } = payload;
        if (eventType === 'DELETE') {
          setBonuses(prev => prev.filter(b => b.id !== oldRec.id));
          return;
        }
        const bonus = { id: newRec.id, userId: newRec.user_id, date: new Date(newRec.date), amount: newRec.amount, type: newRec.type, reason: newRec.reason } as BonusFine;
        setBonuses(prev => eventType === 'UPDATE' ? prev.map(b => b.id === bonus.id ? bonus : b) : [...prev, bonus]);

        if (eventType === 'INSERT' && newRec.user_id === currentUser.id) {
          triggerNotification('Thưởng/Phạt mới', `Bạn vừa nhận được ${newRec.type === 'BONUS' ? 'Thưởng' : 'Phạt'}: ${newRec.amount.toLocaleString()}đ`);
        }
      })
      // 4. Overrides
      .on('postgres_changes', { event: '*', schema: 'public', table: 'attendance_overrides' }, (payload) => {
        const { eventType, new: newRec, old: oldRec } = payload;
        if (eventType === 'DELETE') {
          setOverrides(prev => prev.filter(o => o.id !== oldRec.id));
          return;
        }
        const override = { id: newRec.id, userId: newRec.user_id, date: new Date(newRec.date), in1: newRec.in1, out1: newRec.out1, in2: newRec.in2, out2: newRec.out2, workDays: newRec.work_days, note: newRec.note } as OverrideLog;
        setOverrides(prev => eventType === 'UPDATE' ? prev.map(o => o.id === override.id ? override : o) : [...prev, override]);
      })
      // 5. Profiles (Realtime new employees)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, (payload) => {
        const { eventType, new: newRec, old: oldRec } = payload;

        if (eventType === 'DELETE') {
          setEmployees(prev => prev.filter(e => e.id !== oldRec.id));
          return;
        }

        // Nhân viên thường (sau khi siết RLS) chỉ nhận event dòng của chính mình.
        // Đổi tên/ảnh của người khác chỉ lan sang máy họ khi họ tải lại — chấp nhận.
        const newProfile: UserProfile = mapFullProfileRow(newRec);
        if (eventType === 'UPDATE' && currentUser.id === newProfile.id) refreshCurrentUser(newProfile.id);

        setEmployees(prev => {
          if (eventType === 'UPDATE') {
            return prev.map(e => e.id === newProfile.id ? newProfile : e);
          } else {
            // INSERT
            if (prev.find(e => e.id === newProfile.id)) return prev; // Dedup

            // Trigger notification if Admin
            if (currentUser.role === 'Admin') {
              triggerNotification('Nhân sự mới', `${newProfile.name} vừa đăng ký tài khoản`);
            }
            return [...prev, newProfile];
          }
        });
      })

      // 6. Payroll Periods (Locks)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'payroll_periods' }, (payload) => {
        const { eventType, new: newRec, old: oldRec } = payload;

        if (eventType === 'INSERT') {
          const monthStr = format(new Date(newRec.month), 'MM-yyyy');
          setLockedMonths(prev => [...prev, monthStr]);

          // Notify everyone except Admin (who likely performed the action)
          // Or just notify everyone to be safe/clear.
          if (currentUser.role !== 'Admin') {
            triggerNotification('Thông báo lương', `Bảng lương tháng ${format(new Date(newRec.month), 'MM/yyyy')} đã được Chốt.`);
          }
        } else if (eventType === 'DELETE') {
          const monthStr = format(new Date(oldRec.month), 'MM-yyyy'); // Warning: oldRec might strictly only have ID?
          // postgres_changes for DELETE usually only returns old record ID if replica identity is default.
          // However, if we can't get the date, we might just refetch or filter by ID if we stored IDs.
          // Since we store strings 'MM-yyyy', we might need to refetch to be safe, OR we rely on `fetchAllData` which is safer.
          // Let's refetch locked months to be sure.

          // Simple refresh:
          supabase.from('payroll_periods').select('month').then(({ data }) => {
            if (data) setLockedMonths(data.map((p: any) => format(new Date(p.month), 'MM-yyyy')));
          });
        }
      })
      // 7. Settings — lịch nhóm làm CN. Chỉ có sự kiện nếu bảng nằm trong
      // publication realtime (add_weekend_groups.sql BƯỚC 5); không có thì
      // lịch mới hiện khi tải lại — máy Admin đã set state ngay sau khi lưu.
      .on('postgres_changes', { event: '*', schema: 'public', table: 'settings' }, (payload) => {
        const rec: any = payload.new;
        if (rec?.key === WEEKEND_SCHEDULE_KEY) setWeekendSchedule(parseWeekendSchedule(rec.value));
      })
      .subscribe();

    return () => { supabase.removeChannel(channel); }

  }, [currentUser, employees]);

  // Handle Admin Save (Persist to DB)
  const handleAdminSave = async (coords: Coordinates, ip: string) => {
    setIsManualMode(true);
    setManualCoords(coords);
    setManualIp(ip);

    // Update Local Config
    const newConfig = {
      ...companyConfig,
      location: { latitude: coords.latitude, longitude: coords.longitude },
      allowedIpPrefix: ip
    };
    setCompanyConfig(newConfig);

    // Update main state immediately
    setCurrentLocation(coords);
    setCurrentIp(ip);
    const dist = calculateDistance(coords, newConfig.location);
    setDistance(dist);
    setErrorMsg(null); // Clear errors

    // Persist to Supabase
    try {
      // Save Location
      await supabase.from('settings').upsert({
        key: 'company_location',
        value: { lat: coords.latitude, lng: coords.longitude, radius: companyConfig.allowedRadiusMeters }
      });
      // Save IP
      await supabase.from('settings').upsert({
        key: 'wifi_ip',
        value: ip
      });

      triggerNotification('Lưu cấu hình', 'Đã lưu GPS/IP mới vào hệ thống');
    } catch (err) {
      console.error("Failed to save settings:", err);
      triggerNotification('Lỗi', 'Không thể lưu vào database');
    }
  };

  // === NHÓM LÀM CHỦ NHẬT A/B (xếp lịch, nhắc làm đơn đổi ngày nghỉ) ===

  /** Xếp / bỏ một nhân viên khỏi nhóm. Chỉ Admin; ghi thẳng cột profiles.weekend_group, không qua đơn. */
  const handleSetWeekendGroup = async (userId: string, group: WeekendGroup | null) => {
    const emp = employees.find(e => e.id === userId);
    if (!emp) return;
    const { data, error } = await supabase
      .from('profiles')
      .update({ weekend_group: group })
      .eq('id', userId)
      .select('id');
    if (error || !data || data.length === 0) {
      console.error('Error setting weekend group:', error);
      alert('⚠️ Không lưu được nhóm.\n\nNếu lỗi nhắc tới cột weekend_group thì cần chạy file add_weekend_groups.sql trên Supabase trước. Không có lỗi mà vẫn không lưu → quyền ghi bảng profiles bị chặn.');
      return;
    }
    setEmployees(prev => prev.map(e => (e.id === userId ? { ...e, weekendGroup: group } : e)));
    if (currentUser?.id === userId) setCurrentUser(prev => (prev ? { ...prev, weekendGroup: group } : prev));
    if (group) {
      sendPushToUser(userId, '👥 Nhóm làm Chủ Nhật', `Admin đã xếp bạn vào ${weekendGroupLabel(group)} làm Chủ Nhật luân phiên. Xem lịch ở tab Lịch công ty.`);
    } else if (emp.weekendGroup) {
      sendPushToUser(userId, '👥 Nhóm làm Chủ Nhật', `Admin đã bỏ bạn khỏi ${weekendGroupLabel(emp.weekendGroup)}.`);
    }
  };

  /**
   * Lưu lịch Chủ Nhật: MỘT upsert vào settings, cảnh báo đơn của người ngoài
   * nhóm mới (không xoá — đơn là chứng từ tính lương), rồi push cho người bị
   * ảnh hưởng (một push mỗi người). Trả true nếu đã lưu.
   */
  const handleSaveWeekendSchedule = async (next: WeekendSchedule): Promise<boolean> => {
    const today = new Date();
    const changes = diffSchedules(weekendSchedule, next, today, PUSH_HORIZON_WEEKS);

    const orphanLines = changes.flatMap(c => {
      const orphans = swapsOfOtherGroup(c.sunday, c.after, employees, swapRequests);
      if (orphans.length === 0) return [];
      const names = orphans.map(s => employees.find(e => e.id === s.userId)?.name || s.userName).join(', ');
      return [`• CN ${format(c.sunday, 'dd/MM')} (${c.before ? weekendGroupLabel(c.before) : 'chưa xếp'} → ${c.after ? weekendGroupLabel(c.after) : 'không nhóm nào'}): ${names}`];
    });
    if (orphanLines.length > 0) {
      const ok = confirm(`⚠️ Có đơn đổi ngày nghỉ của người KHÔNG thuộc nhóm làm CN mới:\n\n${orphanLines.join('\n')}\n\nLịch vẫn được lưu; nếu họ không đi làm nữa, huỷ/từ chối đơn của họ trong mục Duyệt Đơn.\n\nTiếp tục lưu?`);
      if (!ok) return false;
    }

    const { data, error } = await supabase
      .from('settings')
      .upsert({ key: WEEKEND_SCHEDULE_KEY, value: next })
      .select('key');
    if (error || !data || data.length === 0) {
      console.error('Error saving weekend schedule:', error);
      alert('⚠️ Không lưu được lịch nhóm làm Chủ Nhật (quyền ghi bảng settings bị chặn hoặc lỗi kết nối). Xem add_weekend_groups.sql.');
      return false;
    }
    setWeekendSchedule(next); // không chờ realtime — bảng settings có thể chưa nằm trong publication

    const messages = groupPushMessages(changes, employees);
    messages.forEach((body, userId) => sendPushToUser(userId, '👥 Lịch làm Chủ Nhật', body));
    triggerNotification('Đã lưu lịch', messages.size > 0
      ? `Đã lưu lịch nhóm làm CN và báo cho ${messages.size} người.`
      : 'Đã lưu lịch nhóm làm CN.');
    return true;
  };

  /**
   * Admin tạo đơn đổi ngày nghỉ (tự duyệt) cho mọi thành viên của nhóm làm CN
   * đó mà chưa có đơn. Insert TỪNG NGƯỜI, không gộp: một người vừa tự tạo đơn
   * (unique index → 23505) thì chỉ người đó bị bỏ qua, những người còn lại vẫn được tạo.
   */
  const handleBulkCreateGroupSwaps = async (sundayISO: string) => {
    const sunday = sundayOfWeek(new Date(`${sundayISO}T00:00:00`));
    const saturday = saturdayBefore(sunday);
    const restIso = format(saturday, 'yyyy-MM-dd');
    const { group } = sundayGroupFor(sunday, weekendSchedule);
    if (!group) {
      alert('Chủ Nhật này không có nhóm nào được xếp làm. Lưu lịch trước rồi bấm lại.');
      return;
    }
    if (isMonthLocked(saturday, lockedMonths) || isMonthLocked(sunday, lockedMonths)) {
      alert(LOCKED_MONTH_MSG);
      return;
    }
    const holiday = findDutyHoliday(sunday, holidays);
    if (holiday) {
      alert(`Tuần này trùng ngày lễ "${holiday.name}" — không tạo đơn đổi ngày nghỉ.`);
      return;
    }

    const members = membersOf(group, employees);
    const candidates = membersWithoutSwap(sunday, members, swapRequests);
    if (candidates.length === 0) {
      alert(`Mọi thành viên ${weekendGroupLabel(group)} đã có đơn cho CN ${format(sunday, 'dd/MM')}.`);
      return;
    }

    const today = format(new Date(), 'yyyy-MM-dd');
    const valid: UserProfile[] = [];
    const skipped: string[] = [];
    for (const m of candidates) {
      const err = validateSwapRequest({
        userId: m.id, restDate: restIso, today, isAdmin: true, workDays: m.workDays,
        holidays, existingSwaps: swapRequests, leaveRequests
      });
      if (err) skipped.push(`• ${m.name}: ${err}`);
      else valid.push(m);
    }
    const summary = [
      `${describeSundayDuty({ sunday, saturday, group })}.`,
      valid.length > 0
        ? `Sẽ tạo và DUYỆT ${valid.length} đơn cho: ${valid.map(m => m.name).join(', ')}.`
        : 'Không có ai hợp lệ để tạo đơn.',
      skipped.length > 0 ? `\nBỏ qua ${skipped.length} người:\n${skipped.join('\n')}` : ''
    ].join('\n');
    if (valid.length === 0) {
      alert(summary);
      return;
    }
    if (!confirm(`${summary}\n\nTiếp tục?`)) return;

    const created: SwapRequest[] = [];
    const failed: string[] = [];
    for (const m of valid) {
      const { data, error } = await supabase
        .from('requests')
        .insert(toSwapRow(m.id, saturday, SWAP_DEFAULT_REASON, 'APPROVED'))
        .select();
      if (error) {
        failed.push(`• ${m.name}: ${(error as any).code === '23505' ? 'đã có đơn (vừa tạo)' : 'lỗi lưu'}`);
        continue;
      }
      if (!data || data.length === 0) {
        failed.push(`• ${m.name}: quyền ghi bị chặn`);
        continue;
      }
      created.push(...data.map((r: any) => mapSwapRow(r, employees)));
    }
    if (created.length > 0) {
      setSwapRequests(prev => {
        const ids = new Set(prev.map(s => s.id));
        return [...prev, ...created.filter(s => !ids.has(s.id))];
      });
      for (const s of created) {
        sendPushToUser(s.userId, '🔁 Đơn đổi ngày nghỉ', `Admin đã tạo và duyệt đơn cho bạn: ${describeSwap(s)}.`);
      }
    }
    alert(`Đã tạo ${created.length} đơn.`
      + (failed.length > 0 ? `\n\nKhông tạo được ${failed.length}:\n${failed.join('\n')}` : '')
      + (skipped.length > 0 ? `\n\nBỏ qua ${skipped.length} người không hợp lệ (xem ở trên).` : ''));
  };


  // Excel Import Handler
  const handleImportExcel = async (file: File) => {
    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        const data = new Uint8Array(e.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: 'array' });
        const sheetName = workbook.SheetNames[0];
        const sheet = workbook.Sheets[sheetName];
        const json: any[] = XLSX.utils.sheet_to_json(sheet);

        const newLogs: any[] = [];
        let successCount = 0;
        let failCount = 0;

        for (const row of json) {
          // Flexible Column Mapping (English & Vietnamese)
          const email = row['Email'] || row['email'];
          const name = row['Name'] || row['Tên'] || row['Tên nhân viên'];
          const code = row['Code'] || row['Mã NV'] || row['MNV'];

          const timeVal = row['Timestamp'] || row['Date'] || row['Ngày'] || row['Thời gian'];
          const type = row['Type'] || row['Loại'] || 'IN_MORNING';

          // Multi-strategy User Matching
          const user = employees.find(emp => {
            if (email && emp.email?.toLowerCase().trim() === email.toString().toLowerCase().trim()) return true;
            if (code && emp.id === code.toString().trim()) return true;
            if (name && emp.name.toLowerCase().trim() === name.toString().toLowerCase().trim()) return true;
            return false;
          });

          if (user && timeVal) {
            let timestamp: Date;
            if (typeof timeVal === 'number') {
              // Convert Excel serial date
              timestamp = new Date((timeVal - (25567 + 2)) * 86400 * 1000);
            } else {
              timestamp = new Date(timeVal);
            }

            if (!isNaN(timestamp.getTime())) {
              // Guard: Tháng đã chốt lương
              if (isMonthLocked(timestamp, lockedMonths)) {
                failCount++;
                continue;
              }

              newLogs.push({
                user_id: user.id,
                type: type,
                timestamp: timestamp.toISOString(),
                ip: 'Excel Import',
                location_lat: 0,
                location_lng: 0,
                is_valid_location: true,
                note: `Imported (Source: ${email || name || code})`
              });
              successCount++;
            } else {
              failCount++;
            }
          } else {
            failCount++;
          }
        }

        if (newLogs.length > 0) {
          const { error } = await supabase.from('attendance_logs').insert(newLogs);
          if (error) throw error;
          alert(`✅ NHẬP THÀNH CÔNG!\n\n- Đã thêm: ${successCount} dòng.\n- Bỏ qua/Lỗi: ${failCount} dòng.\n\n(Đã khớp nhân viên theo Email/Tên/Mã)`);
        } else {
          alert("⚠️ KHÔNG CÓ DỮ LIỆU ĐƯỢC NHẬP!\n\nLý do có thể:\n1. Không tìm thấy cột 'Email', 'Tên' hoặc 'Ngày' trong file.\n2. Tên nhân viên trong file không khớp với hệ thống.\n3. Định dạng ngày tháng không hợp lệ.");
        }

      } catch (err: any) {
        alert("Lỗi xử lý file: " + err.message);
      }
    };
    reader.readAsArrayBuffer(file);
  };

  // Backup Handler
  const handleBackup = () => {
    const backupData = {
      timestamp: new Date().toISOString(),
      employees,
      logs,
      requests: {
        ot: otRequests,
        late: lateRequests,
        leave: leaveRequests,
        advance: advanceRequests,
        swap: swapRequests
      },
      bonuses,
      holidays,
      overrides
    };

    const blob = new Blob([JSON.stringify(backupData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `smart-timekeeper-backup-${format(new Date(), 'yyyy-MM-dd-HHmm')}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // NEW CENTRALIZED HANDLER FOR OPENING ADVANCE MODAL
  const handleOpenAdvanceModal = (targetUser: UserProfile | null = null) => {
    const userToCheck = targetUser || currentUser;
    if (!userToCheck) return;

    let limit = 0;
    const currentMonth = new Date();

    // 1. If currently viewing OWN salary report on Salary Tab, use it directly (Most accurate)
    if (!targetUser && activeTab === 'salary' && salaryReport && isSameMonth(salaryReport.month, currentMonth)) {
      limit = Math.max(0, salaryReport.netSalary);
    }
    // 2. If Admin viewing someone else, OR failing above, calculate on the fly
    else {
      // Use existing state data if available, or fallbacks
      const targetLogs = logs.filter(l => l.userId === userToCheck.id);

      const tempReport = calculateMonthlySalary(
        currentMonth,
        targetLogs,
        otRequests.filter(r => r.userId === userToCheck.id),
        lateRequests.filter(r => r.userId === userToCheck.id),
        advanceRequests.filter(r => r.userId === userToCheck.id),
        bonuses.filter(b => b.userId === userToCheck.id),
        userToCheck,
        overrides.filter(o => o.userId === userToCheck.id),
        holidays,
        salaryChanges,
        leaveRequests.filter(r => r.userId === userToCheck.id),
        swapRequests.filter(r => r.userId === userToCheck.id)
      );
      limit = Math.max(0, tempReport.netSalary);
    }

    // Set state and open
    setCurrentAdvanceLimit(limit);
    setRequestTargetUser(targetUser); // If null, means current user
    setIsAdvanceModalOpen(true);
  };

  // Đã xoá handleRequestAdvanceFromSalaryView và handleRequestAdvanceFromAdmin:
  // cả hai đều không được component nào gọi. Riêng nhánh 'LEAVE' của hàm thứ hai
  // còn set nhầm setRequestTargetUser (state của đơn ứng lương) thay vì
  // setLeaveRequestTargetUser — nếu đấu dây lại thì đơn sẽ tạo cho người đang
  // đăng nhập và không được hưởng luật bỏ trần tháng của Admin.
  // Đường Admin tạo đơn nghỉ đang chạy thật là handleAdminCreateRequest.

  const handleAttendanceClick = (type: AttendanceType) => {
    // Guard: Tháng đã chốt lương
    if (isMonthLocked(new Date(), lockedMonths)) {
      alert(LOCKED_MONTH_MSG);
      return;
    }

    const isAdminUser = currentUser?.role === 'Admin';
    // Calculate IP validity early to allow bypassing GPS check if IP is valid
    const isValidIp = currentIp === companyConfig.allowedIpPrefix || (companyConfig.allowedIpPrefix && currentIp.startsWith(companyConfig.allowedIpPrefix));

    // Guard: Missing GPS (Only block if IP is ALSO invalid)
    if (!currentLocation && !isManualMode && !isAdminUser && !isValidIp) {
      fetchRealLocationData();
      setFailureReasons(['Đang xác định vị trí...', 'Vui lòng đợi 3 giây rồi thử lại.', 'Hãy đảm bảo đã BẬT GPS trên điện thoại.']);
      setIsFailureModalOpen(true);
      return;
    }

    // STRICT LOCATION & IP ENFORCEMENT
    // Allow Admin to bypass
    if (!isManualMode && !isAdminUser) {
      const isValidDistance = distance !== null && distance <= companyConfig.allowedRadiusMeters;

      if (!isValidDistance && !isValidIp) {
        setFailureReasons([
          `Khoảng cách: ${Math.round(distance || 0)}m (Yêu cầu < ${companyConfig.allowedRadiusMeters}m)`,
          `Wifi/IP: ${currentIp} (Yêu cầu: ${companyConfig.allowedIpPrefix || 'Chưa cấu hình'})`
        ]);
        setIsFailureModalOpen(true);
        return;
      }
    }

    if (type === AttendanceType.OT_MORNING || type === AttendanceType.OT_AFTERNOON) {
      setPendingOtType(type);
      setIsOtModalOpen(true);
      return;
    }

    processAttendance(type);
  };

  /** Mở modal khai tăng ca theo khung giờ. KHÔNG đi qua handleAttendanceClick nên
   *  không dính guard GPS/IP — đây chính là mục đích của tính năng. */
  const handleOpenDeclaredOT = (mode: 'HOME' | 'ADMIN', target?: UserProfile, date?: Date) => {
    setOtModalMode(mode);
    setOtRequestTargetUser(mode === 'ADMIN' ? (target || null) : null);
    setOtDefaultDate(date ? format(date, 'yyyy-MM-dd') : undefined);
    setPendingOtType(null);
    setIsOtModalOpen(true);
  };

  /** Nhân viên mà modal đang thao tác lên: Admin tạo hộ thì là người được chọn. */
  const otSubjectUser = otRequestTargetUser || currentUser;

  /** Khung giờ đã khai của nhân viên đó trong một ngày — để chặn chồng lấn.
   *  Bỏ đơn đã từ chối vì đơn đó không tính công, không gây đếm trùng. */
  const getExistingOtRanges = (dateStr: string) => {
    if (!otSubjectUser) return [];
    return otRequests
      .filter(r => r.userId === otSubjectUser.id
        && r.status !== 'REJECTED'
        && !!r.otStart && !!r.otEnd
        && format(r.date, 'yyyy-MM-dd') === dateStr)
      .map(r => ({ start: r.otStart, end: r.otEnd }));
  };

  /** Giờ chấm công 'HH:mm' của nhân viên đó trong một ngày — để chặn đếm trùng. */
  const getOtAttendanceTimes = (dateStr: string) => {
    if (!otSubjectUser) return [];
    return logs
      .filter(l => l.userId === otSubjectUser.id && format(l.timestamp, 'yyyy-MM-dd') === dateStr)
      .map(l => format(l.timestamp, 'HH:mm'));
  };

  const handleSubmitOtRequest = async (payload: OTSubmitPayload) => {
    // ranges rỗng = đơn kiểu cũ tại công ty: vẫn phải chấm công trước.
    if (payload.ranges.length === 0) {
      await submitOfficeOtRequest(payload.reason);
      return;
    }
    await submitDeclaredOtRequest(payload);
  };

  /** Luồng CŨ, không đổi một dòng logic nào: chấm công rồi mới tạo đơn. */
  const submitOfficeOtRequest = async (reason: string) => {
    if (pendingOtType && currentUser) {
      // Guard: Tháng đã chốt lương
      if (isMonthLocked(new Date(), lockedMonths)) {
        alert(LOCKED_MONTH_MSG);
        return;
      }

      // 1. Attempt Check-in First (Crucial)
      const isCheckInSuccess = await processAttendance(pendingOtType, `Auto-checkin for OT Request: ${reason}`);

      if (!isCheckInSuccess) {
        alert("⚠️ CHẤM CÔNG THẤT BẠI!\n\nKhông thể lưu giờ chấm công nên Đơn Tăng Ca cũng bị hủy.\nVui lòng kiểm tra kết nối mạng và thử lại.");
        return;
      }

      // 2. If Check-in success, proceed to Create Request
      const shift = pendingOtType === AttendanceType.OT_MORNING ? 'MORNING' : 'AFTERNOON';

      const newRequest: OTRequest = {
        id: Date.now().toString(),
        date: new Date(),
        shift: shift,
        reason: reason,
        status: 'PENDING',
        userId: currentUser.id,
        userName: currentUser.name,
        userAvatar: currentUser.avatar,
        userRole: currentUser.role
      };

      setOtRequests(prev => [...prev, newRequest]);

      setIsOtModalOpen(false);
      setPendingOtType(null);

      // Persist to Supabase
      try {
        const { error } = await supabase.from('requests').insert({
          user_id: currentUser.id,
          type: 'OT',
          date: new Date().toISOString(),
          shift: shift,
          reason: reason,
          status: 'PENDING'
        });
        if (error) {
          console.error("Error inserting OT request:", error);
          // Note: Check-in succeeded but Request failed saving. Edge case.
          alert("✅ Đã chấm công thành công!\n⚠️ Tuy nhiên có lỗi khi lưu Đơn Tăng Ca. Vui lòng tạo lại đơn trong mục 'Lịch Sử'.");
        } else {
          // Success both
          triggerNotification("Thành công", "Đã chấm công và nộp đơn tăng ca thành công.");
          sendPushToManagers('⏰ Đơn tăng ca mới', `${currentUser.name} đã gửi đơn tăng ca.`);
        }
      } catch (err) {
        console.error("Error saving OT request:", err);
      }
    }
  };

  /** Luồng MỚI: khai theo khung giờ, không chấm công, không kiểm tra vị trí. */
  const submitDeclaredOtRequest = async (payload: OTSubmitPayload) => {
    const target = otRequestTargetUser || currentUser;
    const isAdminAction = !!otRequestTargetUser;
    if (!target) return;

    // Kiểm theo NGÀY KHAI chứ không phải hôm nay: khai bù cho 30/09 vào ngày
    // 01/10 sau khi đã chốt lương tháng 9 phải bị chặn.
    const declaredDate = new Date(`${payload.date}T00:00:00`);
    if (isMonthLocked(declaredDate, lockedMonths)) {
      alert(LOCKED_MONTH_MSG);
      return;
    }

    // Chạy lại toàn bộ ràng buộc ở phía cha — modal có thể bị bỏ qua, và dữ liệu
    // trong state có thể đã đổi từ lúc mở modal tới lúc bấm gửi.
    const validationError = validateOTRanges({
      date: payload.date,
      ranges: payload.ranges,
      existingRanges: getExistingOtRanges(payload.date),
      attendanceTimes: getOtAttendanceTimes(payload.date),
      today: format(new Date(), 'yyyy-MM-dd'),
      isAdmin: isAdminAction
    });
    if (validationError) {
      alert(validationError);
      return;
    }

    const status: RequestStatus = isAdminAction ? 'APPROVED' : 'PENDING';

    // Mỗi khung giờ là MỘT dòng requests: duyệt lẻ được từng khung và giữ
    // nguyên hình dạng bảng hiện có.
    const rows = payload.ranges.map(r => ({
      user_id: target.id,
      type: 'OT',
      date: payload.date,
      shift: (toMinuteOfDay(r.start) ?? 0) < 12 * 60 ? 'MORNING' : 'AFTERNOON',
      reason: payload.reason,
      status,
      ot_start: r.start,
      ot_end: r.end,
      ot_location: payload.location
    }));

    setIsOtModalOpen(false);
    setOtRequestTargetUser(null);
    setOtDefaultDate(undefined);
    setOtModalMode('OFFICE');

    const { data, error } = await supabase.from('requests').insert(rows).select();
    if (error) {
      console.error('Error inserting declared OT requests:', error);
      alert('⚠️ Không lưu được đơn tăng ca.\n\nNếu lỗi nhắc tới cột ot_start / ot_end / ot_location thì cần chạy file add_ot_time_range.sql trên Supabase trước.');
      return;
    }
    if (!data || data.length === 0) {
      // RLS chặn im lặng: insert không báo lỗi nhưng không trả dòng nào.
      alert('⚠️ Đơn không được lưu (quyền truy cập từ chối). Vui lòng báo Admin kiểm tra quyền trên bảng requests.');
      return;
    }

    const created: OTRequest[] = data.map((row: any, i: number) => ({
      id: row.id.toString(),
      date: declaredDate,
      shift: rows[i].shift as 'MORNING' | 'AFTERNOON',
      reason: payload.reason,
      status,
      otStart: payload.ranges[i].start,
      otEnd: payload.ranges[i].end,
      otLocation: payload.location,
      userId: target.id,
      userName: target.name,
      userAvatar: target.avatar,
      userRole: target.role
    }));
    setOtRequests(prev => [...prev, ...created]);

    const moTa = payload.ranges.map(r => `${r.start}–${r.end}`).join(', ');
    if (isAdminAction) {
      triggerNotification('Đã tạo đơn', `Đã tạo và duyệt đơn tăng ca ${moTa} cho ${target.name}.`);
      sendPushToUser(target.id, '⏰ Đơn tăng ca đã được tạo', `Admin đã tạo và duyệt đơn tăng ca ${moTa} ngày ${format(declaredDate, 'dd/MM')} cho bạn.`);
    } else {
      triggerNotification('Đã gửi đơn', `Đã gửi đơn tăng ca ${moTa}.`);
      sendPushToManagers('⏰ Đơn tăng ca mới', `${target.name} đã gửi đơn tăng ca ${moTa} ngày ${format(declaredDate, 'dd/MM')}.`);
    }
  };

  const handleExplainLate = (date: Date, minutes: number) => {
    setPendingLateDate(date);
    setPendingLateMinutes(minutes);
    setIsLateModalOpen(true);
  };

  const handleSubmitLateExplanation = async (reason: string) => {
    if (pendingLateDate && currentUser) {
      // Guard: Tháng đã chốt lương
      if (isMonthLocked(pendingLateDate, lockedMonths)) {
        alert(LOCKED_MONTH_MSG);
        return;
      }

      const payload = {
        user_id: currentUser.id,
        type: 'LATE',
        date: format(pendingLateDate, 'yyyy-MM-dd'),
        reason: reason,
        minutes_late: pendingLateMinutes,
        status: 'PENDING'
      };

      const newRequest: LateRequest = {
        id: Date.now().toString(),
        date: pendingLateDate,
        reason: reason,
        minutesLate: pendingLateMinutes,
        status: 'PENDING',
        userId: currentUser.id,
        userName: currentUser.name,
        userAvatar: currentUser.avatar,
        userRole: currentUser.role
      };

      setLateRequests(prev => [...prev, newRequest]);
      setIsLateModalOpen(false);
      setPendingLateDate(null);

      await supabase.from('requests').insert(payload);
      sendPushToManagers('🕐 Giải trình đi trễ', `${currentUser.name} đã gửi giải trình đi trễ ${pendingLateMinutes} phút.`);
    }
  };

  const handleAdminCreateRequest = (type: 'LEAVE' | 'ADVANCE' | 'OT' | 'SWAP', target: UserProfile) => {
    if (type === 'LEAVE') {
      setLeaveRequestTargetUser(target);
      setIsLeaveModalOpen(true);
    } else if (type === 'ADVANCE') {
      setRequestTargetUser(target);
      setIsAdvanceModalOpen(true);
    } else if (type === 'OT') {
      handleOpenDeclaredOT('ADMIN', target);
    } else if (type === 'SWAP') {
      setSwapRequestTargetUser(target);
      setIsSwapModalOpen(true);
    }
  };

  const handleSubmitAdvanceRequest = async (amount: number, reason: string) => {
    // Use target user if set (Admin mode), otherwise current user
    const target = requestTargetUser || currentUser;
    const isAdminAction = !!requestTargetUser; // True if creating for someone else (Admin)

    if (target) {
      // Guard: Tháng đã chốt lương
      if (isMonthLocked(new Date(), lockedMonths)) {
        alert(LOCKED_MONTH_MSG);
        return;
      }

      // 1. Get or Calculate Current Net Salary
      let netSalary = 0;
      const currentMonth = new Date();

      // If the target is current user AND salaryReport is already calculated, use it
      if (target.id === currentUser?.id && salaryReport && isSameMonth(salaryReport.month, currentMonth)) {
        netSalary = salaryReport.netSalary;
      } else {
        // Otherwise, calculate it on-the-fly
        const tempSalary = calculateMonthlySalary(
          currentMonth,
          logs.filter(l => l.userId === target.id),
          otRequests.filter(r => r.userId === target.id),
          lateRequests.filter(r => r.userId === target.id),
          advanceRequests.filter(r => r.userId === target.id),
          bonuses.filter(b => b.userId === target.id),
          target,
          overrides.filter(o => o.userId === target.id),
          holidays,
          salaryChanges,
          leaveRequests.filter(r => r.userId === target.id),
          swapRequests.filter(r => r.userId === target.id)
        );
        netSalary = tempSalary.netSalary;
      }

      // 2. Calculate Pending Advances (not yet deducted)
      const pendingAmount = advanceRequests
        .filter(r => r.userId === target.id && isSameMonth(r.date, currentMonth) && r.status === 'PENDING')
        .reduce((sum, r) => sum + r.amount, 0);

      const maxAllowed = netSalary - pendingAmount;

      if (amount > maxAllowed) {
        const formatVND = (n: number) => Math.max(0, Math.floor(n)).toLocaleString('vi-VN');
        alert(`❌ KHÔNG THỂ TẠO ĐƠN!\n\nSố tiền tạm ứng vượt quá thực lãnh hiện tại.\n\n- Thực lãnh: ${Math.floor(netSalary).toLocaleString('vi-VN')} đ\n- Đang chờ duyệt: ${pendingAmount.toLocaleString('vi-VN')} đ\n- Khả dụng: ${formatVND(maxAllowed)} đ`);
        return;
      }

      const status = isAdminAction ? 'APPROVED' : 'PENDING';

      const payload = {
        user_id: target.id,
        type: 'ADVANCE',
        amount: amount,
        reason: reason,
        status: status
      };

      const newRequest: SalaryAdvanceRequest = {
        id: Date.now().toString(),
        date: new Date(),
        amount: amount,
        reason: reason,
        status: status as RequestStatus,
        userId: target.id,
        userName: target.name,
        userAvatar: target.avatar,
        userRole: target.role
      };
      setAdvanceRequests(prev => [...prev, newRequest]);
      await supabase.from('requests').insert(payload);

      if (isAdminAction) {
        triggerNotification('Đã tạo đơn ứng lương', `Đã tạo và duyệt đơn cho ${target.name}`);
        setRequestTargetUser(null);
        sendPushToUser(target.id, '💰 Đơn ứng lương', `Admin đã tạo và duyệt đơn ứng lương cho bạn.`);
      } else {
        sendPushToManagers('💰 Đơn ứng lương mới', `${target.name} đã gửi đơn ứng lương ${amount.toLocaleString('vi-VN')} đ.`);
      }
    }
  };

  const handleSubmitLeaveRequest = async (data: LeaveSubmission): Promise<boolean> => {
    // Use target user if set (Admin mode), otherwise current user
    const target = leaveRequestTargetUser || currentUser;
    const isAdminAction = currentUser?.role === 'Admin' && !!leaveRequestTargetUser; // True if creating for someone else (Admin)

    if (target && currentUser) {
      if (!data.startDate || !data.endDate || !Number.isFinite(new Date(data.startDate).getTime())
        || !Number.isFinite(new Date(data.endDate).getTime()) || data.endDate < data.startDate) {
        alert('Vui lòng chọn khoảng ngày nghỉ hợp lệ.');
        return false;
      }
      // Guard: Tháng đã chốt lương (kiểm tra cả tháng bắt đầu và kết thúc)
      if (isMonthLocked(new Date(data.startDate), lockedMonths)) {
        alert(LOCKED_MONTH_MSG);
        return false;
      }
      if (data.startDate !== data.endDate && isMonthLocked(new Date(data.endDate), lockedMonths)) {
        alert(LOCKED_MONTH_MSG);
        return false;
      }



      // Ngày nghỉ tuần của NV này (CN, hoặc T7 đã đổi) — dùng chung cho mọi phép
      // đếm ngày phép bên dưới để khớp với calculator.
      const restDayOf = makeRestDayPredicate(swapRequests.filter(s => s.userId === target.id), holidays);

      // Guard: chồng ngày với đơn nghỉ đã có. Chặn CẢ Admin — đây là trùng dữ
      // liệu, không phải vấn đề chính sách: một ngày chỉ nghỉ được một lần.
      // Muốn sửa một kỳ nghỉ thì huỷ đơn cũ rồi tạo lại.
      const clash = findOverlappingLeave(
        target.id,
        { startDate: new Date(data.startDate), endDate: new Date(data.endDate), duration: data.duration, leaveType: data.type, reason: data.reason },
        leaveRequests,
        { holidays, isRestDay: restDayOf }
      );
      if (clash) {
        const khoang = format(new Date(clash.startDate), 'dd/MM/yyyy') === format(new Date(clash.endDate), 'dd/MM/yyyy')
          ? format(new Date(clash.startDate), 'dd/MM/yyyy')
          : `${format(new Date(clash.startDate), 'dd/MM/yyyy')} – ${format(new Date(clash.endDate), 'dd/MM/yyyy')}`;
        alert(`🚫 KHÔNG THỂ GỬI ĐƠN!\n\n${target.name} đã có đơn nghỉ trùng ngày:\n• ${LEAVE_TYPE_LABEL[clash.leaveType]} — ${khoang} (${getRequestStatusText(clash.status)})\n\nMột ngày chỉ nghỉ được một lần. Nếu đơn cũ nhập sai, hãy huỷ đơn đó trong mục Duyệt Đơn rồi tạo lại.`);
        return false;
      }

      // Guard: đè lên Thứ 7 đã đổi thành ngày nghỉ bù. Chặn cả Admin — ngày đó
      // đã là ngày nghỉ tuần, không có gì để xin nghỉ; muốn đổi thì huỷ đơn đổi trước.
      const swapClash = findSwapBlockingLeave(
        target.id,
        { startDate: new Date(data.startDate), endDate: new Date(data.endDate) },
        swapRequests
      );
      if (swapClash) {
        alert(`🚫 KHÔNG THỂ GỬI ĐƠN!\n\n${target.name} đã có đơn đổi ngày nghỉ (${getRequestStatusText(swapClash.status)}):\n• ${describeSwap(swapClash)}\n\nNgày ${format(swapClash.restDate, 'dd/MM')} đã là ngày nghỉ bù nên không cần xin nghỉ phép — chọn ngày khác, hoặc huỷ đơn đổi ngày nghỉ trước.`);
        return false;
      }


      const paidUsedThisMonth = getPaidLeaveUsedThisMonth(target.id, leaveRequests, new Date(data.startDate), holidays, restDayOf);

      // Số ngày thực bị trừ (bỏ ngày nghỉ tuần và ngày lễ)
      const requestedDays = countLeaveDays({
        startDate: new Date(data.startDate),
        endDate: new Date(data.endDate),
        duration: data.duration,
        leaveType: data.type,
        reason: data.reason
      }, holidays, restDayOf);
      if (requestedDays <= 0) {
        alert('Khoảng đã chọn không có ngày nghỉ được tính. Vui lòng chọn lại ngày.');
        return false;
      }

      // Chưa ký HĐ chính thức thì không có phép năm. Chặn trước 2 guard bên dưới
      // để thông báo nói đúng nguyên nhân, thay vì "quỹ chỉ còn 0 ngày".
      if (data.type === 'PAID' && !accruesAnnualLeave(target)) {
        alert(`🚫 KHÔNG THỂ GỬI ĐƠN!\n\n${target.name} đang là "${target.contractType}" nên chưa có phép năm.\nChỉ nhân viên đã ký hợp đồng chính thức mới được nghỉ phép năm.\n\nVui lòng chọn "Không lương" nếu vẫn muốn xin nghỉ.`);
        return false;
      }

      if (data.type === 'PAID') {
        // Trần 2 ngày/tháng chỉ áp cho nhân viên tự xin nghỉ. Admin tạo đơn hộ
        // thì đã là người quyết định, chỉ còn bị giới hạn bởi quỹ phép năm.
        if (!isAdminAction) {
          const remainingQuota = Math.max(0, MONTHLY_PAID_LEAVE_QUOTA - paidUsedThisMonth);

          if (remainingQuota <= 0 || requestedDays > remainingQuota) {
            alert(`🚫 KHÔNG THỂ GỬI ĐƠN!\n\nĐã dùng ${paidUsedThisMonth}/${MONTHLY_PAID_LEAVE_QUOTA} ngày phép năm trong tháng này.\nMỗi tháng chỉ được nghỉ tối đa ${MONTHLY_PAID_LEAVE_QUOTA} ngày phép năm.\n\nVui lòng chọn "Không lương" nếu vẫn muốn xin nghỉ.`);
            return false;
          }
        }

        // Quỹ năm chặn cứng với mọi người, kể cả Admin
        const remainingLeave = getRemainingLeave(target, leaveRequests, { holidays, isRestDay: restDayOf });
        if (requestedDays > remainingLeave) {
          alert(`🚫 KHÔNG THỂ GỬI ĐƠN!\n\nQuỹ phép năm chỉ còn ${remainingLeave} ngày, đơn này cần ${requestedDays} ngày.\n\nVui lòng chọn "Không lương" nếu vẫn muốn xin nghỉ.`);
          return false;
        }
      }

      try {
        const row = await persistLeaveRequest(supabase, currentUser, target.id, data, isAdminAction);
        const saved = mapLeaveRow(row, [target]);
        setLeaveRequests(prev => [...prev.filter(req => req.id !== saved.id), saved]);
        setIsLeaveModalOpen(false);
        setLeaveRequestTargetUser(null);
        if (isAdminAction) {
          triggerNotification('Đã tạo đơn nghỉ phép', `Đã tạo và duyệt đơn cho ${target.name}`);
          sendPushToUser(target.id, '📋 Đơn nghỉ phép', 'Admin đã tạo và duyệt đơn nghỉ phép cho bạn.');
        } else {
          triggerNotification('Đã gửi đơn thành công', 'Đơn đã được lưu và đang chờ Admin duyệt.');
          sendPushToManagers('📋 Đơn nghỉ phép mới', `${target.name} đã gửi đơn xin nghỉ phép.`);
        }
        return true;
      } catch (error: any) {
        console.error('Error submitting leave request:', error);
        alert(leaveSubmitErrorMessage(error));
        return false;
      }
    }
    return false;
  };
  // Bonus/Penalty Handlers
  const handleAddBonus = async (bonus: Omit<BonusFine, 'id'>) => {
    // Guard: Tháng đã chốt lương
    if (isMonthLocked(bonus.date, lockedMonths)) {
      alert(LOCKED_MONTH_MSG);
      return;
    }

    // Optimistic
    const tempId = Date.now().toString();
    const newBonus: BonusFine = { ...bonus, id: tempId };
    setBonuses(prev => [...prev, newBonus]);

    const { data, error } = await supabase.from('bonuses').insert([{
      user_id: bonus.userId,
      date: bonus.date.toISOString(),
      amount: bonus.amount,
      type: bonus.type,
      reason: bonus.reason
    }]).select().single();

    if (error) {
      alert("Lỗi thêm thưởng/phạt: " + error.message);
      setBonuses(prev => prev.filter(b => b.id !== tempId));
    } else {
      // Replace temp with real
      setBonuses(prev => prev.map(b => b.id === tempId ? { ...b, id: data.id } : b));
    }
  };

  const handleUpdateBonus = async (updatedBonus: BonusFine) => {
    // Guard: Tháng đã chốt lương
    if (isMonthLocked(updatedBonus.date, lockedMonths)) {
      alert(LOCKED_MONTH_MSG);
      return;
    }

    // Optimistic
    setBonuses(prev => prev.map(b => b.id === updatedBonus.id ? updatedBonus : b));

    // DB Update
    const { error } = await supabase.from('bonuses').update({
      amount: updatedBonus.amount,
      reason: updatedBonus.reason,
      type: updatedBonus.type,
      date: updatedBonus.date.toISOString(),
      user_id: updatedBonus.userId
    }).eq('id', updatedBonus.id);

    if (error) {
      console.error("Update bonus error:", error);
      alert("Lỗi cập nhật: " + error.message);
      // Rollback to come... strict rollback might need fetching or deep copy.
      // For now, accept optimistic deviation or refetch.
      fetchAllData();
    }
  };


  const handleBulkAddBonus = async (items: Omit<BonusFine, 'id'>[]) => {
    // Guard: Tháng đã chốt lương (kiểm tra tất cả items)
    const lockedItem = items.find(item => isMonthLocked(item.date, lockedMonths));
    if (lockedItem) {
      alert(LOCKED_MONTH_MSG);
      return;
    }

    const nowStr = new Date().toISOString();
    // 1. Prepare payloads
    const payloads = items.map(item => ({
      user_id: item.userId,
      date: item.date.toISOString(),
      amount: item.amount,
      type: item.type,
      reason: item.reason,
      created_at: nowStr
    }));

    // 2. Optimistic Update
    const tempItems = items.map((item, idx) => ({
      ...item,
      id: `temp_bulk_${Date.now()}_${idx}`,
      createdAt: new Date(nowStr)
    }));
    setBonuses(prev => [...prev, ...tempItems]);

    // 3. Send to Supabase
    const { data, error } = await supabase.from('bonuses').insert(payloads).select();

    if (error) {
      console.error("Bulk insert failed:", error);
      alert("Lỗi lưu danh sách: " + error.message);
      // Rollback
      const tempIds = tempItems.map(t => t.id);
      setBonuses(prev => prev.filter(b => !tempIds.includes(b.id)));
    } else {
      // 4. Update with real IDs
      // Since bulk insert might return in different order, we should probably just refetch or rely on IDs if mapped correctly. 
      // For simplicity/safety, let's just refetch all bonuses or keeping optimistic (IDs will be temp but data is correct).
      // Ideally we map back. Supabase returns inserted rows.
      if (data) {
        const realItems = data.map((b: any) => ({
          id: b.id,
          userId: b.user_id,
          date: new Date(b.date),
          amount: b.amount,
          type: b.type,
          reason: b.reason,
          createdAt: b.created_at ? new Date(b.created_at) : new Date(nowStr)
        }));

        // Remove temp and add real
        const tempIds = tempItems.map(t => t.id);
        setBonuses(prev => [...prev.filter(b => !tempIds.includes(b.id)), ...realItems]);

        setSuccessMsg(`✅ Đã lưu thành công ${data.length} mục!`);
        setIsSuccessModalOpen(true);
        setTimeout(() => setIsSuccessModalOpen(false), 3000);
      }
    }
  };

  /**
   * Xoá một dòng thưởng/phạt. Trả về true chỉ khi CSDL thật sự xoá được dòng đó —
   * nơi gọi phải dựa vào giá trị này, đừng báo thành công trước.
   */
  const handleDeleteBonus = async (id: string): Promise<boolean> => {
    // Guard: Tháng đã chốt lương
    const bonus = bonuses.find(b => b.id === id);
    if (bonus && isMonthLocked(bonus.date, lockedMonths)) {
      alert(LOCKED_MONTH_MSG);
      return false;
    }

    setBonuses(prev => prev.filter(b => b.id !== id));
    const { data, error } = await supabase.from('bonuses').delete().eq('id', id).select();

    if (error) {
      if (bonus) setBonuses(prev => [...prev, bonus]);
      console.error('Lỗi xoá thưởng/phạt:', error);
      alert(`⚠️ Không xoá được thưởng/phạt.\n\n${error.message}`);
      return false;
    }
    // RLS chặn im lặng: không báo lỗi nhưng cũng không xoá dòng nào.
    if (!data || data.length === 0) {
      if (bonus) setBonuses(prev => [...prev, bonus]);
      alert(BONUS_DELETE_BLOCKED_MSG);
      return false;
    }
    return true;
  };

  /**
   * Xoá hẳn một đơn từ. Dùng khi đơn bị nhập trùng hoặc nhập nhầm — khác với
   * "Từ chối" (đơn có thật nhưng không duyệt) và "Hoàn duyệt" (đưa về chờ duyệt).
   * Chỉ Admin. Không hoàn tác được nên phải hỏi xác nhận.
   */
  const handleDeleteRequest = async (id: string, type: 'LEAVE' | 'OT' | 'LATE' | 'ADVANCE' | 'SWAP' | 'PROFILE') => {
    if (currentUser?.role !== 'Admin') {
      alert('Chỉ Admin mới được xoá đơn.');
      return;
    }

    const nguon: Record<string, any[]> = {
      LEAVE: leaveRequests, OT: otRequests, LATE: lateRequests, ADVANCE: advanceRequests, SWAP: swapRequests, PROFILE: profileRequests
    };
    const req: any = nguon[type].find(r => r.id === id);
    if (!req) return;

    const ngayDon: Date = type === 'LEAVE' ? new Date(req.startDate)
      : type === 'SWAP' ? new Date(req.restDate)
        : new Date(req.date);
    if (isMonthLocked(ngayDon, lockedMonths)) {
      alert(LOCKED_MONTH_MSG);
      return;
    }
    // Đơn đổi ngày nghỉ chạm cả tháng của Chủ Nhật làm bù
    if (type === 'SWAP' && isMonthLocked(new Date(req.workDate), lockedMonths)) {
      alert(LOCKED_MONTH_MSG);
      return;
    }

    const nhan: Record<string, string> = {
      LEAVE: 'đơn nghỉ phép', OT: 'đơn tăng ca', LATE: 'đơn giải trình đi trễ', ADVANCE: 'đơn ứng lương', SWAP: 'đơn đổi ngày nghỉ', PROFILE: 'đề nghị sửa thông tin'
    };
    const khoang = type === 'SWAP'
      ? describeSwapShort(req)
      : type === 'LEAVE' && format(new Date(req.startDate), 'yyyy-MM-dd') !== format(new Date(req.endDate), 'yyyy-MM-dd')
        ? `${format(new Date(req.startDate), 'dd/MM/yyyy')} – ${format(new Date(req.endDate), 'dd/MM/yyyy')}`
        : format(ngayDon, 'dd/MM/yyyy');

    if (!window.confirm(
      `XOÁ VĨNH VIỄN ${nhan[type].toUpperCase()}?\n\n` +
      `Nhân viên: ${req.userName}\nNgày: ${khoang}\nLý do: ${req.reason || '—'}\n\n` +
      `Đơn sẽ bị xoá khỏi cơ sở dữ liệu và KHÔNG khôi phục được.\n` +
      `Nếu chỉ muốn không tính công thì dùng "Từ chối" thay vì xoá.`
    )) return;

    // Gỡ khỏi màn hình trước cho mượt, hỏng thì trả lại.
    const setter: Record<string, React.Dispatch<React.SetStateAction<any[]>>> = {
      LEAVE: setLeaveRequests as any, OT: setOtRequests as any,
      LATE: setLateRequests as any, ADVANCE: setAdvanceRequests as any,
      SWAP: setSwapRequests as any, PROFILE: setProfileRequests as any
    };
    setter[type](prev => prev.filter((r: any) => r.id !== id));

    const { data, error } = await supabase.from('requests').delete().eq('id', id).select();

    if (error) {
      setter[type](prev => [...prev, req]);
      console.error('Lỗi xoá đơn:', error);
      alert(`⚠️ Không xoá được đơn.\n\n${error.message}`);
      return;
    }
    // RLS chặn im lặng: xoá không báo lỗi nhưng cũng không xoá dòng nào.
    if (!data || data.length === 0) {
      setter[type](prev => [...prev, req]);
      alert('⚠️ ĐƠN KHÔNG BỊ XOÁ.\n\nCơ sở dữ liệu từ chối quyền xoá (RLS).\nCần chạy file add_delete_request_policy.sql trên Supabase → SQL Editor, rồi thử lại.');
      return;
    }

    triggerNotification('Đã xoá đơn', `Đã xoá ${nhan[type]} của ${req.userName} ngày ${khoang}.`);
  };

  /**
   * Xoá cả lô thưởng/phạt. Dùng cho nút "Cập nhật thay đổi" (xoá lô cũ rồi chèn lô
   * mới) và nút "Hoàn chốt lương" của Admin (hoàn chốt = xoá dòng CONFIRMATION).
   * Trả về true chỉ khi xoá ĐỦ số dòng yêu cầu: xoá thiếu cũng dẫn tới nhân đôi.
   */
  const handleDeleteBonusBatch = async (ids: string[]): Promise<boolean> => {
    // Guard: Tháng đã chốt lương
    const lockedBonus = bonuses.find(b => ids.includes(b.id) && isMonthLocked(b.date, lockedMonths));
    if (lockedBonus) {
      alert(LOCKED_MONTH_MSG);
      return false;
    }

    const removed = bonuses.filter(b => ids.includes(b.id));
    setBonuses(prev => prev.filter(b => !ids.includes(b.id)));
    const { data, error } = await supabase.from('bonuses').delete().in('id', ids).select();

    if (error) {
      setBonuses(prev => [...prev, ...removed]);
      console.error('Lỗi xoá lô thưởng/phạt:', error);
      alert(`⚠️ Không xoá được lô thưởng/phạt.\n\n${error.message}`);
      return false;
    }
    // Xoá hụt (RLS chặn im lặng, hoặc chỉ xoá được một phần) — khôi phục hết rồi báo,
    // để nơi gọi dừng lại thay vì chèn tiếp lên dữ liệu cũ còn nguyên.
    if (!data || data.length !== ids.length) {
      setBonuses(prev => [...prev, ...removed]);
      alert(BONUS_DELETE_BLOCKED_MSG);
      return false;
    }
    return true;
  };

  const handleConfirmSalary = async () => {
    if (!currentUser) return;

    // Use last day of month as date
    const targetDate = new Date(currentSalaryMonth.getFullYear(), currentSalaryMonth.getMonth() + 1, 0);

    const newConfirm: BonusFine = {
      id: `confirm-${Date.now()}`,
      userId: currentUser.id,
      date: targetDate,
      amount: 0,
      type: 'BONUS',
      reason: 'CONFIRMATION: Salary Month ' + format(currentSalaryMonth, 'MM/yyyy'),
      createdAt: new Date()
    };

    // Optimistic
    setBonuses(prev => [...prev, newConfirm]);
    setIsSalaryConfirmModalOpen(false);

    const { data, error } = await supabase.from('bonuses').insert([{
      user_id: currentUser.id,
      date: targetDate.toISOString(),
      amount: 0,
      type: 'BONUS',
      reason: newConfirm.reason,
      created_at: newConfirm.createdAt?.toISOString()
    }]).select();

    if (error) {
      alert('Lỗi khi xác nhận: ' + error.message);
      setBonuses(prev => prev.filter(b => b.id !== newConfirm.id));
    } else {
      setBonuses(prev => prev.map(b => b.id === newConfirm.id ? { ...b, id: data[0].id } : b));
      setSuccessMsg('Đã xác nhận chốt lương thành công!');
      setTimeout(() => setSuccessMsg(""), 3000);
    }
  };

  const handleImportBonuses = async (userId: string) => {
    // Simulate importing 2 records for the user
    const newBonuses: BonusFine[] = [
      {
        id: Date.now().toString() + '_1',
        userId: userId,
        date: new Date(),
        amount: 200000,
        type: 'BONUS',
        reason: 'Thưởng KPI tháng (Imported)'
      },
      {
        id: Date.now().toString() + '_2',
        userId: userId,
        date: new Date(),
        amount: 50000,
        type: 'PENALTY',
        reason: 'Đi muộn 3 lần (Imported)'
      }
    ];
    setBonuses(prev => [...prev, ...newBonuses]);

    // Persist
    const payload = newBonuses.map(b => ({
      user_id: b.userId,
      date: b.date.toISOString(),
      amount: b.amount,
      type: b.type,
      reason: b.reason
    }));
    await supabase.from('bonuses').insert(payload);
  };

  const handleImportBonusesGeneral = async () => {
    // ĐÃ VÔ HIỆU HOÁ. Bản cũ KHÔNG hề đọc file người dùng chọn — nó dùng
    // Math.random() > 0.7 để ghi thưởng 500.000đ cho ~30% nhân viên vào bảng
    // `bonuses`. Đó là code demo còn sót nhưng ghi tiền thật.
    // Muốn dùng lại thì phải đọc file Excel thật bằng thư viện `xlsx`
    // (đã có sẵn, xem cách dùng ở handleImportEmployees).
    alert('⚠️ Tính năng nhập thưởng từ Excel chưa được hỗ trợ.\n\nVui lòng dùng "Thưởng hàng loạt" trong màn Bảng Lương để chọn nhân viên và nhập số tiền.');
    setIsGeneralBonusModalOpen(false);
  };

  // Override Handler
  const handleSaveOverride = async (data: Omit<OverrideLog, 'id'>) => {
    // Guard: Tháng đã chốt lương
    if (isMonthLocked(data.date, lockedMonths)) {
      alert(LOCKED_MONTH_MSG);
      return;
    }

    const payload = {
      user_id: data.userId,
      date: format(data.date, 'yyyy-MM-dd'), // Explicit format for DATE column
      in1: data.in1,
      out1: data.out1,
      in2: data.in2,
      out2: data.out2,
      work_days: data.workDays,
      note: data.note
    };

    const newOverride: OverrideLog = {
      ...data,
      id: Date.now().toString()
    };
    // Replace existing override for same date/user if exists
    setOverrides(prev => {
      const filtered = prev.filter(o => !(o.userId === data.userId && isSameDay(o.date, data.date)));
      return [...filtered, newOverride];
    });

    try {
      // Use UPSERT to handle updates to existing overrides
      const { error } = await supabase
        .from('attendance_overrides')
        .upsert(payload, { onConflict: 'user_id, date' });

      if (error) {
        console.error("Failed to save override:", error);
        alert("Lỗi lưu điều chỉnh: " + error.message);
      } else {
        triggerNotification('Đã lưu điều chỉnh', `Đã cập nhật công ngày ${format(data.date, 'dd/MM')}`);
      }
    } catch (err: any) {
      console.error("Error saving override:", err);
      alert("Lỗi kết nối: " + err.message);
    }
  };

  const handleUpdateOtStatus = async (id: string, status: RequestStatus, reason?: string) => {
    // Guard: Tháng đã chốt lương
    const otReq = otRequests.find(r => r.id === id);
    if (otReq && isMonthLocked(otReq.date, lockedMonths)) {
      alert(LOCKED_MONTH_MSG);
      return;
    }

    // Optimistic Update
    setOtRequests(prev => prev.map(req =>
      req.id === id ? { ...req, status, rejectionReason: reason || null } : req
    ));
    // Persist — chỉ giữ trạng thái mới khi máy chủ xác nhận có dòng được ghi
    try {
      const row = await updateRequestStatus(supabase, id, status, reason, 'OT');
      setOtRequests(prev => prev.map(req => req.id === id ? { ...req, processedAt: row.processed_at ? new Date(row.processed_at) : undefined } : req));
    } catch (error: any) {
      if (otReq) setOtRequests(prev => prev.map(req => req.id === id ? { ...req, status: otReq.status, rejectionReason: otReq.rejectionReason ?? null } : req));
      alert(`⚠️ ${requestStatusErrorMessage(error)}`);
      return;
    }
    // Push notification
    if (otReq) {
      const label = status === 'APPROVED' ? '✅ Đã duyệt' : '❌ Bị từ chối';
      const body = status === 'REJECTED' && reason ? `Lý do: ${reason}` : `Đơn tăng ca của bạn đã được ${status === 'APPROVED' ? 'duyệt' : 'từ chối'}.`;
      sendPushToUser(otReq.userId, `${label} đơn tăng ca`, body);
    }
  };

  const handleUpdateLateStatus = async (id: string, status: RequestStatus, reason?: string) => {
    // Guard: Tháng đã chốt lương
    const lateReq = lateRequests.find(r => r.id === id);
    if (lateReq && isMonthLocked(lateReq.date, lockedMonths)) {
      alert(LOCKED_MONTH_MSG);
      return;
    }

    // Optimistic Update
    setLateRequests(prev => prev.map(req =>
      req.id === id ? { ...req, status, rejectionReason: reason || null } : req
    ));
    // Persist — chỉ giữ trạng thái mới khi máy chủ xác nhận có dòng được ghi
    try {
      const row = await updateRequestStatus(supabase, id, status, reason, 'LATE');
      setLateRequests(prev => prev.map(req => req.id === id ? { ...req, processedAt: row.processed_at ? new Date(row.processed_at) : undefined } : req));
    } catch (error: any) {
      if (lateReq) setLateRequests(prev => prev.map(req => req.id === id ? { ...req, status: lateReq.status, rejectionReason: lateReq.rejectionReason ?? null } : req));
      alert(`⚠️ ${requestStatusErrorMessage(error)}`);
      return;
    }
    // Push notification
    if (lateReq) {
      const label = status === 'APPROVED' ? '✅ Đã duyệt' : '❌ Bị từ chối';
      const body = status === 'REJECTED' && reason ? `Lý do: ${reason}` : `Giải trình đi trễ của bạn đã được ${status === 'APPROVED' ? 'chấp nhận' : 'từ chối'}.`;
      sendPushToUser(lateReq.userId, `${label} giải trình đi trễ`, body);
    }
  };

  const handleUpdateAdvanceStatus = async (id: string, status: RequestStatus, reason?: string) => {
    // Guard: Tháng đã chốt lương
    const advReq = advanceRequests.find(r => r.id === id);
    if (advReq && isMonthLocked(advReq.date, lockedMonths)) {
      alert(LOCKED_MONTH_MSG);
      return;
    }

    // Optimistic Update
    setAdvanceRequests(prev => prev.map(req =>
      req.id === id ? { ...req, status, rejectionReason: reason || null } : req
    ));
    // Persist — chỉ giữ trạng thái mới khi máy chủ xác nhận có dòng được ghi
    try {
      const row = await updateRequestStatus(supabase, id, status, reason, 'ADVANCE');
      setAdvanceRequests(prev => prev.map(req => req.id === id ? { ...req, processedAt: row.processed_at ? new Date(row.processed_at) : undefined } : req));
    } catch (error: any) {
      if (advReq) setAdvanceRequests(prev => prev.map(req => req.id === id ? { ...req, status: advReq.status, rejectionReason: advReq.rejectionReason ?? null } : req));
      alert(`⚠️ ${requestStatusErrorMessage(error)}`);
      return;
    }
    // Push notification
    if (advReq) {
      const label = status === 'APPROVED' ? '✅ Đã duyệt' : '❌ Bị từ chối';
      const body = status === 'REJECTED' && reason ? `Lý do: ${reason}` : `Đơn ứng lương của bạn đã được ${status === 'APPROVED' ? 'duyệt' : 'từ chối'}.`;
      sendPushToUser(advReq.userId, `${label} đơn ứng lương`, body);
    }
  };

  const handleUpdateLeaveStatus = async (id: string, status: RequestStatus, reason?: string) => {
    const request = leaveRequests.find(r => r.id === id);
    if (!request) return;

    // Guard: Tháng đã chốt lương
    if (isMonthLocked(new Date(request.startDate), lockedMonths)) {
      alert(LOCKED_MONTH_MSG);
      return;
    }

    const oldStatus = request.status;

    // Cảnh báo nếu duyệt đơn này sẽ vượt quỹ/trần tháng. Nhiều đơn PENDING cùng lúc
    // đều hợp lệ lúc gửi nhưng tổng lại có thể vượt → cảnh báo, không chặn cứng.
    if (status === 'APPROVED' && oldStatus !== 'APPROVED' && request.leaveType === 'PAID') {
      const emp = employees.find(e => e.id === request.userId);
      const restDayOf = makeRestDayPredicate(swapRequests.filter(s => s.userId === request.userId), holidays);
      const days = countLeaveDays(request, holidays, restDayOf);
      const approvedOnly = leaveRequests.filter(r => r.id !== id && r.status === 'APPROVED');
      const remaining = emp ? getRemainingLeave(emp, approvedOnly, { holidays, isRestDay: restDayOf }) : 0;
      const usedThisMonth = getPaidLeaveUsedThisMonth(
        request.userId,
        approvedOnly,
        new Date(request.startDate),
        holidays,
        restDayOf
      );

      const warnings: string[] = [];
      if (days > remaining) warnings.push(`- Quỹ phép năm chỉ còn ${remaining} ngày, đơn này ${days} ngày.`);
      if (usedThisMonth + days > MONTHLY_PAID_LEAVE_QUOTA) {
        warnings.push(`- Tháng này đã dùng ${usedThisMonth}/${MONTHLY_PAID_LEAVE_QUOTA} ngày, duyệt thêm sẽ thành ${usedThisMonth + days} ngày.`);
      }

      if (warnings.length > 0) {
        const ok = window.confirm(`⚠️ DUYỆT ĐƠN NÀY SẼ VƯỢT ĐỊNH MỨC!\n\n${warnings.join('\n')}\n\nVẫn duyệt?`);
        if (!ok) return;
      }
    }

    // Chỉ đổi trạng thái sau khi máy chủ xác nhận đã duyệt/từ chối (kèm processed_at).
    try {
      const saved = await updateRequestStatus(supabase, id, status, reason, 'LEAVE');
      const updated = mapLeaveRow(saved, employees);
      setLeaveRequests(prev => [...prev.filter(req => req.id !== updated.id), updated]);
    } catch (error: any) {
      alert(`⚠️ Đơn nghỉ phép: ${requestStatusErrorMessage(error)}`);
      return;
    }

    // Push notification to employee
    const label = status === 'APPROVED' ? '✅ Đã duyệt' : '❌ Bị từ chối';
    const body = status === 'REJECTED' && reason ? `Lý do: ${reason}` : `Đơn nghỉ phép của bạn đã được ${status === 'APPROVED' ? 'duyệt' : 'từ chối'}.`;
    sendPushToUser(request.userId, `${label} đơn nghỉ phép`, body);

    // Không còn bước trừ số dư: phép còn lại được tính lại từ chính danh sách đơn
    // đã duyệt (getRemainingLeave), nên đơn Admin tạo sẵn APPROVED cũng tự trừ đúng.
  };

  // === ĐỔI NGÀY NGHỈ TUẦN (nghỉ Thứ 7, làm bù Chủ Nhật) ===
  const handleSubmitSwapRequest = async (payload: SwapSubmitPayload) => {
    const target = swapRequestTargetUser || currentUser;
    const isAdminAction = !!swapRequestTargetUser;
    if (!target) return;

    const restDate = new Date(`${payload.restDate}T00:00:00`);
    const workDate = pairedSunday(restDate);

    // Đơn chạm cả hai tháng khi Thứ 7 là ngày cuối tháng → kiểm tra cả hai
    if (isMonthLocked(restDate, lockedMonths) || isMonthLocked(workDate, lockedMonths)) {
      alert(LOCKED_MONTH_MSG);
      return;
    }

    // Chạy lại toàn bộ ràng buộc ở phía cha — modal có thể bị bỏ qua, và dữ liệu
    // trong state có thể đã đổi từ lúc mở modal tới lúc bấm gửi.
    const validationError = validateSwapRequest({
      userId: target.id,
      restDate: payload.restDate,
      today: format(new Date(), 'yyyy-MM-dd'),
      isAdmin: isAdminAction,
      workDays: target.workDays,
      holidays,
      existingSwaps: swapRequests,
      leaveRequests
    });
    if (validationError) {
      alert(validationError);
      return;
    }

    const status: RequestStatus = isAdminAction ? 'APPROVED' : 'PENDING';
    // Không có ô lý do trên form: đổi ngày nghỉ là do công ty xếp lịch
    const row = toSwapRow(target.id, restDate, SWAP_DEFAULT_REASON, status);

    setIsSwapModalOpen(false);
    setSwapRequestTargetUser(null);
    setSwapInitialRestDate(null);

    // Không optimistic: insert rồi lấy dòng thật về, tránh hiện hai đơn khi
    // realtime báo về cùng dòng vừa tạo.
    const { data, error } = await supabase.from('requests').insert(row).select();
    if (error) {
      console.error('Error inserting swap request:', error);
      const isDup = (error as any).code === '23505';
      alert(isDup
        ? '⚠️ Tuần này đã có đơn đổi ngày nghỉ còn hiệu lực (đã duyệt hoặc chờ duyệt). Mỗi tuần chỉ đổi được một lần.'
        : '⚠️ Không lưu được đơn đổi ngày nghỉ.\n\nNếu lỗi nhắc tới cột swap_work_date hoặc ràng buộc type thì cần chạy file add_swap_request_type.sql trên Supabase trước.');
      return;
    }
    if (!data || data.length === 0) {
      // RLS chặn im lặng: insert không báo lỗi nhưng không trả dòng nào.
      alert('⚠️ Đơn không được lưu (quyền truy cập từ chối). Vui lòng báo Admin kiểm tra quyền trên bảng requests, hoặc chạy add_swap_request_type.sql.');
      return;
    }

    const created: SwapRequest[] = data.map((r: any) => mapSwapRow(r, employees));
    setSwapRequests(prev => {
      const ids = new Set(prev.map(s => s.id));
      return [...prev, ...created.filter(s => !ids.has(s.id))];
    });

    const moTa = describeSwap(created[0]);
    if (isAdminAction) {
      triggerNotification('Đã tạo đơn đổi ngày nghỉ', `Đã tạo và duyệt cho ${target.name}: ${moTa}.`);
      sendPushToUser(target.id, '🔁 Đơn đổi ngày nghỉ', `Admin đã tạo và duyệt đơn đổi ngày nghỉ cho bạn: ${moTa}.`);
    } else {
      triggerNotification('Đã gửi đơn', `Đã gửi đơn đổi ngày nghỉ: ${moTa}.`);
      sendPushToManagers('🔁 Đơn đổi ngày nghỉ mới', `${target.name} xin ${moTa.charAt(0).toLowerCase()}${moTa.slice(1)}.`);
    }
  };

  const handleUpdateSwapStatus = async (id: string, status: RequestStatus, reason?: string) => {
    const req = swapRequests.find(r => r.id === id);
    if (!req) return;

    // Guard: tháng đã chốt lương — kiểm tra cả tháng của T7 lẫn tháng của CN
    if (isMonthLocked(req.restDate, lockedMonths) || isMonthLocked(req.workDate, lockedMonths)) {
      alert(LOCKED_MONTH_MSG);
      return;
    }

    // Duyệt thì kiểm tra lại toàn bộ luật: ngày lễ mới thêm hay đơn nghỉ mới duyệt
    // trong lúc đơn này chờ đều có thể làm nó không còn hợp lệ.
    if (status === 'APPROVED' && req.status !== 'APPROVED') {
      const err = validateSwapRequest({
        userId: req.userId,
        restDate: format(req.restDate, 'yyyy-MM-dd'),
        today: format(new Date(), 'yyyy-MM-dd'),
        isAdmin: true,
        workDays: employees.find(e => e.id === req.userId)?.workDays,
        holidays,
        existingSwaps: swapRequests,
        leaveRequests,
        excludeId: id
      });
      if (err) {
        alert(`🚫 KHÔNG THỂ DUYỆT ĐƠN NÀY!\n\n${err}`);
        return;
      }
    }

    const oldStatus = req.status;
    const oldReason = req.rejectionReason ?? null;
    setSwapRequests(prev => prev.map(r => r.id === id ? { ...r, status, rejectionReason: reason || null } : r));

    try {
      const row = await updateRequestStatus(supabase, id, status, reason, 'SWAP');
      setSwapRequests(prev => prev.map(r => r.id === id ? { ...r, processedAt: row.processed_at ? new Date(row.processed_at) : undefined } : r));
    } catch (error: any) {
      setSwapRequests(prev => prev.map(r => r.id === id ? { ...r, status: oldStatus, rejectionReason: oldReason } : r));
      alert(error?.code === '23505'
        ? '⚠️ Không đổi được trạng thái: tuần này đã có đơn đổi ngày nghỉ khác còn hiệu lực.'
        : `⚠️ ${requestStatusErrorMessage(error)}`);
      return;
    }

    if (status !== 'PENDING') {
      const label = status === 'APPROVED' ? '✅ Đã duyệt' : '❌ Bị từ chối';
      const body = status === 'REJECTED' && reason
        ? `Lý do: ${reason}`
        : `Đơn đổi ngày nghỉ (${describeSwapShort(req)}) của bạn đã được ${status === 'APPROVED' ? 'duyệt' : 'từ chối'}.`;
      sendPushToUser(req.userId, `${label} đơn đổi ngày nghỉ`, body);
    }
  };

  // === ĐỔI THÔNG TIN CÁ NHÂN (nhân viên đề nghị, Admin duyệt) ===

  /** Chênh lệch thưởng sinh nhật theo từng tháng CHƯA chốt lương khi đổi ngày sinh. */
  const birthdayBonusDiffs = (emp: UserProfile, oldDob: string | null, newDob: string | null) => {
    const year = new Date().getFullYear();
    const out: { m: Date; cu: number; moi: number }[] = [];
    for (let i = 0; i < 12; i++) {
      const m = new Date(year, i, 1);
      if (isMonthLocked(m, lockedMonths)) continue;
      const cu = getVirtualBirthdayBonus({ ...emp, dateOfBirth: oldDob }, m)?.amount ?? 0;
      const moi = getVirtualBirthdayBonus({ ...emp, dateOfBirth: newDob }, m)?.amount ?? 0;
      if (cu !== moi) out.push({ m, cu, moi });
    }
    return out;
  };

  const handleSubmitProfileRequest = async (changes: ProfileChangeSet, reason: string): Promise<boolean> => {
    if (!currentUser) return false;
    const today = format(new Date(), 'yyyy-MM-dd');

    // Chạy lại toàn bộ ràng buộc ở phía cha — modal có thể bị bỏ qua, và dữ liệu
    // trong state có thể đã đổi từ lúc mở modal tới lúc bấm gửi.
    const validationError = validateProfileRequest({
      userId: currentUser.id, changes, today,
      contractDate: currentUser.contractDate, existingRequests: profileRequests
    });
    if (validationError) {
      alert(validationError);
      removeAvatarPath(changes.avatar?.newPath); // ảnh đã tải lên mà đơn không gửi được
      return false;
    }

    const { data, error } = await supabase
      .from('requests')
      .insert(toProfileRow(currentUser.id, changes, reason, 'PENDING', today))
      .select();
    if (error) {
      console.error('Error inserting profile request:', error);
      removeAvatarPath(changes.avatar?.newPath);
      alert((error as any).code === '23505'
        ? '⚠️ Bạn đang có một đề nghị chờ duyệt. Chờ Admin xử lý hoặc huỷ đơn cũ rồi gửi lại.'
        : '⚠️ Không gửi được đề nghị.\n\nNếu lỗi nhắc tới cột profile_changes hoặc ràng buộc type thì cần chạy file add_profile_request_type.sql trên Supabase trước.');
      return false;
    }
    if (!data || data.length === 0) {
      // RLS chặn im lặng: insert không báo lỗi nhưng không trả dòng nào.
      removeAvatarPath(changes.avatar?.newPath);
      alert('⚠️ Đề nghị không được lưu (quyền truy cập từ chối). Vui lòng báo Admin kiểm tra quyền trên bảng requests.');
      return false;
    }

    const created: ProfileChangeRequest[] = data.map((r: any) => mapProfileRow(r, employees));
    setProfileRequests(prev => {
      const ids = new Set(prev.map(s => s.id));
      return [...prev, ...created.filter(s => !ids.has(s.id))];
    });
    const noiDung = describeProfileChangesShort(changes);
    triggerNotification('Đã gửi đề nghị', `Đã gửi đề nghị sửa: ${noiDung}.`);
    sendPushToManagers('👤 Đề nghị sửa thông tin cá nhân', `${currentUser.name} đề nghị sửa: ${noiDung}.`);
    return true;
  };

  /** Nhân viên tự huỷ đơn PROFILE đang chờ của mình (policy DELETE bó hẹp đúng ca này). */
  const handleCancelProfileRequest = async (id: string) => {
    const req = profileRequests.find(r => r.id === id);
    if (!req || req.status !== 'PENDING' || req.userId !== currentUser?.id) return;
    if (!window.confirm(`Huỷ đề nghị sửa thông tin (${describeProfileChangesShort(req.changes)})?`)) return;

    setProfileRequests(prev => prev.filter(r => r.id !== id));
    const { data, error } = await supabase.from('requests').delete().eq('id', id).select();
    if (error || !data || data.length === 0) {
      setProfileRequests(prev => [...prev, req]);
      alert('⚠️ Không huỷ được đề nghị.\n\nCần chạy add_profile_request_type.sql (bước 6, quyền tự huỷ đơn chờ duyệt) trên Supabase.');
      return;
    }
    removeAvatarPath(req.changes.avatar?.newPath);
    triggerNotification('Đã huỷ', 'Đã huỷ đề nghị sửa thông tin.');
  };

  const handleUpdateProfileStatus = async (id: string, status: RequestStatus, reason?: string) => {
    const req = profileRequests.find(r => r.id === id);
    if (!req) return;
    const emp = employees.find(e => e.id === req.userId);
    let daGhiHoSo = false; // để thông báo lỗi nói đúng: hồ sơ đã đổi hay chưa

    // DUYỆT: ghi profiles TRƯỚC, đóng đơn SAU. Ghi hỏng thì đơn vẫn PENDING,
    // Admin thấy lỗi và bấm lại được — không mất gì. Thứ tự ngược lại thì đơn
    // "đã duyệt" mà hồ sơ không đổi, và không ai biết là hỏng.
    if (status === 'APPROVED' && req.status !== 'APPROVED') {
      if (!emp) { alert('Nhân viên không còn trong hệ thống.'); return; }
      const { patch, skipped } = applyProfileChanges(emp, req.changes);

      // Đổi ngày sinh → tính THẬT chênh lệch thưởng sinh nhật các tháng chưa chốt
      if (req.changes.dateOfBirth && !skipped.includes('dateOfBirth')) {
        const diffs = birthdayBonusDiffs(emp, req.changes.dateOfBirth.old, req.changes.dateOfBirth.new);
        if (diffs.length > 0) {
          const vnd = (n: number) => `${n.toLocaleString('vi-VN')}đ`;
          const lines = diffs.map(d => `  • ${format(d.m, 'MM/yyyy')}: ${vnd(d.cu)} → ${vnd(d.moi)}`).join('\n');
          const ok = window.confirm(
            `⚠️ ĐỔI NGÀY SINH SẼ LÀM ĐỔI TIỀN THƯỞNG!\n\n${emp.name}: ${formatVNDate(req.changes.dateOfBirth.old) || 'chưa có'} → ${formatVNDate(req.changes.dateOfBirth.new) || 'chưa có'}\n\n` +
            `Các tháng CHƯA chốt lương bị ảnh hưởng:\n${lines}\n\n` +
            `Tháng đã chốt lương không đổi (tiền đã được đóng băng trong bảng lương).\n\nVẫn duyệt?`
          );
          if (!ok) return;
        }
      }

      if (Object.keys(patch).length > 0) {
        const { data, error } = await supabase.from('profiles').update(patchToColumns(patch)).eq('id', req.userId).select();
        if (error) {
          alert((error as any).code === '23505'
            ? `⚠️ Số điện thoại ${req.changes.phone?.new || ''} đã thuộc về nhân viên khác. Kiểm tra lại trước khi duyệt.`
            : `⚠️ Không áp dụng được thay đổi vào hồ sơ.\n\n${error.message}`);
          return;
        }
        if (!data || data.length === 0) {
          alert('⚠️ Không áp dụng được thay đổi (quyền truy cập từ chối). Chỉ Admin mới sửa được hồ sơ.');
          return;
        }
        daGhiHoSo = true;
        setEmployees(prev => prev.map(e => e.id === req.userId ? { ...e, ...patch } : e));
        if (currentUser?.id === req.userId) setCurrentUser(prev => prev ? { ...prev, ...patch } : prev);
      }
    }

    // HOÀN TÁC đơn đã duyệt: trả lại giá trị cũ, CHỈ với trường chưa bị sửa tiếp
    if (status === 'PENDING' && req.status === 'APPROVED') {
      if (!emp) { alert('Nhân viên không còn trong hệ thống.'); return; }
      const { patch, skipped } = revertProfileChanges(emp, req.changes);
      const lines = (Object.keys(patch) as ProfileField[]).map(f =>
        f === 'avatar'
          ? `  • ${PROFILE_FIELD_LABEL[f]}: ảnh mới → ảnh cũ`
          : `  • ${PROFILE_FIELD_LABEL[f]}: ${req.changes[f]?.new ?? 'Chưa có'} → ${req.changes[f]?.old ?? 'Chưa có'}`
      );
      const skippedLines = skipped.map(f => `  • ${PROFILE_FIELD_LABEL[f]} — đã bị sửa tiếp sau khi duyệt, giữ giá trị hiện tại`);
      const ok = window.confirm(
        `HOÀN TÁC ĐƠN ĐỔI THÔNG TIN?\n\nHồ sơ của ${emp.name} sẽ được trả về:\n${lines.length ? lines.join('\n') : '  (không có gì để trả)'}` +
        (skippedLines.length ? `\n\nKHÔNG hoàn tác được:\n${skippedLines.join('\n')}` : '') +
        `\n\nĐơn sẽ quay về trạng thái "Chờ duyệt".`
      );
      if (!ok) return;
      if (Object.keys(patch).length > 0) {
        const { data, error } = await supabase.from('profiles').update(patchToColumns(patch)).eq('id', req.userId).select();
        if (error || !data || data.length === 0) {
          alert(`⚠️ Không hoàn tác được hồ sơ.\n\n${error?.message || 'Quyền truy cập từ chối.'}`);
          return;
        }
        setEmployees(prev => prev.map(e => e.id === req.userId ? { ...e, ...patch } : e));
        if (currentUser?.id === req.userId) setCurrentUser(prev => prev ? { ...prev, ...patch } : prev);
      }
    }

    const oldStatus = req.status;
    const oldReason = req.rejectionReason ?? null;
    setProfileRequests(prev => prev.map(r => r.id === id ? { ...r, status, rejectionReason: reason || null } : r));

    try {
      const row = await updateRequestStatus(supabase, id, status, reason, 'PROFILE');
      setProfileRequests(prev => prev.map(r => r.id === id ? { ...r, processedAt: row.processed_at ? new Date(row.processed_at) : undefined } : r));
    } catch (error: any) {
      setProfileRequests(prev => prev.map(r => r.id === id ? { ...r, status: oldStatus, rejectionReason: oldReason } : r));
      // Phải hiện LỖI GỐC: bản trước giấu error.message nên không ai biết vì sao
      // đơn không đóng được (thực tế là CSDL thiếu cột processed_at).
      const chiTiet = requestStatusErrorMessage(error);
      alert(status === 'APPROVED'
        ? `⚠️ ${daGhiHoSo ? 'Đã áp dụng thay đổi vào hồ sơ nhưng ' : ''}CHƯA đóng được đơn.\n\n${chiTiet}\n\nXử lý xong bấm Duyệt lần nữa — bước áp dụng tự bỏ qua trường nào giá trị đã trùng.`
        : `⚠️ ${chiTiet}`);
      return;
    }

    // Dọn ảnh trên Storage: từ chối thì xoá ảnh chờ; duyệt thì dọn ảnh chờ khác (nếu có)
    if (status === 'REJECTED') removeAvatarPath(req.changes.avatar?.newPath);
    if (status === 'APPROVED' && req.changes.avatar?.newPath) removePendingAvatars(req.userId, req.changes.avatar.newPath);

    if (status !== 'PENDING') {
      const label = status === 'APPROVED' ? '✅ Đã duyệt' : '❌ Bị từ chối';
      const body = status === 'REJECTED' && reason
        ? `Lý do: ${reason}`
        : `Đề nghị sửa thông tin (${describeProfileChangesShort(req.changes)}) của bạn đã được ${status === 'APPROVED' ? 'duyệt' : 'từ chối'}.`;
      sendPushToUser(req.userId, `${label} đề nghị sửa thông tin`, body);
    }
  };

  const handleAddEmployee = async (emp: UserProfile) => {
    // 1. Optimistic Update
    setEmployees([...employees, emp]);

    // 2. Persist to DB
    try {
      const payload = {
        id: emp.id, // Crypto UUID from form
        name: emp.name,
        role: emp.role,
        avatar: emp.avatar,
        email: emp.email,
        phone: emp.phone || null,
        weekend_group: emp.weekendGroup || null,
        base_salary: emp.baseSalary,
        allowance: emp.allowance,
        work_days: emp.workDays,
        insurance_salary: emp.insuranceSalary,
        contract_type: emp.contractType,
        contract_date: emp.contractDate,
        official_contract_date: emp.officialContractDate || null,
        employee_code: emp.employeeCode,
        status: emp.status,
        date_of_birth: emp.dateOfBirth,
        // Hai trường này trước đây chỉ có ở payload UPDATE, nên NV tạo mới bị
        // mất dữ liệu nếu Admin nhập ngay từ form thêm mới
        used_leave_legacy: emp.usedLeaveLegacy || 0,
        resignation_date: emp.resignationDate || null
      };

      const { error } = await supabase.from('profiles').insert(payload);

      if (error) {
        console.error("Add employee error:", error);
        alert("Lỗi khi lưu nhân viên mới: " + error.message);
        // Rollback optimistic update
        setEmployees(prev => prev.filter(e => e.id !== emp.id));
      }
    } catch (err: any) {
      console.error("System error adding employee:", err);
      alert("Lỗi hệ thống: " + err.message);
    }
  };

  const handleEditEmployee = async (emp: UserProfile) => {
    // 1. Optimistic Update
    // 1. Optimistic Update
    setEmployees(prev => prev.map(e => e.id === emp.id ? emp : e));

    // Sync Current User if they are editing themselves
    if (currentUser && currentUser.id === emp.id) {
      setCurrentUser(emp);
    }

    // 2. Send to Supabase
    try {
      const payload = {
        name: emp.name,
        role: emp.role,
        avatar: emp.avatar,
        email: emp.email,
        phone: emp.phone || null,
        weekend_group: emp.weekendGroup || null,
        // password: emp.password, // Don't save password to profile plain text unless requested
        base_salary: emp.baseSalary,
        allowance: emp.allowance,
        work_days: emp.workDays,
        insurance_salary: emp.insuranceSalary,
        contract_type: emp.contractType,
        contract_date: emp.contractDate,
        official_contract_date: emp.officialContractDate || null,

        employee_code: emp.employeeCode, // Save to DB
        status: emp.status, // Fix: Save Status to DB
        date_of_birth: emp.dateOfBirth, // Save DOB
        used_leave_legacy: emp.usedLeaveLegacy, // Save Legacy Leave
        resignation_date: emp.resignationDate || null // Save Resignation Date
      };

      const { error } = await supabase
        .from('profiles')
        .update(payload)
        .eq('id', emp.id);

      if (error) {
        console.error("Error updating profile:", error);
        alert("Lỗi lưu thông tin nhân viên: " + error.message);
        // Rollback?
      } else {
        // Success
      }
    } catch (err: any) {
      alert("Lỗi hệ thống: " + err.message);
    }
  };

  const handleSalaryChange = async (data: SalaryChangeInput): Promise<boolean> => {
    if (!viewingEmployee) return false;
    const target = viewingEmployee;

    // Guard: Tháng đã chốt lương
    if (isMonthLocked(new Date(data.effectiveDate), lockedMonths)) {
      alert(LOCKED_MONTH_MSG);
      return false;
    }

    try {
      const { change: saved, profileSalary, profileSyncError } = await saveSalaryChange(supabase, target.id, data);
      // Chỉ hiện dữ liệu sau khi máy chủ xác nhận, dùng đúng ID để sửa/xoá tiếp.
      setSalaryChanges(prev => {
        const others = prev.filter(c => c.id !== saved.id && !(c.userId === saved.userId && c.effectiveDate === saved.effectiveDate));
        return [...others, saved];
      });

      if (profileSalary) {
        setEmployees(prev => prev.map(e => e.id === target.id ? { ...e, ...profileSalary } : e));
        setCurrentUser(prev => prev?.id === target.id ? { ...prev, ...profileSalary } : prev);
        setViewingEmployee(prev => prev?.id === target.id ? { ...prev, ...profileSalary } : prev);
      }
      if (profileSyncError) {
        alert(`Đã lưu lịch sử lương cho ${target.name}, nhưng chưa cập nhật được mức lương trong hồ sơ: ${profileSyncError}\nVui lòng thử lưu lại cùng ngày áp dụng để đồng bộ.`);
        return false;
      }
      if (profileSalary) {
        triggerNotification('Đã cập nhật lương', `Đã lưu lịch sử và đồng bộ mức lương đang áp dụng cho ${target.name}.`);
      } else {
        triggerNotification('Đã lên lịch tăng lương', `Lương mới sẽ áp dụng từ ngày ${format(new Date(data.effectiveDate), 'dd/MM/yyyy')}`);
      }
      return true;
    } catch (err: any) {
      console.error("Error saving salary change:", err);
      alert(salarySaveErrorMessage(err));
      return false;
    }
  };

  const handleDeleteSalaryChange = async (id: string, userId: string) => {
    if (!window.confirm("Bạn có chắc chắn muốn xóa mốc lịch sử lương này không?")) return;

    try {
      // Optimistic Update
      setSalaryChanges(prev => prev.filter(c => c.id !== id));

      // DB Delete
      const { data, error } = await supabase.from('salary_changes').delete().eq('id', id).select();
      if (error) throw error;

      // RLS chặn im lặng: không báo lỗi nhưng cũng không xoá dòng nào. Phải bắt ca này,
      // nếu không Admin thấy báo đã xoá mà tải lại là mốc lương quay về y nguyên.
      if (!data || data.length === 0) {
        alert('⚠️ KHÔNG XOÁ ĐƯỢC MỐC LỊCH SỬ LƯƠNG.\n\nCơ sở dữ liệu từ chối quyền xoá (RLS).\nCần chạy file add_delete_salary_change_policy.sql trên Supabase → SQL Editor, rồi thử lại.');
        fetchAllData();
        return;
      }

      triggerNotification('Đã xóa', 'Đã xóa bản ghi lịch sử lương.');

      // Note: If the deleted record was the "current" one, the profile data in DB might be out of sync until next update.
      // Ideally we should re-calculate effective salary here, but letting user manage it is acceptable for this hotfix.

    } catch (err: any) {
      alert("Lỗi xóa: " + err.message);
      // Revert optimistic? 
      fetchAllData();
    }
  };

  const handleDeleteEmployee = async (id: string) => {

    // 1. Optimistic Update
    setEmployees(employees.map(e => e.id === id ? { ...e, status: 'LOCKED' } : e));
    // 2. Persist
    await supabase.from('profiles').update({ status: 'LOCKED' }).eq('id', id);
    alert("Đã khóa tài khoản nhân viên (Soft Delete). Bạn có thể khôi phục ở mục 'Tài khoản đang khóa'.");
  };

  const handleRestoreEmployee = async (id: string) => {
    // 1. Optimistic Update
    setEmployees(employees.map(e => e.id === id ? { ...e, status: 'ACTIVE' } : e));
    // 2. Persist
    await supabase.from('profiles').update({ status: 'ACTIVE' }).eq('id', id);
    alert("Đã khôi phục tài khoản nhân viên thành công.");
  };

  const handlePermanentDeleteEmployee = async (id: string) => {
    if (!window.confirm("CẢNH BÁO CAO ĐỘ:\nHành động này sẽ xóa VĨNH VIỄN toàn bộ dữ liệu lịch sử chấm công, lương thưởng của nhân viên này.\n\nDữ liệu sẽ KHÔNG THỂ khôi phục được.\nBạn có chắc chắn muốn tiếp tục?")) {
      return;
    }

    // 1. Optimistic Update
    setEmployees(employees.filter(e => e.id !== id));

    // 2. Persist
    const { error } = await supabase.from('profiles').delete().eq('id', id);

    if (error) {
      console.error("Delete failed:", error);
      alert("Xóa thất bại (Có thể do ràng buộc dữ liệu): " + error.message);
      fetchAllData(); // Re-sync
    } else {
      alert("Đã hủy hồ sơ nhân viên vĩnh viễn.");
    }
  };

  const handleViewEmployee = (emp: UserProfile) => {
    setViewingEmployee(emp);
  };

  const handleBackFromView = () => {
    setViewingEmployee(null);
  };

  const processAttendance = async (type: AttendanceType, note?: string): Promise<boolean> => {
    if (!currentUser) return false;
    if (isProcessingAttendance) return false; // Prevent double-tap
    setIsProcessingAttendance(true);

    const isValidDistance = distance !== null && distance <= companyConfig.allowedRadiusMeters;
    const isValidIp = currentIp === companyConfig.allowedIpPrefix || (companyConfig.allowedIpPrefix && currentIp.startsWith(companyConfig.allowedIpPrefix));
    const isValid = isValidDistance || isValidIp;

    const newLogPayload = {
      user_id: currentUser.id,
      type,
      timestamp: new Date().toISOString(),
      location_lat: currentLocation?.latitude ?? null,
      location_lng: currentLocation?.longitude ?? null,
      ip: currentIp,
      is_valid_location: isValid,
      note: note
    };

    // Optimistic UI Update
    const tempId = 'temp-' + Date.now().toString();
    const newLog: AttendanceLog = {
      id: tempId,
      userId: currentUser.id,
      type,
      timestamp: new Date(),
      location: {
        lat: currentLocation?.latitude || 0,
        lng: currentLocation?.longitude || 0
      },
      ip: currentIp,
      isValidLocation: isValid,
      note: note
    };
    setLogs(prev => [newLog, ...prev]);

    // Send to Supabase
    try {
      console.log("Attempting to insert log:", newLogPayload);
      const { data, error } = await supabase.from('attendance_logs').insert([newLogPayload]).select();

      if (error) {
        console.error("Failed to save log:", error);
        alert(`Lỗi lưu chấm công (DEBUG):\nMã lỗi: ${error.code}\nChi tiết: ${error.message}\nHint: ${error.hint || 'N/A'}`);
        // Rollback optimistic update
        setLogs(prev => prev.filter(l => l.id !== tempId));
        setIsProcessingAttendance(false);
        return false;
      }

      // Check for RLS silent failure (insert returns success but no data)
      if (!data || data.length === 0) {
        console.error("RLS silent failure: insert returned no data", data);
        alert("⚠️ CHẤM CÔNG THẤT BẠI!\n\nHệ thống không ghi nhận được log.\nVui lòng liên hệ Admin để kiểm tra quyền truy cập database.");
        setLogs(prev => prev.filter(l => l.id !== tempId));
        setIsProcessingAttendance(false);
        return false;
      }

      console.log("INSERT SUCCESS. Saved Data:", data);

      // Replace temp ID with real DB ID
      if (data[0]?.id) {
        setLogs(prev => prev.map(l => l.id === tempId ? { ...l, id: data[0].id.toString() } : l));
      }

      // Show Success Notification based on Type
      const msg = type.includes('IN') ? "Đã vào ca thành công!" : (type.includes('OUT') ? "Đã ra ca thành công!" : "Chấm công thành công!");
      setSuccessMsg(msg);
      setIsSuccessModalOpen(true);

      // Auto-close after 3 seconds
      setTimeout(() => setIsSuccessModalOpen(false), 3000);

      setIsProcessingAttendance(false);
      return true;
    } catch (err: any) {
      console.error("System Exception:", err);
      alert("Lỗi hệ thống (Exception): " + (err.message || JSON.stringify(err)));
      setLogs(prev => prev.filter(l => l.id !== tempId));
      setIsProcessingAttendance(false);
      return false;
    }

  };

  const handleAddHoliday = async (startDate: string, endDate: string, name: string, duration: 'FULL' | 'MORNING' | 'AFTERNOON') => {
    const start = new Date(startDate);
    const end = new Date(endDate);

    // Generate each day
    const days = eachDayOfInterval({ start, end });

    // Prepare payload
    const payload = days.map(d => ({
      date: format(d, 'yyyy-MM-dd'),
      name: name,
      duration: duration // Add duration to payload
    }));

    // Optimistic Update
    const tempHolidays: Holiday[] = payload.map(p => ({
      id: crypto.randomUUID(),
      date: new Date(p.date),
      name: p.name,
      duration: duration // Add duration to local state
    }));
    setHolidays(prev => [...prev, ...tempHolidays]);

    // Persist
    const { error } = await supabase.from('holidays').insert(payload);

    if (error) {
      console.error("Add holiday error:", error);
      alert("Lỗi khi lưu ngày lễ: " + error.message);
      fetchAllData(); // Revert
    } else {
      // Re-fetch to get real IDs
      const { data } = await supabase.from('holidays').select('*');
      if (data) {
        setHolidays(data.map((h: any) => ({
          id: h.id,
          date: new Date(h.date),
          name: h.name,
          duration: h.duration // Fetch duration from DB
        })));
      }
    }
  };

  const handleDeleteHoliday = async (id: string) => {
    // Optimistic
    setHolidays(prev => prev.filter(h => h.id !== id));

    // Persist
    const { error } = await supabase.from('holidays').delete().eq('id', id);
    if (error) {
      alert("Lỗi khi xóa ngày lễ: " + error.message);
      fetchAllData();
    }
  };

  const handleGenerateReport = async () => {
    if (!currentUser) return;
    setIsGeneratingReport(true);
    const report = await generateAttendanceReport(logs, currentUser.name);
    setAiReport(report);
    setIsGeneratingReport(false);
  };

  // Salary Report Calculation (Current User)
  const salaryReport = useMemo(() => {
    if (activeTab === 'salary' && currentUser) {
      return calculateMonthlySalary(
        currentSalaryMonth,
        myLogs,
        myOtRequests,
        myLateRequests,
        myAdvanceRequests,
        myBonuses,
        currentUser,
        myOverrides,
        holidays,
        salaryChanges,
        myLeaveRequests,
        mySwapRequests
      );
    }
    return null;
  }, [activeTab, myLogs, myOtRequests, myLateRequests, myAdvanceRequests, myBonuses, currentSalaryMonth, currentUser, holidays, myOverrides, salaryChanges, myLeaveRequests, mySwapRequests]);

  // Check Auth Loading
  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-brand-600"></div>
      </div>
    );
  }

  // PASSWORD RESET SCREEN
  if (showResetPassword) {
    const handleResetSubmit = async () => {
      setResetError('');
      if (!resetNewPassword || !resetConfirmPassword) {
        setResetError('Vui lòng nhập đầy đủ mật khẩu.');
        return;
      }
      if (resetNewPassword.length < 6) {
        setResetError('Mật khẩu phải có ít nhất 6 ký tự.');
        return;
      }
      if (resetNewPassword !== resetConfirmPassword) {
        setResetError('Mật khẩu xác nhận không khớp.');
        return;
      }
      try {
        const { error } = await supabase.auth.updateUser({ password: resetNewPassword });
        if (error) throw error;
        setResetSuccess(true);
        setTimeout(async () => {
          await supabase.auth.signOut();
          setShowResetPassword(false);
          setResetSuccess(false);
          setResetNewPassword('');
          setResetConfirmPassword('');
          setCurrentUser(null);
        }, 2000);
      } catch (err: any) {
        setResetError(err.message || 'Đặt lại mật khẩu thất bại.');
      }
    };

    return (
      <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center p-4">
        <div className="bg-white p-8 rounded-2xl shadow-xl max-w-sm w-full text-center">
          <div className="mx-auto w-16 h-16 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center mb-4">
            <Lock size={32} />
          </div>
          <h2 className="text-xl font-bold text-gray-800 mb-2">Đặt lại mật khẩu</h2>
          <p className="text-sm text-gray-500 mb-6">Nhập mật khẩu mới cho tài khoản của bạn</p>

          {resetSuccess ? (
            <div className="bg-green-50 text-green-700 p-4 rounded-xl text-sm font-medium">
              ✅ Đổi mật khẩu thành công! Đang chuyển về trang đăng nhập...
            </div>
          ) : (
            <>
              {resetError && (
                <div className="bg-red-50 text-red-600 p-3 rounded-xl text-sm mb-4">{resetError}</div>
              )}
              <div className="space-y-4 text-left">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Mật khẩu mới</label>
                  <input
                    type="password"
                    value={resetNewPassword}
                    onChange={(e) => setResetNewPassword(e.target.value)}
                    placeholder="Nhập mật khẩu mới (tối thiểu 6 ký tự)"
                    className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Xác nhận mật khẩu</label>
                  <input
                    type="password"
                    value={resetConfirmPassword}
                    onChange={(e) => setResetConfirmPassword(e.target.value)}
                    placeholder="Nhập lại mật khẩu mới"
                    className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                  />
                </div>
                <button
                  onClick={handleResetSubmit}
                  className="w-full py-3 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl transition-colors active:scale-95"
                >
                  Xác nhận đổi mật khẩu
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    );
  }

  // If not logged in, show Auth Screen
  if (!currentUser) {
    return (
      <AuthScreen
        employees={employees}
        onLogin={handleLogin}
        onRegister={handleRegister}
      />
    );
  }

  // NEW: Block Pending Users
  if (currentUser.status === 'PENDING') {
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center p-4">
        <div className="bg-white p-8 rounded-2xl shadow-xl max-w-sm w-full text-center">
          <div className="mx-auto w-16 h-16 bg-orange-100 text-orange-600 rounded-full flex items-center justify-center mb-4">
            <Lock size={32} />
          </div>
          <h2 className="text-xl font-bold text-gray-800 mb-2">Tài khoản chờ duyệt</h2>
          <p className="text-sm text-gray-500 mb-6 leading-relaxed">
            Xin chào <b className="text-gray-900">{currentUser.name}</b>,<br />
            Tài khoản của bạn đang chờ Quản lý phê duyệt.<br />
            Vui lòng liên hệ Admin để được kích hoạt.
          </p>
          <button
            onClick={handleLogout}
            className="w-full py-3 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold rounded-xl transition-colors active:scale-95"
          >
            Đăng xuất
          </button>
        </div>
      </div>
    );
  }

  const isAdmin = currentUser.role === 'Admin';

  const isAtCompany = distance !== null && distance <= companyConfig.allowedRadiusMeters;

  const pendingCount =
    otRequests.filter(r => r.status === 'PENDING').length +
    lateRequests.filter(r => r.status === 'PENDING').length +
    advanceRequests.filter(r => r.status === 'PENDING').length +
    leaveRequests.filter(r => r.status === 'PENDING').length +
    swapRequests.filter(r => r.status === 'PENDING').length +
    profileRequests.filter(r => r.status === 'PENDING').length;

  // Danh sách tab dùng chung: thanh dưới (điện thoại) và thanh bên trái (máy tính, từ lg)
  type TabKey = typeof activeTab;
  // desktopOnly: chỉ có trên thanh bên máy tính (thanh dưới điện thoại không đủ chỗ)
  const navItems: { key: TabKey; label: string; icon: React.ElementType; badge?: number; desktopOnly?: boolean }[] = [
    ...(isAdmin ? [{ key: 'overview' as TabKey, label: 'Tổng quan', icon: LayoutDashboard, desktopOnly: true }] : []),
    { key: 'today', label: 'Chấm công', icon: Home },
    { key: 'history', label: 'Lịch sử', icon: CalendarDays },
    { key: 'calendar', label: 'Lịch', icon: Calendar },
    ...(isAdmin
      ? [
        { key: 'requests' as TabKey, label: 'Duyệt đơn', icon: FileCheck, badge: pendingCount },
        { key: 'hr' as TabKey, label: 'Nhân sự', icon: Users },
        { key: 'payroll' as TabKey, label: 'Tác vụ', icon: Briefcase },
      ]
      : []),
    { key: 'salary', label: 'Lương', icon: DollarSign },
  ];
  const handleNavClick = (key: TabKey) => {
    setActiveTab(key);
    if (key === 'requests') void fetchAllData();
  };

  return (
    <div className="min-h-screen bg-gray-50 font-sans text-gray-900 flex justify-center lg:justify-start">

      {/* Thanh điều hướng bên trái — chỉ hiện trên máy tính (lg ≥ 1024px) */}
      <aside className="hidden lg:flex w-60 xl:w-64 shrink-0 h-screen sticky top-0 flex-col bg-white border-r border-gray-200 z-30">
        <div className="px-5 py-6 border-b border-gray-100 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 text-white flex items-center justify-center shadow-md">
            <CalendarDays size={22} />
          </div>
          <div className="min-w-0">
            <p className="font-extrabold text-gray-900 leading-tight">Chấm công P&amp;D</p>
            <p className="text-xs text-gray-400">Chấm công &amp; tính lương</p>
          </div>
        </div>
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {navItems.map(item => {
            const Icon = item.icon;
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                onClick={() => handleNavClick(item.key)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold transition-colors ${active ? 'bg-brand-50 text-brand-700' : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'}`}
              >
                <Icon size={20} strokeWidth={active ? 2.5 : 2} className={active ? 'text-brand-600' : 'text-gray-400'} />
                <span className="flex-1 text-left">{item.label}</span>
                {!!item.badge && item.badge > 0 && (
                  <span className="min-w-[22px] h-[22px] px-1.5 bg-red-500 text-white text-xs flex items-center justify-center rounded-full font-bold">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
        <div className="px-3 py-4 border-t border-gray-100">
          <button
            type="button"
            onClick={() => setIsProfileOpen(true)}
            className="w-full flex items-center gap-3 px-2 py-2 rounded-xl hover:bg-gray-50 text-left"
            title="Xem thông tin cá nhân"
          >
            <img src={currentUser.avatar} alt="User" className="w-9 h-9 rounded-full object-cover bg-gray-100 border border-gray-200" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-gray-800 truncate">{currentUser.name}</p>
              <p className="text-xs text-gray-400">{currentUser.role} · Xem hồ sơ</p>
            </div>
          </button>
        </div>
      </aside>

      {/* Khung chính: điện thoại giới hạn 448px; máy tính chiếm hết phần còn lại */}
      <div className="w-full max-w-md md:max-w-none lg:flex-1 lg:min-w-0 bg-white lg:bg-gray-50 h-screen shadow-2xl lg:shadow-none flex flex-col relative overflow-hidden">

        {/* DEBUG BANNER - TEMP */}
        {/*
        <div className="bg-black text-[10px] text-white p-1 text-center z-50 opacity-80 absolute top-0 w-full left-0 pointer-events-none">
           Role: {currentUser?.role} | Manual: {isManualMode.toString()} | AdminCheck: {(currentUser?.role === 'Admin').toString()} | IP: {currentIp}
        </div>
        */}

        {/* Header Background Pattern */}
        <div className="absolute top-0 left-0 w-full h-48 bg-gradient-to-br from-brand-600 to-brand-700 rounded-b-[40px] z-0 lg:hidden"></div>

        {/* Top Bar (User & Admin) */}
        <div className="z-20 px-6 pt-8 pb-4 flex lg:hidden items-center justify-between text-white w-full">
          {/* Bấm ảnh/tên → màn Thông tin cá nhân (không tốn chỗ trên thanh điều hướng) */}
          <button
            type="button"
            onClick={() => setIsProfileOpen(true)}
            className="flex items-center space-x-3 text-left rounded-xl px-1 -ml-1 min-w-0 hover:bg-white/10 active:scale-95 transition"
            title="Xem thông tin cá nhân"
          >
            <div className="relative shrink-0">
              <img
                src={currentUser.avatar}
                alt="User"
                className="w-12 h-12 rounded-full border-2 border-white/50 shadow-md object-cover bg-white"
              />
              {myProfileRequests.some(r => r.status === 'PENDING') && (
                <span className="absolute -top-0.5 -right-0.5 w-3 h-3 bg-red-500 rounded-full border-2 border-white" title="Có đề nghị sửa thông tin đang chờ duyệt" />
              )}
            </div>
            <div className="min-w-0">
              <p className="text-brand-100 text-xs font-medium">Xin chào, ({currentUser.role})</p>
              <h1 className="text-lg font-bold leading-tight flex items-center gap-1">
                <span className="truncate">{currentUser.name}</span>
                <ChevronRight size={14} className="text-brand-200 shrink-0" />
              </h1>
              <p className="text-[10px] text-brand-100">Xem hồ sơ</p>
            </div>
          </button>
          <div className="flex gap-2">
            {!isManualMode && (
              <button
                onClick={fetchRealLocationData}
                className="p-2 bg-white/10 rounded-full hover:bg-white/20 transition-colors backdrop-blur-sm"
              >
                <RefreshCw size={18} className={loadingLocation ? "animate-spin" : ""} />
              </button>
            )}

            {/* Admin Config Button - Only for Admin */}
            {isAdmin && (
              <button
                onClick={() => setIsAdminOpen(true)}
                className={`p-2 rounded-full hover:bg-white/20 transition-colors backdrop-blur-sm relative ${isManualMode ? 'bg-orange-500 text-white animate-pulse' : 'bg-white/10'}`}
                title="Cấu hình Admin"
              >
                <Settings size={18} />
              </button>
            )}

            <PushNotificationToggle userId={currentUser.id} />

            <button
              onClick={handleLogout}
              className="p-2 bg-white/10 rounded-full hover:bg-white/20 transition-colors backdrop-blur-sm text-red-200 hover:text-red-100"
              title="Đăng xuất"
            >
              <LogOut size={18} />
            </button>
          </div>
        </div>

        {/* Thanh tiêu đề gọn — chỉ máy tính (điện thoại dùng dải xanh phía trên) */}
        <div className="hidden lg:flex z-20 shrink-0 items-center justify-between gap-4 px-8 py-3.5 bg-white border-b border-gray-200">
          <div className="min-w-0">
            <h1 className="text-xl font-bold text-gray-900 leading-tight">
              {navItems.find(n => n.key === activeTab)?.label}
            </h1>
            <p className="text-xs text-gray-400">Xin chào, {currentUser.name}</p>
          </div>
          <div className="flex items-center gap-2">
            {isManualMode && (
              <span className="text-xs font-bold text-orange-700 bg-orange-100 border border-orange-200 px-2.5 py-1 rounded-full">Đang ở chế độ GPS tay</span>
            )}
            {!isManualMode && (
              <button
                onClick={fetchRealLocationData}
                className="p-2 rounded-full bg-gray-100 text-gray-600 hover:bg-gray-200 transition-colors"
                title="Lấy lại vị trí GPS / IP"
              >
                <RefreshCw size={18} className={loadingLocation ? 'animate-spin' : ''} />
              </button>
            )}
            {isAdmin && (
              <button
                onClick={() => setIsAdminOpen(true)}
                className={`p-2 rounded-full transition-colors ${isManualMode ? 'bg-orange-500 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}
                title="Cấu hình Admin"
              >
                <Settings size={18} />
              </button>
            )}
            <PushNotificationToggle userId={currentUser.id} variant="light" />
            <button
              onClick={handleLogout}
              className="ml-2 flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-semibold text-red-600 hover:bg-red-50 transition-colors"
              title="Đăng xuất"
            >
              <LogOut size={16} /> Đăng xuất
            </button>
          </div>
        </div>

        {/* Main Content Area */}
        <div className="z-10 flex flex-col flex-1 px-6 lg:px-8 lg:pt-6 overflow-y-auto no-scrollbar pb-24 lg:pb-10" ref={containerRef}>
          <div className="w-full lg:max-w-[1600px] lg:mx-auto">

          {activeTab === 'overview' && isAdmin && (
            <AdminDashboard
              employees={sortedEmployees}
              logs={logs}
              otRequests={otRequests}
              lateRequests={lateRequests}
              leaveRequests={leaveRequests}
              swapRequests={swapRequests}
              advanceRequests={advanceRequests}
              profileRequests={profileRequests}
              overrides={overrides}
              holidays={holidays}
              bonuses={bonuses}
              salaryChanges={salaryChanges}
              onGoToPayroll={() => handleNavClick('payroll')}
              onGoToRequests={() => handleNavClick('requests')}
              onViewEmployee={(emp) => { handleViewEmployee(emp); setActiveTab('hr'); }}
            />
          )}

          {activeTab === 'today' && (
            <div className="animate-fade-in lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-8 lg:items-start">
              {/* Cột trái (máy tính): đồng hồ + nút chấm công */}
              <div className="min-w-0">
              {/* Clock & Status Card */}
              <div className="bg-white rounded-3xl shadow-xl p-6 mb-8 border border-gray-100/50 relative overflow-hidden group">
                <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-blue-400 via-purple-500 to-pink-500"></div>

                <DigitalClock />

                {/* GPS/IP Status */}
                <div className="mt-4 pt-4 border-t border-dashed border-gray-200 grid grid-cols-2 gap-4">
                  {/* GPS Column */}
                  <div className="flex flex-col items-center justify-center text-center">
                    <div className={`flex items-center space-x-1.5 text-xs font-bold uppercase tracking-wide mb-1 ${isAtCompany ? 'text-green-600' : 'text-red-500'}`}>
                      <MapPin size={14} />
                      <span>{loadingLocation ? 'Định vị...' : (isAtCompany ? 'Hợp lệ' : 'Ngoài vùng')}</span>
                    </div>
                    {isManualMode ? (
                      <span className="text-[10px] text-gray-400">📍 Manual GPS</span>
                    ) : currentLocation && distance !== null ? (
                      <div className="flex flex-col items-center">
                        <span className={`text-[10px] ${isAtCompany ? 'text-gray-400' : 'text-red-500 font-bold'}`}>
                          {Math.round(distance)}m tới công ty
                        </span>
                        {!isAtCompany && (
                          <span className="text-[9px] text-red-400 italic mt-0.5 animate-pulse">
                            (Hãy di chuyển về công ty)
                          </span>
                        )}
                      </div>
                    ) : (
                      !loadingLocation && (
                        <button
                          onClick={fetchRealLocationData}
                          className="mt-1 flex items-center gap-1.5 text-xs font-bold text-white bg-blue-600 px-3 py-1.5 rounded-lg shadow-sm hover:bg-blue-700 transition-all active:scale-95"
                        >
                          <Navigation size={12} /> Yêu cầu GPS
                        </button>
                      )
                    )}
                  </div>

                  {/* IP Column */}
                  <div className="flex flex-col items-center justify-center text-center border-l border-gray-100">
                    {(() => {
                      const isValidIp = currentIp === companyConfig.allowedIpPrefix || currentIp.startsWith(companyConfig.allowedIpPrefix);
                      return (
                        <>
                          <div className={`flex items-center space-x-1.5 text-xs font-bold uppercase tracking-wide mb-1 ${isValidIp ? 'text-green-600' : 'text-red-500'}`}>
                            <Wifi size={14} />
                            <span>{isValidIp ? 'IP Hợp lệ' : 'Sai IP'}</span>
                          </div>
                          <span className={`text-[10px] ${isValidIp ? 'text-gray-400' : 'text-red-500 font-bold'}`}>
                            {currentIp.length > 15 ? currentIp.substring(0, 12) + '...' : currentIp}
                          </span>
                          {!isValidIp && !isManualMode && (
                            <span className="text-[9px] text-red-400 italic mt-0.5 animate-pulse">
                              (Hãy kết nối Wifi công ty)
                            </span>
                          )}
                        </>
                      );
                    })()}
                  </div>
                </div>

                {errorMsg && (
                  <div className="mt-3 flex items-center justify-between text-xs text-red-500 bg-red-50 p-2 rounded-lg border border-red-100">
                    <div className="flex items-center gap-2">
                      <AlertCircle size={14} />
                      <span>{errorMsg}</span>
                    </div>
                    <button
                      onClick={fetchRealLocationData}
                      className="text-[10px] font-bold bg-white border border-red-200 px-2 py-1 rounded shadow-sm text-red-600 active:scale-95"
                    >
                      Cấp quyền GPS
                    </button>
                  </div>
                )}
              </div>

              {/* Request Leave / Swap Rest Day Buttons */}
              <div className="flex flex-wrap justify-end gap-2 mb-4">
                <button
                  onClick={() => { setSwapRequestTargetUser(null); setSwapInitialRestDate(null); setIsSwapModalOpen(true); }}
                  className="flex items-center gap-1 text-xs font-bold bg-violet-500 text-white px-3 py-2 rounded-lg shadow hover:bg-violet-600 active:scale-95 transition-all"
                  title="Nghỉ Thứ 7, đi làm bù Chủ Nhật"
                >
                  <Repeat size={14} /> Đổi ngày nghỉ
                </button>
                <button
                  onClick={() => { setLeaveRequestTargetUser(null); setIsLeaveModalOpen(true); }}
                  className="flex items-center gap-1 text-xs font-bold bg-green-500 text-white px-3 py-2 rounded-lg shadow hover:bg-green-600 active:scale-95 transition-all"
                >
                  <Calendar size={14} /> Xin nghỉ phép
                </button>
              </div>

              {/* Grid Buttons */}
              <div className="grid grid-cols-3 gap-2 sm:gap-3 mb-8">
                <TimeButton
                  label="Tăng ca sáng"
                  icon={Sunrise}
                  colorClass="bg-purple-500 hover:bg-purple-600"
                  onClick={() => handleAttendanceClick(AttendanceType.OT_MORNING)}
                />
                <TimeButton
                  label="Vào sáng"
                  icon={LogIn}
                  colorClass="bg-emerald-500 hover:bg-emerald-600"
                  onClick={() => handleAttendanceClick(AttendanceType.IN_MORNING)}
                />
                <TimeButton
                  label="Ra sáng"
                  icon={LogOut}
                  colorClass="bg-rose-500 hover:bg-rose-600"
                  onClick={() => handleAttendanceClick(AttendanceType.OUT_MORNING)}
                />

                <TimeButton
                  label="Tăng ca chiều"
                  icon={Sunset}
                  colorClass="bg-indigo-500 hover:bg-indigo-600"
                  onClick={() => handleAttendanceClick(AttendanceType.OT_AFTERNOON)}
                />
                <TimeButton
                  label="Vào chiều"
                  icon={LogIn}
                  colorClass="bg-blue-500 hover:bg-blue-600"
                  onClick={() => handleAttendanceClick(AttendanceType.IN_AFTERNOON)}
                />
                <TimeButton
                  label="Ra chiều"
                  icon={LogOut}
                  colorClass="bg-orange-500 hover:bg-orange-600"
                  onClick={() => handleAttendanceClick(AttendanceType.OUT_AFTERNOON)}
                />
              </div>

              {/* Tăng ca ngoài công ty: khai theo khung giờ, không cần chấm công */}
              <button
                onClick={() => handleOpenDeclaredOT('HOME')}
                className="w-full mb-8 py-3 bg-teal-600 hover:bg-teal-700 text-white rounded-xl font-bold shadow-lg active:scale-95 transition-all flex items-center justify-center gap-2"
              >
                <Home size={18} />
                Tăng ca tại nhà
              </button>

              </div>

              {/* Today History — cột phải trên máy tính */}
              <div className="min-w-0 lg:bg-white lg:rounded-3xl lg:shadow-xl lg:border lg:border-gray-100/50 lg:p-6">
                {/* Chỉ log của HÔM NAY — trước đây truyền cả tháng nên khung "Lịch sử hôm nay" hiện cả ngày cũ */}
                <AttendanceHistory logs={myLogs.filter(l => isSameDay(l.timestamp, new Date()))} />
              </div>
            </div>
          )}

          {activeTab === 'history' && (
            <div className="animate-fade-in pt-4">
              <MonthlyHistory
                viewingMonth={viewingMonth}
                onPrevMonth={() => setViewingMonth(prev => new Date(prev.getFullYear(), prev.getMonth() - 1, 1))}
                onNextMonth={() => setViewingMonth(prev => new Date(prev.getFullYear(), prev.getMonth() + 1, 1))}
                currentMonthLogs={myLogs}
                otRequests={myOtRequests}
                lateRequests={myLateRequests}
                overrides={myOverrides}
                onExplainLate={handleExplainLate}
                onDeclareOT={(d) => handleOpenDeclaredOT('HOME', undefined, d)}
                holidays={holidays}
                userRole={currentUser.role}
                leaveRequests={myLeaveRequests}
                advanceRequests={myAdvanceRequests}
                swapRequests={mySwapRequests}
                onFetchMonthData={fetchMonthData}
              />
            </div>
          )}

          {/* Admin Only Tabs */}
          {activeTab === 'requests' && isAdmin && (
            <div className="animate-fade-in pt-4">
              <RequestApproval
                onRefresh={fetchAllData}
                loadError={requestLoadError}
                otRequests={otRequests}
                lateRequests={lateRequests}
                advanceRequests={advanceRequests}
                leaveRequests={leaveRequests}
                swapRequests={swapRequests}
                profileRequests={profileRequests}
                employees={employees}
                holidays={holidays}
                onUpdateOtStatus={handleUpdateOtStatus}
                onUpdateLateStatus={handleUpdateLateStatus}
                onUpdateAdvanceStatus={handleUpdateAdvanceStatus}
                onUpdateLeaveStatus={handleUpdateLeaveStatus}
                onUpdateSwapStatus={handleUpdateSwapStatus}
                onUpdateProfileStatus={handleUpdateProfileStatus}
                onDeleteRequest={currentUser?.role === 'Admin' ? handleDeleteRequest : undefined}
              />
            </div>
          )}

          {activeTab === 'hr' && isAdmin && (
            <div className="animate-fade-in pt-4 h-full">
              {!viewingEmployee ? (
                <EmployeeManagement
                  employees={sortedEmployees}
                  onAdd={handleAddEmployee}
                  onEdit={handleEditEmployee}
                  onDelete={handleDeleteEmployee}
                  onRestore={handleRestoreEmployee}
                  onPermanentDelete={handlePermanentDeleteEmployee}
                  onView={handleViewEmployee}
                  onQuickBonus={() => setIsGeneralBonusModalOpen(true)}
                  leaveRequests={leaveRequests}
                  swapRequests={swapRequests}
                  holidays={holidays}
                />
              ) : (
                <AdminEmployeeDetail
                  employee={viewingEmployee}
                  employees={switchableEmployees}
                  onSelectEmployee={handleViewEmployee}
                  onBack={handleBackFromView}
                  otRequests={otRequests}
                  lateRequests={lateRequests}
                  advances={advanceRequests}
                  bonuses={bonuses}
                  onAddBonus={handleAddBonus}
                  onUpdateBonus={handleUpdateBonus} // New
                  onDeleteBonus={handleDeleteBonus}
                  onImportBonuses={handleImportBonuses}
                  overrides={overrides}
                  onSaveOverride={handleSaveOverride}
                  holidays={holidays}
                  salaryChanges={salaryChanges}
                  logs={logs.filter(l => l.userId === viewingEmployee.id)}
                  onAddSalaryChange={handleSalaryChange}
                  onDeleteSalaryChange={handleDeleteSalaryChange}
                  onRequestCreate={handleAdminCreateRequest}
                  leaveRequests={leaveRequests}
                  swapRequests={swapRequests}
                  lockedMonths={lockedMonths} // Pass prop
                  onFetchMonthData={fetchMonthData}
                />
              )}
            </div>
          )}

          {activeTab === 'salary' && salaryReport && (
            <div className="animate-fade-in pt-4">
              <SalaryView
                report={salaryReport}
                user={currentUser}
                selectedMonth={currentSalaryMonth}
                onMonthChange={setCurrentSalaryMonth}
                onRequestAdvance={() => handleOpenAdvanceModal(null)}
                bonuses={(() => {
                  const vb = getBirthdayBonusForMonth(currentUser, currentSalaryMonth);
                  return vb ? [...bonuses, vb] : bonuses;
                })()}
                salaryChanges={salaryChanges}
                isConfirmed={bonuses.some(b => b.userId === currentUser.id && b.type === 'BONUS' && b.reason?.startsWith('CONFIRMATION:') && isSameMonth(b.date, currentSalaryMonth))}
                onConfirmSalary={() => setIsSalaryConfirmModalOpen(true)}
              />

            </div>
          )}

          {activeTab === 'calendar' && (
            <div className="animate-fade-in pt-4">
              <CompanyCalendar
                leaveRequests={leaveRequests}
                swapRequests={swapRequests}
                employees={visibleEmployees}
                holidays={holidays}
                currentUser={currentUser}
                weekendSchedule={weekendSchedule}
              />
            </div>
          )}

          {activeTab === 'payroll' && isAdmin && (
            <div className="animate-fade-in pt-4">
              <AdminPayrollManagement
                // Truyền đủ để màn lương tự lọc theo THÁNG ĐANG XEM — nếu lọc sẵn
                // theo hôm nay thì người nghỉ tháng trước biến mất khỏi báo cáo cũ
                employees={sortedEmployees}
                logs={logs}
                otRequests={otRequests}
                lateRequests={lateRequests}
                advanceRequests={advanceRequests}
                bonuses={bonuses}
                overrides={overrides}
                holidays={holidays}
                salaryChanges={salaryChanges}
                leaveRequests={leaveRequests}
                swapRequests={swapRequests}
                onBulkSaveBonus={handleBulkAddBonus}
                onDeleteBonusBatch={handleDeleteBonusBatch}
                lockedMonths={lockedMonths}
                onFetchMonthData={fetchMonthData}
              />
            </div>
          )}
          </div>
        </div>

        {/* Floating Action Button for AI (Only on Today Tab) */}


        {/* PWA Install Prompt */}
        <InstallPrompt />

        {/* Bottom Navigation — chỉ trên điện thoại/máy tính bảng; máy tính dùng thanh bên trái */}
        <div className="lg:hidden absolute bottom-0 left-0 w-full bg-white border-t border-gray-200 px-1 py-2 flex justify-between items-center z-30 shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.05)] overflow-x-auto no-scrollbar">
          {navItems.filter(item => !item.desktopOnly).map(item => {
            const Icon = item.icon;
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                onClick={() => handleNavClick(item.key)}
                className={`flex-1 min-w-[60px] flex flex-col items-center gap-0.5 transition-colors relative ${active ? 'text-brand-600' : 'text-gray-400 hover:text-gray-600'}`}
              >
                <div className="relative">
                  <Icon size={20} strokeWidth={active ? 2.5 : 2} />
                  {!!item.badge && item.badge > 0 && (
                    <span className="absolute -top-1.5 -right-1.5 w-3.5 h-3.5 bg-red-500 text-white text-[9px] flex items-center justify-center rounded-full font-bold shadow-sm animate-bounce">
                      {item.badge}
                    </span>
                  )}
                </div>
                <span className="text-[9px] font-bold whitespace-nowrap">{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Admin Panel Modal */}
        {isAdmin && (
          <AdminPanel
            isOpen={isAdminOpen}
            onClose={() => setIsAdminOpen(false)}
            onSave={handleAdminSave}
            initialCoords={companyConfig.location}
            initialIp={companyConfig.allowedIpPrefix}
            holidays={holidays}
            onAddHoliday={handleAddHoliday}
            onDeleteHoliday={handleDeleteHoliday}
            onBackup={handleBackup}
            onImportExcel={handleImportExcel}
            employees={sortedEmployees}
            swapRequests={swapRequests}
            weekendSchedule={weekendSchedule}
            lockedMonths={lockedMonths}
            onSaveWeekendSchedule={handleSaveWeekendSchedule}
            onSetWeekendGroup={handleSetWeekendGroup}
            onBulkCreateGroupSwaps={handleBulkCreateGroupSwaps}
          />
        )}

        {/* In-App Toast Notification */}
        {notification && (
          <div className="fixed top-4 right-4 z-[60] bg-white rounded-xl shadow-2xl p-4 max-w-sm animate-slide-in-right border-l-4 border-brand-500 flex items-start gap-3 pointer-events-auto cursor-pointer" onClick={() => setActiveTab('requests')}>
            <div className="bg-brand-50 p-2 rounded-full text-brand-600 shrink-0">
              <Bell size={24} />
            </div>
            <div className="flex-1">
              <h4 className="font-bold text-gray-900 text-sm">{notification.title}</h4>
              <p className="text-xs text-gray-600 mt-1 leading-snug">{notification.body}</p>
            </div>
            <button onClick={(e) => { e.stopPropagation(); setNotification(null); }} className="text-gray-400 hover:text-red-500 p-1">
              <X size={16} />
            </button>
          </div>
        )}

        {/* Failure Modal */}
        {isFailureModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/40 backdrop-blur-sm animate-fade-in">
            <div className="bg-white rounded-2xl w-full max-w-sm shadow-2xl overflow-hidden transform transition-all scale-100 border border-gray-100">

              {/* Simple Header with Icon */}
              <div className="px-6 pt-6 pb-2 flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-red-100 text-red-600 flex items-center justify-center shrink-0">
                  <AlertCircle size={24} strokeWidth={2.5} />
                </div>
                <h2 className="text-lg font-extrabold text-red-600 uppercase tracking-wide">
                  Chấm công thất bại
                </h2>
              </div>

              {/* Body Content */}
              <div className="p-6 pt-2">
                <p className="font-bold text-gray-800 mb-2 text-sm">
                  Lý do:
                </p>
                <div className="bg-orange-50 rounded-xl p-4 border border-orange-100 mb-4">
                  <ul className="space-y-2">
                    {failureReasons.map((reason, idx) => (
                      <li key={idx} className="flex items-start gap-2 text-sm font-medium text-gray-800">
                        <span className="font-bold text-red-500 mt-0.5">{idx + 1}.</span>
                        <span className="leading-snug">{reason}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <p className="text-sm text-gray-500 italic mb-6 leading-relaxed">
                  Vui lòng di chuyển đến công ty hoặc kết nối Wifi văn phòng để thử lại.
                </p>

                {/* Footer Actions */}
                <div className="mt-4">
                  <button
                    onClick={() => setIsFailureModalOpen(false)}
                    className="w-full py-3 bg-red-600 hover:bg-red-700 text-white font-bold rounded-xl shadow-lg shadow-red-200 transition-all active:scale-95"
                  >
                    Đã hiểu
                  </button>
                </div>
              </div>
            </div>
          </div>

        )}

        {/* Success Modal */}
        {isSuccessModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/40 backdrop-blur-sm animate-fade-in">
            <div className="bg-white rounded-2xl w-full max-w-sm shadow-2xl overflow-hidden transform transition-all scale-100 border border-green-100">
              <div className="p-6 flex flex-col items-center text-center">
                <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mb-4 text-green-600 animate-bounce">
                  <CheckCircle size={32} strokeWidth={3} />
                </div>
                <h3 className="text-xl font-extrabold text-gray-800 mb-2">Thành Công!</h3>
                <p className="text-gray-600 font-medium mb-6">
                  {successMsg}
                </p>
                <button
                  onClick={() => setIsSuccessModalOpen(false)}
                  className="w-full py-3 bg-green-600 hover:bg-green-700 text-white font-bold rounded-xl shadow-lg shadow-green-200 transition-all active:scale-95"
                >
                  Tuyệt vời
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Holiday & Leave Alert */}
        <HolidayAlert holidays={holidays} />
        <LeaveAlert leaveRequests={leaveRequests} employees={visibleEmployees} currentUser={currentUser} />
        <BirthdayAlert user={currentUser} employees={visibleEmployees} />
        <WeekendDutyAlert
          currentUser={currentUser}
          weekendSchedule={weekendSchedule}
          swapRequests={mySwapRequests}
          holidays={holidays}
          onFileRequest={(restDateISO) => {
            setSwapRequestTargetUser(null);
            setSwapInitialRestDate(restDateISO);
            setIsSwapModalOpen(true);
          }}
        />

        {/* OT Request Modal */}
        <OTRequestModal
          isOpen={isOtModalOpen}
          onClose={() => {
            setIsOtModalOpen(false);
            setOtRequestTargetUser(null);
            setOtDefaultDate(undefined);
            setOtModalMode('OFFICE');
          }}
          onSubmit={handleSubmitOtRequest}
          mode={otModalMode}
          type={pendingOtType}
          targetName={otRequestTargetUser?.name}
          defaultDate={otDefaultDate}
          getExistingRanges={getExistingOtRanges}
          getAttendanceTimes={getOtAttendanceTimes}
        />

        {/* Late Explain Modal */}
        <LateExplanationModal
          isOpen={isLateModalOpen}
          onClose={() => setIsLateModalOpen(false)}
          onSubmit={handleSubmitLateExplanation}
          date={pendingLateDate}
          lateMinutes={pendingLateMinutes}
        />

        {/* Leave Request Modal */}
        {/* NEW: Calculate Advance Limit for Modal */}
        {(() => {
          // Logic to calculate max allowed
          const targetUser = requestTargetUser || currentUser;
          let netSalary = 0;
          const currentMonth = new Date();

          if (targetUser) {
            if (targetUser.id === currentUser?.id && salaryReport && isSameMonth(salaryReport.month, currentMonth)) {
              netSalary = salaryReport.netSalary;
            } else {
              const tempSalary = calculateMonthlySalary(
                currentMonth,
                logs.filter(l => l.userId === targetUser.id),
                otRequests.filter(r => r.userId === targetUser.id),
                lateRequests.filter(r => r.userId === targetUser.id),
                advanceRequests.filter(r => r.userId === targetUser.id),
                bonuses.filter(b => b.userId === targetUser.id),
                targetUser,
                overrides.filter(o => o.userId === targetUser.id),
                holidays,
                salaryChanges,
                leaveRequests.filter(r => r.userId === targetUser.id),
                swapRequests.filter(r => r.userId === targetUser.id)
              );
              netSalary = tempSalary.netSalary;
            }
          }

          // User requested: Use net salary directly as the advance limit
          // Don't subtract pending advances - the validation will handle limits
          const maxAllowed = Math.max(0, typeof netSalary === 'number' && !isNaN(netSalary) ? netSalary : 0);

          return (
            <SalaryAdvanceModal
              isOpen={isAdvanceModalOpen}
              onClose={() => {
                setIsAdvanceModalOpen(false);
                setRequestTargetUser(null);
              }}
              onSubmit={handleSubmitAdvanceRequest}
              maxAllowed={maxAllowed} // Pass calculating limit
            />
          );
        })()}

        {/* Leave Request Modal */}
        {(() => {
          const finalLeaveUser = leaveRequestTargetUser || currentUser;
          return (
            <LeaveRequestModal
              isOpen={isLeaveModalOpen}
              onClose={() => {
                setIsLeaveModalOpen(false);
                setLeaveRequestTargetUser(null);
              }}
              onSubmit={handleSubmitLeaveRequest}
              currentBalance={finalLeaveUser
                ? getRemainingLeave(finalLeaveUser, leaveRequests, {
                  holidays,
                  isRestDay: makeRestDayPredicate(swapRequests.filter(s => s.userId === finalLeaveUser.id), holidays)
                })
                : 0}
              canUseAnnualLeave={finalLeaveUser ? accruesAnnualLeave(finalLeaveUser) : true}
              contractTypeLabel={finalLeaveUser?.contractType}
              leaveHistory={leaveRequests.filter(req => req.userId === finalLeaveUser?.id)}
              userName={finalLeaveUser?.name}
              employeeId={finalLeaveUser?.id}
              holidays={holidays}
              swapRequests={swapRequests.filter(s => s.userId === finalLeaveUser?.id)}
              onRequestSwap={() => {
                setSwapRequestTargetUser(leaveRequestTargetUser);
                setSwapInitialRestDate(null);
                setIsLeaveModalOpen(false);
                setLeaveRequestTargetUser(null);
                setIsSwapModalOpen(true);
              }}
              // Chỉ bỏ trần tháng khi Admin tạo HỘ người khác. Admin tự xin nghỉ
              // cho chính mình thì leaveRequestTargetUser = null nên vẫn chịu trần.
              enforceMonthlyQuota={!leaveRequestTargetUser}
            />
          );
        })()}

        {/* Swap Rest Day Modal (nghỉ Thứ 7, làm bù Chủ Nhật) */}
        {(() => {
          const swapUser = swapRequestTargetUser || currentUser;
          return (
            <SwapRequestModal
              isOpen={isSwapModalOpen}
              onClose={() => {
                setIsSwapModalOpen(false);
                setSwapRequestTargetUser(null);
                setSwapInitialRestDate(null);
              }}
              onSubmit={handleSubmitSwapRequest}
              initialRestDate={swapInitialRestDate}
              targetName={swapRequestTargetUser?.name}
              isAdmin={!!swapRequestTargetUser}
              employeeId={swapUser?.id || ''}
              workDays={swapUser?.workDays}
              holidays={holidays}
              existingSwaps={swapRequests}
              leaveRequests={leaveRequests}
            />
          );
        })()}

        {/* Profile Screen — mở bằng cách bấm ảnh/tên ở header */}
        <ProfileScreen
          isOpen={isProfileOpen}
          onClose={() => setIsProfileOpen(false)}
          user={currentUser}
          requests={myProfileRequests}
          remainingLeave={getRemainingLeave(currentUser, leaveRequests, {
            holidays,
            isRestDay: makeRestDayPredicate(mySwapRequests, holidays)
          })}
          onSubmit={handleSubmitProfileRequest}
          onCancelPending={handleCancelProfileRequest}
          onGoToSalary={() => { setIsProfileOpen(false); setActiveTab('salary'); }}
          weekendSchedule={weekendSchedule}
          swapRequests={mySwapRequests}
        />

        {/* General Bonus Modal (Quick Action from HR - Admin Only) */}
        {isAdmin && (() => {
          // Compute late warnings for all employees
          const lateWarnings: Record<string, { level: 3 | 6; message: string }> = {};
          if (isGeneralBonusModalOpen) {
            employees.filter(isWorkingEmployee).forEach(emp => {
              const empReport = calculateMonthlySalary(
                new Date(),
                logs.filter(l => l.userId === emp.id),
                otRequests.filter(r => r.userId === emp.id),
                lateRequests.filter(r => r.userId === emp.id),
                advanceRequests.filter(r => r.userId === emp.id),
                bonuses.filter(b => b.userId === emp.id),
                emp,
                overrides.filter(o => o.userId === emp.id),
                holidays,
                salaryChanges,
                leaveRequests.filter(r => r.userId === emp.id),
                swapRequests.filter(r => r.userId === emp.id)
              );
              if (empReport.isConsecutive6Months) {
                lateWarnings[emp.id] = {
                  level: 6,
                  message: `Nhân viên này đã đi trễ 6 tháng liên tiếp. Theo quy định, cần họp Ban Giám Đốc để đưa ra hình thức xử lý.`
                };
              } else if (empReport.isConsecutive3Months) {
                lateWarnings[emp.id] = {
                  level: 3,
                  message: `Nhân viên này đã đi trễ 3 tháng liên tiếp. Theo quy định, cần cắt thưởng các ngày lễ trong năm.`
                };
              }
            });
          }
          return (
            <BonusPenaltyModal
              isOpen={isGeneralBonusModalOpen}
              onClose={() => setIsGeneralBonusModalOpen(false)}
              onSubmit={(data) => handleAddBonus(data)}
              onImportExcel={handleImportBonusesGeneral}
              employees={visibleEmployees}
              lateWarnings={lateWarnings}
            />
          );
        })()}

        {/* AI Assistant Chatbot */}
        <AiAssistant
          user={currentUser}
          personalLogs={myLogs}
          allLogs={logs}
          employees={visibleEmployees}
          requests={[...leaveRequests, ...otRequests, ...lateRequests]}
        />


        <SalaryConfirmationModal
          isOpen={isSalaryConfirmModalOpen}
          onClose={() => setIsSalaryConfirmModalOpen(false)}
          onConfirm={handleConfirmSalary}
          month={format(currentSalaryMonth, 'MM/yyyy')}
        />

      </div>
    </div >
  );
};

export default App;
