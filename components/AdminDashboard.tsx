import React, { useMemo } from 'react';
import { format, isSameDay, addDays, startOfDay, startOfMonth, isSameMonth } from 'date-fns';
import {
  UserProfile, AttendanceLog, AttendanceType, OTRequest, LateRequest, LeaveRequest, SwapRequest,
  OverrideLog, Holiday, SalaryAdvanceRequest, ProfileChangeRequest, BonusFine, SalaryChange,
} from '../types';
import { calculateDailyStats } from '../utils/attendanceCalculator';
import { isWorkingEmployee, isPayrollEmployee } from '../utils/employeeFilters';
import { calculateMonthlySalary } from '../utils/salaryCalculator';
import { LEAVE_TYPE_LABEL } from '../utils/leaveTypes';
import { restDayStatusText } from '../utils/restDay';
import { Users, UserCheck, AlertTriangle, CalendarOff, FileCheck, ChevronRight, Cake, Wallet } from 'lucide-react';

// Trang Tổng quan cho Admin trên máy tính: tình hình chấm công HÔM NAY + việc cần làm.
// Đi trễ / nghỉ / ngày nghỉ tuần lấy từ calculateDailyStats — cùng nguồn với bảng công
// và bảng lương, để con số ở đây không bao giờ lệch với nơi khác.

interface Props {
  employees: UserProfile[];
  logs: AttendanceLog[];
  otRequests: OTRequest[];
  lateRequests: LateRequest[];
  leaveRequests: LeaveRequest[];
  swapRequests: SwapRequest[];
  advanceRequests: SalaryAdvanceRequest[];
  profileRequests: ProfileChangeRequest[];
  overrides: OverrideLog[];
  holidays: Holiday[];
  bonuses: BonusFine[];
  salaryChanges: SalaryChange[];
  onGoToPayroll: () => void;
  onGoToRequests: () => void;
  onViewEmployee: (emp: UserProfile) => void;
}

const slot = (logs: AttendanceLog[], ...types: AttendanceType[]) => {
  const l = logs.find(x => types.includes(x.type));
  return l ? format(l.timestamp, 'HH:mm') : '';
};

