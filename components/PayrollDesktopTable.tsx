import React, { useMemo, useState } from 'react';
import { UserProfile, BonusFine, MonthlySalaryReport } from '../types';
import { getBirthdayBonusForMonth } from '../utils/salaryCalculator';
import { reminderBlockReason } from '../utils/salaryReminder';
import { AlertTriangle, Bell, CheckCircle, ChevronDown, ChevronUp, ChevronsUpDown, RotateCcw } from 'lucide-react';

// Bảng lương dạng bảng tính cho máy tính (≥ lg). Điện thoại vẫn dùng thẻ trong
// AdminPayrollManagement. Mọi con số lấy NGUYÊN từ MonthlySalaryReport, giống hệt thẻ —
// bảng chỉ đổi cách trình bày, không tính lại lương.

interface Props {
  details: { empId: string; report: MonthlySalaryReport }[];
  employees: UserProfile[];
  bonuses: BonusFine[];
  selectedMonth: Date;
  searchTerm: string;
  isLocked: boolean;
  isReminding: boolean;
  onRemind: (emp: UserProfile) => void;
  onRevertConfirm: (bonusId: string) => void;
}

type SortKey = 'name' | 'work' | 'net';

const money = (n: number) => Math.round(n).toLocaleString('vi-VN');
const days = (n: number) => Number(n.toFixed(2)).toLocaleString('vi-VN');

