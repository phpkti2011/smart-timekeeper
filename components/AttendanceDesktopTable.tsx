import React, { useState } from 'react';
import { format } from 'date-fns';
import { AttendanceLog, AttendanceType, DailyStats } from '../types';
import { OT_MULTIPLIERS } from '../constants';
import { formatOTFormula, formatDeclaredRanges, OT_LOCATION_LABEL } from '../utils/otDisplay';
import { restDayStatusText } from '../utils/restDay';
import { ChevronDown, ChevronUp } from 'lucide-react';

// Bảng công theo ngày cho máy tính (≥ lg): mỗi dòng một ngày. Dùng chung cho
// màn Lịch sử (nhân viên tự xem) và tab Bảng Công trong chi tiết nhân viên (Admin).
// Chỉ trình bày lại DailyStats đã tính sẵn — không tính lại công.

interface Props {
  stats: DailyStats[];
  /** Cột thao tác cuối dòng (Giải trình / Khai OT / Sửa...) — mỗi màn tự truyền */
  renderActions?: (stat: DailyStats) => React.ReactNode;
}

const dayName = (d: Date) => (d.getDay() === 0 ? 'CN' : `T${d.getDay() + 1}`);

const timeSlots = (logs: AttendanceLog[]) => {
  const find = (...types: AttendanceType[]) => {
    const log = logs.find(l => types.includes(l.type));
    return log ? format(log.timestamp, 'HH:mm') : '';
  };
  return {
    in1: find(AttendanceType.IN_MORNING, AttendanceType.OT_MORNING),
    out1: find(AttendanceType.OUT_MORNING),
    in2: find(AttendanceType.IN_AFTERNOON, AttendanceType.OT_AFTERNOON),
    out2: find(AttendanceType.OUT_AFTERNOON),
  };
};

const num = (n: number) => (n ? Number(n.toFixed(3)).toLocaleString('vi-VN') : '');