export const AdminDashboard: React.FC<Props> = ({
  employees, logs, otRequests, lateRequests, leaveRequests, swapRequests, advanceRequests, profileRequests,
  overrides, holidays, bonuses, salaryChanges, onGoToPayroll, onGoToRequests, onViewEmployee,
}) => {
  const today = startOfDay(new Date());
  // Người chấm công: đang làm, không tính tài khoản Admin (giống bảng lương)
  const staff = useMemo(() => employees.filter(e => isWorkingEmployee(e) && e.role !== 'Admin'), [employees]);

  const rows = useMemo(() => staff.map(emp => {
    const dayLogs = logs.filter(l => l.userId === emp.id && isSameDay(l.timestamp, today));
    const stat = calculateDailyStats(
      today, dayLogs, emp.role, holidays, 0,
      otRequests.filter(r => r.userId === emp.id && isSameDay(r.date, today)),
      lateRequests.filter(r => r.userId === emp.id && isSameDay(r.date, today)),
      leaveRequests.filter(r => r.userId === emp.id),
      overrides.find(o => o.userId === emp.id && isSameDay(o.date, today)),
      swapRequests.filter(r => r.userId === emp.id),
    );
    return { emp, stat, logs: dayLogs };
  }), [staff, logs, otRequests, lateRequests, leaveRequests, swapRequests, overrides, holidays]);

  // Thực lĩnh tạm tính tháng này: CÙNG cách tính với màn Tác vụ (AdminPayrollManagement) —
  // NV thuộc bảng lương tháng (trừ Admin) → calculateMonthlySalary → cộng netSalary.
  // Bằng đúng "Tổng thực lãnh cần thanh toán" trong cửa sổ Tổng kết lương.
  const { monthNet, negativeCount } = useMemo(() => {
    const month = startOfMonth(today);
    const nets = employees
      .filter(emp => emp.role !== 'Admin' && isPayrollEmployee(emp, month))
      .map(emp => calculateMonthlySalary(
        month,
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
        swapRequests.filter(r => r.userId === emp.id),
      ).netSalary);
    return { monthNet: nets.reduce((a, b) => a + b, 0), negativeCount: nets.filter(n => n < 0).length };
  }, [employees, logs, otRequests, lateRequests, advanceRequests, bonuses, overrides, holidays, salaryChanges, leaveRequests, swapRequests]);

  const checkedIn = rows.filter(r => r.logs.length > 0);
  const late = rows.filter(r => r.stat.isLate && !r.stat.isExcused);
  const onLeave = rows.filter(r => r.stat.status === 'leave');
  const restToday = rows.filter(r => r.stat.isRestDay && r.logs.length === 0);
  const notYet = rows.filter(r => r.logs.length === 0 && r.stat.status !== 'leave' && r.stat.status !== 'holiday' && !r.stat.isRestDay);
  const holidayToday = holidays.find(h => isSameDay(new Date(h.date), today));

  const pending = useMemo(() => [
    ...leaveRequests.filter(r => r.status === 'PENDING').map(r => ({ id: r.id, name: r.userName, label: `Nghỉ ${LEAVE_TYPE_LABEL[r.leaveType] || ''}`.trim(), date: r.startDate })),
    ...otRequests.filter(r => r.status === 'PENDING').map(r => ({ id: r.id, name: r.userName, label: 'Tăng ca', date: r.date })),
    ...lateRequests.filter(r => r.status === 'PENDING').map(r => ({ id: r.id, name: r.userName, label: `Giải trình trễ ${r.minutesLate}p`, date: r.date })),
    ...advanceRequests.filter(r => r.status === 'PENDING').map(r => ({ id: r.id, name: r.userName, label: `Ứng ${r.amount.toLocaleString('vi-VN')}đ`, date: r.date })),
    ...swapRequests.filter(r => r.status === 'PENDING').map(r => ({ id: r.id, name: r.userName, label: 'Đổi ngày nghỉ', date: r.restDate })),
    ...profileRequests.filter(r => r.status === 'PENDING').map(r => ({ id: r.id, name: r.userName, label: 'Đổi thông tin', date: r.date })),
  ].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()), [leaveRequests, otRequests, lateRequests, advanceRequests, swapRequests, profileRequests]);

  // Lịch nghỉ 7 ngày tới (đơn đã duyệt hoặc đang chờ)
  const upcomingLeaves = useMemo(() => {
    const end = addDays(today, 7);
    return leaveRequests
      .filter(r => r.status !== 'REJECTED')
      .filter(r => {
        const s = startOfDay(new Date(r.startDate));
        const e = startOfDay(new Date(r.endDate));
        return s <= end && e >= addDays(today, 1);
      })
      .sort((a, b) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime());
  }, [leaveRequests]);

  const birthdays = staff
    .filter(e => e.dateOfBirth && isSameMonth(new Date(new Date(e.dateOfBirth).setFullYear(today.getFullYear())), today))
    .sort((a, b) => new Date(a.dateOfBirth!).getDate() - new Date(b.dateOfBirth!).getDate());

  const tiles = [
    { label: 'Nhân viên đang làm', value: staff.length, icon: Users, tone: 'text-gray-800 bg-gray-100' },
    { label: 'Đã chấm công hôm nay', value: `${checkedIn.length}/${staff.length - onLeave.length - restToday.length}`, icon: UserCheck, tone: 'text-green-700 bg-green-100' },
    { label: 'Đi trễ hôm nay', value: late.length, icon: AlertTriangle, tone: 'text-red-600 bg-red-100' },
    { label: 'Nghỉ phép hôm nay', value: onLeave.length, icon: CalendarOff, tone: 'text-blue-700 bg-blue-100' },
  ];

  const statusCell = (r: typeof rows[number]) => {
    if (r.stat.status === 'leave') return <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-blue-100 text-blue-700">{r.stat.statusText || 'Nghỉ phép'}</span>;
    if (r.stat.status === 'holiday') return <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-orange-100 text-orange-700">Nghỉ lễ</span>;
    if (r.stat.isRestDay && r.logs.length === 0) return <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-purple-100 text-purple-700">{restDayStatusText(r.stat.restDayKind)}</span>;
    if (r.logs.length === 0) return <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-gray-100 text-gray-500">Chưa chấm công</span>;
    if (r.stat.isLate && !r.stat.isExcused) return <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-red-100 text-red-600">Trễ {r.stat.lateMinutes} phút</span>;
    return <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-green-100 text-green-700">Đã vào làm</span>;
  };

  // Chưa chấm công lên đầu, rồi đi trễ, rồi còn lại
  const order = (r: typeof rows[number]) =>
    r.logs.length === 0 && r.stat.status !== 'leave' && r.stat.status !== 'holiday' && !r.stat.isRestDay ? 0
      : r.stat.isLate && !r.stat.isExcused ? 1 : 2;
  const sortedRows = [...rows].sort((a, b) => order(a) - order(b));

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-baseline justify-between">
        <div className="text-sm text-gray-500">
          Hôm nay <b className="text-gray-800">{format(today, 'dd/MM/yyyy')}</b>
          {holidayToday && <span className="ml-2 text-orange-600 font-bold">· {holidayToday.name}</span>}
        </div>
      </div>

      <div className="grid grid-cols-3 2xl:grid-cols-6 gap-4">
        {tiles.map(t => (
          <div key={t.label} className="bg-white rounded-2xl border border-gray-200 p-4 flex items-center gap-4">
            <div className={`w-11 h-11 rounded-xl flex items-center justify-center ${t.tone}`}><t.icon size={22} /></div>
            <div>
              <div className="text-2xl font-black text-gray-900 tabular-nums leading-none">{t.value}</div>
              <div className="text-xs text-gray-500 mt-1">{t.label}</div>
            </div>
          </div>
        ))}
        <button onClick={onGoToPayroll} className="bg-white rounded-2xl border border-emerald-200 p-4 flex items-center gap-4 text-left hover:bg-emerald-50 transition" title="Mở Tác vụ → Bảng lương">
          <div className="w-11 h-11 rounded-xl flex items-center justify-center text-emerald-700 bg-emerald-100"><Wallet size={22} /></div>
          <div className="flex-1 min-w-0">
            <div className="text-xl font-black text-gray-900 tabular-nums leading-none whitespace-nowrap">{Math.round(monthNet).toLocaleString('vi-VN')}</div>
            <div className="text-xs text-gray-500 mt-1">Thực lĩnh tạm tính T{format(today, 'MM')}</div>
            {negativeCount > 0 && (
              <div className="text-[11px] font-bold text-red-600 mt-0.5 flex items-center gap-1"><AlertTriangle size={11} /> {negativeCount} người thực lĩnh âm</div>
            )}
          </div>
          <ChevronRight size={18} className="text-emerald-400" />
        </button>
        <button onClick={onGoToRequests} className="bg-white rounded-2xl border border-indigo-200 p-4 flex items-center gap-4 text-left hover:bg-indigo-50 transition">
          <div className="w-11 h-11 rounded-xl flex items-center justify-center text-indigo-700 bg-indigo-100"><FileCheck size={22} /></div>
          <div className="flex-1">
            <div className="text-2xl font-black text-gray-900 tabular-nums leading-none">{pending.length}</div>
            <div className="text-xs text-gray-500 mt-1">Đơn chờ duyệt</div>
          </div>
          <ChevronRight size={18} className="text-indigo-400" />
        </button>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_340px] gap-6 items-start">
        {/* Chấm công hôm nay */}
        <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
          <div className="px-5 py-3 border-b border-gray-100 flex items-center justify-between">
            <h3 className="font-bold text-gray-800">Chấm công hôm nay</h3>
            <span className="text-xs text-gray-400">{notYet.length > 0 ? `${notYet.length} người chưa chấm công` : 'Mọi người đã chấm công'}</span>
          </div>
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr className="text-[11px] font-bold uppercase tracking-wide text-gray-500">
                <th className="px-4 py-2 text-left">Nhân viên</th>
                <th className="px-3 py-2 text-center">Vào sáng</th>
                <th className="px-3 py-2 text-center">Ra sáng</th>
                <th className="px-3 py-2 text-center">Vào chiều</th>
                <th className="px-3 py-2 text-center">Ra chiều</th>
                <th className="px-4 py-2 text-left">Tình trạng</th>
              </tr>
            </thead>
            <tbody>
              {sortedRows.map(r => (
                <tr key={r.emp.id} onClick={() => onViewEmployee(r.emp)} className="border-b border-gray-100 hover:bg-gray-50 cursor-pointer" title="Xem bảng công / lương">
                  <td className="px-4 py-2">
                    <div className="flex items-center gap-2.5">
                      <img src={r.emp.avatar} alt="" className="w-7 h-7 rounded-full object-cover bg-gray-100" />
                      <span className="font-semibold text-gray-800">{r.emp.name}</span>
                    </div>
                  </td>
                  {[slot(r.logs, AttendanceType.IN_MORNING, AttendanceType.OT_MORNING), slot(r.logs, AttendanceType.OUT_MORNING),
                    slot(r.logs, AttendanceType.IN_AFTERNOON, AttendanceType.OT_AFTERNOON), slot(r.logs, AttendanceType.OUT_AFTERNOON)].map((t, i) => (
                    <td key={i} className="px-3 py-2 text-center font-mono tabular-nums text-gray-700">{t || <span className="text-gray-300">--:--</span>}</td>
                  ))}
                  <td className="px-4 py-2">{statusCell(r)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="space-y-6">
          {/* Đơn chờ duyệt */}
          <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
            <div className="px-5 py-3 border-b border-gray-100 flex items-center justify-between">
              <h3 className="font-bold text-gray-800">Đơn chờ duyệt</h3>
              <button onClick={onGoToRequests} className="text-xs font-bold text-indigo-600 hover:underline">Mở Duyệt đơn →</button>
            </div>
            {pending.length === 0 ? (
              <div className="px-5 py-6 text-sm text-gray-400 text-center">Không có đơn nào đang chờ</div>
            ) : (
              <ul className="divide-y divide-gray-100">
                {pending.slice(0, 8).map(p => (
                  <li key={p.id} className="px-5 py-2.5 flex items-center justify-between text-sm">
                    <div className="min-w-0">
                      <div className="font-semibold text-gray-800 truncate">{p.name}</div>
                      <div className="text-xs text-gray-500">{p.label}</div>
                    </div>
                    <span className="text-xs text-gray-400 tabular-nums">{format(new Date(p.date), 'dd/MM')}</span>
                  </li>
                ))}
                {pending.length > 8 && <li className="px-5 py-2 text-xs text-gray-400">và {pending.length - 8} đơn khác…</li>}
              </ul>
            )}
          </div>

          {/* Nghỉ 7 ngày tới */}
          <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
            <div className="px-5 py-3 border-b border-gray-100"><h3 className="font-bold text-gray-800">Lịch nghỉ 7 ngày tới</h3></div>
            {upcomingLeaves.length === 0 ? (
              <div className="px-5 py-6 text-sm text-gray-400 text-center">Không có ai xin nghỉ</div>
            ) : (
              <ul className="divide-y divide-gray-100">
                {upcomingLeaves.map(l => (
                  <li key={l.id} className="px-5 py-2.5 flex items-center justify-between text-sm">
                    <div className="min-w-0">
                      <div className="font-semibold text-gray-800 truncate">{l.userName}</div>
                      <div className="text-xs text-gray-500">
                        {LEAVE_TYPE_LABEL[l.leaveType]} · {l.duration === 'FULL' ? 'cả ngày' : l.duration === 'MORNING' ? 'sáng' : 'chiều'}
                        {l.status === 'PENDING' && <span className="text-orange-600"> · chờ duyệt</span>}
                      </div>
                    </div>
                    <span className="text-xs text-gray-500 tabular-nums whitespace-nowrap">
                      {format(new Date(l.startDate), 'dd/MM')}{!isSameDay(new Date(l.startDate), new Date(l.endDate)) && ` → ${format(new Date(l.endDate), 'dd/MM')}`}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Sinh nhật tháng */}
          {birthdays.length > 0 && (
            <div className="bg-white rounded-2xl border border-pink-100 overflow-hidden">
              <div className="px-5 py-3 border-b border-pink-50 flex items-center gap-2 text-pink-600"><Cake size={16} /><h3 className="font-bold">Sinh nhật tháng {format(today, 'MM')}</h3></div>
              <ul className="divide-y divide-gray-100">
                {birthdays.map(e => (
                  <li key={e.id} className="px-5 py-2 flex items-center justify-between text-sm">
                    <span className="font-semibold text-gray-800">{e.name}</span>
                    <span className="text-xs text-pink-500 tabular-nums">{format(new Date(e.dateOfBirth!), 'dd/MM')}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