export const PayrollDesktopTable: React.FC<Props> = ({
  details, employees, bonuses, selectedMonth, searchTerm, isLocked, isReminding, onRemind, onRevertConfirm,
}) => {
  const [sortKey, setSortKey] = useState<SortKey>('name');
  const [sortAsc, setSortAsc] = useState(true);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const rows = useMemo(() => {
    const list = details
      .map(d => {
        const emp = employees.find(e => e.id === d.empId);
        if (!emp) return null;
        const r = d.report;
        const empBonuses = bonuses.filter(b => {
          const bDate = new Date(b.date);
          return b.userId === emp.id &&
            bDate.getMonth() === selectedMonth.getMonth() &&
            bDate.getFullYear() === selectedMonth.getFullYear();
        });
        const birthdayBonus = getBirthdayBonusForMonth(emp, selectedMonth);
        const bonusItems = [...empBonuses.filter(b => b.type === 'BONUS'), ...(birthdayBonus ? [birthdayBonus] : [])];
        const fineItems = empBonuses.filter(b => b.type !== 'BONUS' && !b.reason?.startsWith('CONFIRMATION:'));
        const confirmBonus = empBonuses.find(b => b.reason?.startsWith('CONFIRMATION:'));
        return {
          emp, r, bonusItems, fineItems, confirmBonus,
          workPay: r.salaryPerDay * r.totalRealWorkDays,
          leavePay: r.salaryPerDay * r.totalPaidLeaveDays,
          otPay: r.salaryPerDay * r.totalConvertedOTDays,
          beforeAdvance: r.netSalary + r.totalAdvances,
        };
      })
      .filter((x): x is NonNullable<typeof x> => !!x)
      .filter(x => x.emp.name.toLowerCase().includes(searchTerm.toLowerCase()));

    const dir = sortAsc ? 1 : -1;
    list.sort((a, b) => {
      if (sortKey === 'name') return a.emp.name.localeCompare(b.emp.name, 'vi') * dir;
      if (sortKey === 'work') return (a.r.totalRealWorkDays - b.r.totalRealWorkDays) * dir;
      return (a.r.netSalary - b.r.netSalary) * dir;
    });
    return list;
  }, [details, employees, bonuses, selectedMonth, searchTerm, sortKey, sortAsc]);

  const totals = useMemo(() => rows.reduce((t, x) => ({
    work: t.work + x.r.totalRealWorkDays,
    leave: t.leave + x.r.totalPaidLeaveDays,
    ot: t.ot + x.r.totalConvertedOTDays,
    workPay: t.workPay + x.workPay,
    leavePay: t.leavePay + x.leavePay,
    otPay: t.otPay + x.otPay,
    allowance: t.allowance + x.r.grossAllowance,
    bonus: t.bonus + x.r.totalBonus,
    late: t.late + x.r.latePenalty,
    fines: t.fines + x.r.otherFines,
    bhxh: t.bhxh + (x.r.insuranceBreakdown?.bhxh || 0),
    bhyt: t.bhyt + (x.r.insuranceBreakdown?.bhyt || 0),
    bhtn: t.bhtn + (x.r.insuranceBreakdown?.bhtn || 0),
    before: t.before + x.beforeAdvance,
    adv: t.adv + x.r.totalAdvances,
    net: t.net + x.r.netSalary,
  }), { work: 0, leave: 0, ot: 0, workPay: 0, leavePay: 0, otPay: 0, allowance: 0, bonus: 0, late: 0, fines: 0, bhxh: 0, bhyt: 0, bhtn: 0, before: 0, adv: 0, net: 0 }), [rows]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortAsc(!sortAsc);
    else { setSortKey(key); setSortAsc(key === 'name'); }
  };
  const SortIcon = ({ k }: { k: SortKey }) =>
    sortKey !== k ? <ChevronsUpDown size={12} className="opacity-40" /> : sortAsc ? <ChevronUp size={12} /> : <ChevronDown size={12} />;

  const th = 'px-2 py-2.5 font-bold text-[11px] uppercase tracking-wide text-gray-500 whitespace-nowrap';
  const td = 'px-2 py-2 whitespace-nowrap text-right tabular-nums';
  const COLS = 19;
  const negatives = rows.filter(x => x.r.netSalary < 0);

  return (
    <div className="space-y-3">
    {negatives.length > 0 && (
      <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-2.5 text-sm flex items-start gap-2">
        <AlertTriangle size={16} className="mt-0.5 shrink-0" />
        <div>
          <b>{negatives.length} người thực lĩnh âm</b> (khoản trừ lớn hơn thu nhập) — kiểm tra lại:{' '}
          {negatives.map(x => `${x.emp.name} (${money(x.r.netSalary)})`).join(', ')}
        </div>
      </div>
    )}
    <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-sm border-collapse">
          <thead className="bg-gray-50 border-b border-gray-200">
            <tr>
              <th className={`${th} text-left sticky left-0 bg-gray-50 z-10 w-10`}>#</th>
              <th className={`${th} text-left sticky left-10 bg-gray-50 z-10 min-w-[170px]`}>
                <button onClick={() => toggleSort('name')} className="flex items-center gap-1 uppercase">Nhân viên <SortIcon k="name" /></button>
              </th>
              <th className={`${th} text-left`}>Xác nhận</th>
              <th className={`${th} text-right`}>
                <button onClick={() => toggleSort('work')} className="flex items-center gap-1 ml-auto uppercase">Đi làm <SortIcon k="work" /></button>
              </th>
              <th className={`${th} text-right`}>Phép/Lễ</th>
              <th className={`${th} text-right`}>Công OT</th>
              <th className={`${th} text-right border-l border-gray-200`}>Lương đi làm</th>
              <th className={`${th} text-right`}>Lương phép</th>
              <th className={`${th} text-right`}>Lương OT</th>
              <th className={`${th} text-right`}>Phụ cấp</th>
              <th className={`${th} text-right`}>Thưởng</th>
              <th className={`${th} text-right border-l border-gray-200`}>Phạt trễ</th>
              <th className={`${th} text-right`}>Phạt khác</th>
              <th className={`${th} text-right`} title="Bảo hiểm xã hội — nhân viên đóng 8% lương đóng BH">BHXH 8%</th>
              <th className={`${th} text-right`} title="Bảo hiểm y tế — nhân viên đóng 1,5%">BHYT 1,5%</th>
              <th className={`${th} text-right`} title="Bảo hiểm thất nghiệp — nhân viên đóng 1%">BHTN 1%</th>
              <th className={`${th} text-right border-l border-gray-200`}>Trước ứng</th>
              <th className={`${th} text-right`}>Đã ứng</th>
              <th className={`${th} text-right bg-indigo-50 text-indigo-700`}>
                <button onClick={() => toggleSort('net')} className="flex items-center gap-1 ml-auto uppercase">Thực lĩnh <SortIcon k="net" /></button>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr><td colSpan={COLS} className="text-center text-gray-400 py-10">Không có nhân viên nào.</td></tr>
            )}
            {rows.map((x, i) => {
              const { emp, r } = x;
              const expanded = expandedId === emp.id;
              const canRemind = !x.confirmBonus && !reminderBlockReason(selectedMonth, new Date(), isLocked, 1);
              return (
                <React.Fragment key={emp.id}>
                  <tr
                    onClick={() => setExpandedId(expanded ? null : emp.id)}
                    className={`border-b border-gray-100 cursor-pointer transition-colors group ${expanded ? 'bg-indigo-50/40' : 'hover:bg-gray-50'}`}
                    title="Bấm để xem lý do thưởng/phạt và chi tiết bảo hiểm"
                  >
                    <td className={`px-3 py-2.5 text-gray-400 sticky left-0 z-10 ${expanded ? 'bg-indigo-50' : 'bg-white group-hover:bg-gray-50'}`}>{i + 1}</td>
                    <td className={`px-3 py-2.5 sticky left-10 z-10 ${expanded ? 'bg-indigo-50' : 'bg-white group-hover:bg-gray-50'}`}>
                      <div className="flex items-center gap-2">
                        {expanded ? <ChevronUp size={14} className="text-indigo-500 shrink-0" /> : <ChevronDown size={14} className="text-gray-300 shrink-0" />}
                        <div className="font-bold text-gray-800 truncate" title={emp.role}>{emp.name}</div>
                      </div>
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      {x.confirmBonus ? (
                        <button
                          onClick={e => { e.stopPropagation(); onRevertConfirm(x.confirmBonus!.id); }}
                          className="text-xs font-bold text-teal-700 bg-teal-50 px-2 py-0.5 rounded-full border border-teal-100 inline-flex items-center gap-1 hover:border-red-200 hover:text-red-600"
                          title="Đã xác nhận — bấm để huỷ xác nhận"
                        >
                          <CheckCircle size={12} /> Đã xác nhận <RotateCcw size={11} className="opacity-60" />
                        </button>
                      ) : canRemind ? (
                        <button
                          onClick={e => { e.stopPropagation(); onRemind(emp); }}
                          disabled={isReminding}
                          className="text-xs font-bold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-full border border-indigo-100 inline-flex items-center gap-1 hover:bg-indigo-100 disabled:opacity-50"
                        >
                          <Bell size={11} /> Nhắc
                        </button>
                      ) : (
                        <span className="text-xs text-gray-400">Chưa</span>
                      )}
                    </td>
                    <td className={`${td} text-green-700 font-semibold`}>{days(r.totalRealWorkDays)}</td>
                    <td className={`${td} text-blue-600`}>{days(r.totalPaidLeaveDays)}</td>
                    <td className={`${td} text-purple-600`}>{days(r.totalConvertedOTDays)}</td>
                    <td className={`${td} border-l border-gray-100`}>{money(x.workPay)}</td>
                    <td className={`${td} text-blue-600`}>{money(x.leavePay)}</td>
                    <td className={td}>{money(x.otPay)}</td>
                    <td className={td}>{money(r.grossAllowance)}</td>
                    <td className={`${td} text-green-600`}>{r.totalBonus > 0 ? '+' + money(r.totalBonus) : '0'}</td>
                    <td className={`${td} text-red-500 border-l border-gray-100`}>
                      {r.latePenalty > 0 ? <>-{money(r.latePenalty)} <span className="text-[10px] text-gray-400">({r.totalLateCount} lần)</span></> : '0'}
                    </td>
                    <td className={`${td} text-red-500`}>{r.otherFines > 0 ? '-' + money(r.otherFines) : '0'}</td>
                    {r.insuranceBreakdown?.exemptReason ? (
                      <td colSpan={3} className={`${td} text-center`} title={r.insuranceBreakdown.exemptReason}>
                        <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-100 px-1.5 py-0.5 rounded">Miễn BH</span>
                      </td>
                    ) : (
                      <>
                        <td className={`${td} text-red-500`}>{r.insuranceBreakdown?.bhxh ? '-' + money(r.insuranceBreakdown.bhxh) : '0'}</td>
                        <td className={`${td} text-red-500`}>{r.insuranceBreakdown?.bhyt ? '-' + money(r.insuranceBreakdown.bhyt) : '0'}</td>
                        <td className={`${td} text-red-500`}>{r.insuranceBreakdown?.bhtn ? '-' + money(r.insuranceBreakdown.bhtn) : '0'}</td>
                      </>
                    )}
                    <td className={`${td} font-semibold text-gray-800 border-l border-gray-100`}>{money(x.beforeAdvance)}</td>
                    <td className={`${td} text-orange-500`}>{r.totalAdvances > 0 ? '-' + money(r.totalAdvances) : '0'}</td>
                    <td
                      className={`${td} font-black ${r.netSalary < 0 ? 'text-red-600 bg-red-50' : 'text-indigo-700 bg-indigo-50/60'}`}
                      title={r.netSalary < 0 ? 'Thực lĩnh âm: khoản trừ lớn hơn thu nhập — kiểm tra lại' : undefined}
                    >
                      {r.netSalary < 0 && <AlertTriangle size={12} className="inline mr-1 -mt-0.5" />}{money(r.netSalary)}
                    </td>
                  </tr>
                  {expanded && (
                    <tr className="bg-indigo-50/30 border-b border-indigo-100">
                      <td colSpan={COLS} className="px-6 py-4">
                        <div className="grid grid-cols-3 gap-6 text-xs text-gray-600 max-w-5xl">
                          <div>
                            <div className="font-bold text-gray-800 mb-1">Thưởng</div>
                            {x.bonusItems.length === 0 ? <div className="text-gray-400 italic">Không có</div> : (
                              <ul className="space-y-0.5">
                                {x.bonusItems.map((b, k) => (
                                  <li key={k} className="flex justify-between gap-4"><span>{b.reason}</span><span className="text-green-600 tabular-nums">+{money(b.amount)}</span></li>
                                ))}
                              </ul>
                            )}
                          </div>
                          <div>
                            <div className="font-bold text-gray-800 mb-1">Phạt / vi phạm</div>
                            {r.latePenalty > 0 && (
                              <div className="flex justify-between gap-4"><span>Đi trễ {r.totalLateCount} lần (trừ phụ cấp)</span><span className="text-red-500 tabular-nums">-{money(r.latePenalty)}</span></div>
                            )}
                            {x.fineItems.map((f, k) => (
                              <div key={k} className="flex justify-between gap-4"><span>{f.reason}</span><span className="text-red-500 tabular-nums">-{money(f.amount)}</span></div>
                            ))}
                            {r.latePenalty <= 0 && x.fineItems.length === 0 && <div className="text-gray-400 italic">Không có</div>}
                          </div>
                          <div>
                            <div className="font-bold text-gray-800 mb-1">Bảo hiểm nhân viên đóng (10,5%)</div>
                            {r.insuranceBreakdown?.exemptReason ? (
                              <div className="italic">{r.insuranceBreakdown.exemptReason}</div>
                            ) : r.insuranceBreakdown && r.insuranceDeduction > 0 ? (
                              <ul className="space-y-0.5 tabular-nums">
                                <li className="flex justify-between gap-4"><span>BHXH 8%</span><span>-{money(r.insuranceBreakdown.bhxh)}</span></li>
                                <li className="flex justify-between gap-4"><span>BHYT 1,5%</span><span>-{money(r.insuranceBreakdown.bhyt)}</span></li>
                                <li className="flex justify-between gap-4"><span>BHTN 1%</span><span>-{money(r.insuranceBreakdown.bhtn)}</span></li>
                              </ul>
                            ) : <div className="text-gray-400 italic">Không trừ</div>}
                            <div className="mt-2 text-gray-400">Công chuẩn tháng: {r.standardDaysInMonth} · Lương/ngày: {money(r.salaryPerDay)}</div>
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              );
            })}
          </tbody>
          {rows.length > 0 && (
            <tfoot className="bg-gray-100 border-t-2 border-gray-300 font-bold text-gray-800">
              <tr>
                <td className="px-3 py-3 sticky left-0 bg-gray-100 z-10"></td>
                <td className="px-3 py-3 sticky left-10 bg-gray-100 z-10 whitespace-nowrap">Tổng ({rows.length} người)</td>
                <td></td>
                <td className={td}>{days(totals.work)}</td>
                <td className={td}>{days(totals.leave)}</td>
                <td className={td}>{days(totals.ot)}</td>
                <td className={`${td} border-l border-gray-200`}>{money(totals.workPay)}</td>
                <td className={td}>{money(totals.leavePay)}</td>
                <td className={td}>{money(totals.otPay)}</td>
                <td className={td}>{money(totals.allowance)}</td>
                <td className={`${td} text-green-700`}>{money(totals.bonus)}</td>
                <td className={`${td} text-red-600 border-l border-gray-200`}>{money(totals.late)}</td>
                <td className={`${td} text-red-600`}>{money(totals.fines)}</td>
                <td className={`${td} text-red-600`}>{money(totals.bhxh)}</td>
                <td className={`${td} text-red-600`}>{money(totals.bhyt)}</td>
                <td className={`${td} text-red-600`}>{money(totals.bhtn)}</td>
                <td className={`${td} border-l border-gray-200`}>{money(totals.before)}</td>
                <td className={`${td} text-orange-600`}>{money(totals.adv)}</td>
                <td className={`${td} font-black text-indigo-700 bg-indigo-100`}>{money(totals.net)}</td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </div>
    </div>
  );
};