export const AttendanceDesktopTable: React.FC<Props> = ({ stats, renderActions }) => {
  const [expanded, setExpanded] = useState<string | null>(null);
  const rows = stats.filter(s => !(s.status === 'future' && !s.isOverride));
  const cols = renderActions ? 12 : 11;

  const totals = rows.reduce((t, s) => ({
    std: t.std + s.standardWorkDays,
    ot: t.ot + s.otBreakdown.totalConvertedDays,
    late: t.late + (s.isLate && !s.isExcused ? 1 : 0),
  }), { std: 0, ot: 0, late: 0 });

  const th = 'px-3 py-2.5 text-[11px] font-bold uppercase tracking-wide text-gray-500 whitespace-nowrap';

  return (
    <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-sm border-collapse">
          <thead className="bg-gray-50 border-b border-gray-200">
            <tr>
              <th className={`${th} text-left`}>Ngày</th>
              <th className={`${th} text-left`}>Thứ</th>
              <th className={`${th} text-left`}>Tình trạng</th>
              <th className={`${th} text-center border-l border-gray-200`}>Vào sáng</th>
              <th className={`${th} text-center`}>Ra sáng</th>
              <th className={`${th} text-center`}>Vào chiều</th>
              <th className={`${th} text-center`}>Ra chiều</th>
              <th className={`${th} text-right border-l border-gray-200`}>Công chuẩn</th>
              <th className={`${th} text-right`}>Công OT</th>
              <th className={`${th} text-right`}>Tổng công</th>
              <th className={`${th} text-left border-l border-gray-200`}>Ghi chú</th>
              {renderActions && <th className={`${th} text-right`}></th>}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr><td colSpan={cols} className="text-center text-gray-400 py-10">Chưa có dữ liệu tháng này.</td></tr>
            )}
            {rows.map(stat => {
              const key = stat.date.toISOString();
              const isOpen = expanded === key;
              const slots = timeSlots(stat.logs);
              const ov = stat.overrideForDay;
              const ot = stat.otBreakdown.totalConvertedDays;
              const total = stat.standardWorkDays + ot;
              const lateUnexcused = stat.isLate && !stat.isExcused;
              const absentWorkday = stat.status === 'absent' && !stat.isRestDay;
              const restOff = stat.isRestDay && stat.logs.length === 0 && ot === 0;

              const rowTone = stat.isOverride ? 'bg-amber-50/60'
                : lateUnexcused ? 'bg-red-50/50'
                  : stat.status === 'leave' ? 'bg-green-50/50'
                    : stat.status === 'holiday' ? 'bg-orange-50/50'
                      : stat.isRestDay ? 'bg-purple-50/40'
                        : '';

              const status = restOff
                ? restDayStatusText(stat.restDayKind)
                : absentWorkday
                  ? 'Vắng / không dữ liệu'
                  : stat.statusText || (stat.status === 'present' ? 'Đi làm' : '');

              const time = (v: string, overridden?: unknown) => (
                <td className={`px-3 py-2 text-center font-mono tabular-nums ${overridden ? 'text-red-600 font-bold' : 'text-gray-800'}`}>
                  {v || <span className="text-gray-300">--:--</span>}
                </td>
              );

              const reqs = stat.otRequests || [];

              return (
                <React.Fragment key={key}>
                  <tr
                    onClick={() => setExpanded(isOpen ? null : key)}
                    className={`border-b border-gray-100 cursor-pointer ${rowTone} ${isOpen ? 'ring-1 ring-inset ring-indigo-200' : 'hover:bg-gray-50'} ${restOff || absentWorkday ? 'text-gray-400' : ''}`}
                  >
                    <td className="px-3 py-2 font-bold whitespace-nowrap">
                      <span className="inline-flex items-center gap-1">
                        {isOpen ? <ChevronUp size={13} className="text-indigo-500" /> : <ChevronDown size={13} className="text-gray-300" />}
                        {format(stat.date, 'dd/MM')}
                      </span>
                    </td>
                    <td className={`px-3 py-2 whitespace-nowrap font-semibold ${stat.isSunday ? 'text-red-500' : ''}`}>{dayName(stat.date)}</td>
                    <td className="px-3 py-2 whitespace-nowrap text-xs">{status}</td>
                    {time(slots.in1, ov?.in1)}
                    {time(slots.out1, ov?.out1)}
                    {time(slots.in2, ov?.in2)}
                    {time(slots.out2, ov?.out2)}
                    <td className="px-3 py-2 text-right tabular-nums border-l border-gray-100">{num(stat.standardWorkDays)}</td>
                    <td className="px-3 py-2 text-right tabular-nums text-indigo-600">{num(ot)}</td>
                    <td className={`px-3 py-2 text-right tabular-nums font-bold ${stat.isRestDay ? 'text-purple-700' : 'text-teal-700'}`}>{num(total)}</td>
                    <td className="px-3 py-2 border-l border-gray-100">
                      <div className="flex flex-wrap gap-1 text-[11px] font-bold">
                        {lateUnexcused && <span className="px-1.5 py-0.5 rounded bg-red-100 text-red-600">Trễ {stat.lateMinutes}'</span>}
                        {stat.isLate && stat.isExcused && <span className="px-1.5 py-0.5 rounded bg-green-100 text-green-700">Trễ đã duyệt</span>}
                        {stat.lateRequest?.status === 'PENDING' && <span className="px-1.5 py-0.5 rounded bg-orange-100 text-orange-700">Giải trình chờ duyệt</span>}
                        {stat.lateRequest?.status === 'REJECTED' && <span className="px-1.5 py-0.5 rounded bg-red-100 text-red-700">Giải trình bị từ chối</span>}
                        {reqs.length > 0 && <span className="px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-700">{reqs.length} đơn OT</span>}
                        {stat.isOverride && <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800" title={stat.overrideNote}>Đã sửa tay</span>}
                      </div>
                    </td>
                    {renderActions && (
                      <td className="px-3 py-2 text-right whitespace-nowrap" onClick={e => e.stopPropagation()}>
                        {renderActions(stat)}
                      </td>
                    )}
                  </tr>
                  {isOpen && (
                    <tr className="bg-slate-50 border-b border-gray-200">
                      <td colSpan={cols} className="px-6 py-3">
                        <div className="grid grid-cols-3 gap-6 text-xs text-gray-600">
                          <div>
                            <div className="font-bold text-gray-800 mb-1">Tăng ca</div>
                            {ot > 0 ? (
                              <>
                                <div className="italic text-gray-500 mb-1">
                                  {formatOTFormula(stat.otBreakdown, stat.isRestDay ? OT_MULTIPLIERS.SUNDAY : OT_MULTIPLIERS.WEEKDAY)}
                                </div>
                                <ul className="space-y-0.5">
                                  {stat.otBreakdown.earlyMorningMinutes > 0 && <li>• Sáng sớm: {stat.otBreakdown.earlyMorningMinutes} phút</li>}
                                  {stat.otBreakdown.lunchMinutes > 0 && <li>• Trưa: {stat.otBreakdown.lunchMinutes} phút</li>}
                                  {stat.otBreakdown.eveningMinutes > 0 && <li>• Tối: {stat.otBreakdown.eveningMinutes} phút</li>}
                                  {stat.otBreakdown.sundayMinutes > 0 && <li>• Ngày nghỉ tuần: {stat.otBreakdown.sundayMinutes} phút</li>}
                                  {stat.otBreakdown.declaredMinutes > 0 && <li>• Khai báo ({formatDeclaredRanges(reqs)}): {stat.otBreakdown.declaredMinutes} phút</li>}
                                  {stat.otBreakdown.nightMinutes > 0 && <li className="text-indigo-600">• Trong đó khung đêm 22:00–06:00 (×2): {stat.otBreakdown.nightMinutes} phút</li>}
                                </ul>
                              </>
                            ) : <div className="text-gray-400 italic">Không có</div>}
                          </div>
                          <div>
                            <div className="font-bold text-gray-800 mb-1">Đơn trong ngày</div>
                            {reqs.length === 0 && !stat.lateRequest && !stat.leaveRequest && <div className="text-gray-400 italic">Không có</div>}
                            {reqs.map(r => (
                              <div key={r.id} className="mb-0.5">
                                • {r.otStart && r.otEnd ? `OT ${r.otStart}–${r.otEnd} ${OT_LOCATION_LABEL[r.otLocation || 'OFFICE']}` : `OT ${r.shift === 'MORNING' ? 'sáng' : 'chiều'}`}
                                {r.reason ? `: ${r.reason}` : ''}
                              </div>
                            ))}
                            {stat.lateRequest && <div>• Giải trình trễ: {stat.lateRequest.reason}</div>}
                            {stat.leaveRequest && <div>• Nghỉ phép: {stat.leaveRequest.reason}</div>}
                            {stat.isOverride && stat.overrideNote && <div className="text-amber-700">• Ghi chú sửa tay: {stat.overrideNote}</div>}
                          </div>
                          <div>
                            <div className="font-bold text-gray-800 mb-1">Log chấm công gốc ({stat.logs.length})</div>
                            {stat.logs.length === 0 ? <div className="text-gray-400 italic">Không có</div> : (
                              <ul className="font-mono space-y-0.5">
                                {stat.logs.map(l => (
                                  <li key={l.id} className="flex gap-3"><span>{format(l.timestamp, 'HH:mm')}</span><span className={l.type.includes('OT') ? 'text-blue-600' : ''}>{l.type}</span></li>
                                ))}
                              </ul>
                            )}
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
                <td colSpan={7} className="px-3 py-2.5">Tổng tháng{totals.late > 0 ? ` · Trễ chưa duyệt: ${totals.late} lần` : ''}</td>
                <td className="px-3 py-2.5 text-right tabular-nums border-l border-gray-200">{num(totals.std) || '0'}</td>
                <td className="px-3 py-2.5 text-right tabular-nums text-indigo-700">{num(totals.ot) || '0'}</td>
                <td className="px-3 py-2.5 text-right tabular-nums text-teal-700">{num(totals.std + totals.ot) || '0'}</td>
                <td colSpan={renderActions ? 2 : 1}></td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </div>
  );
};
