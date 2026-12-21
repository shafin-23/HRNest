import { Download } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useToast } from '../context/ToastContext';
import { api, getApiErrorMessage } from '../lib/api';
import { exportToCsv } from '../lib/csv';
import { formatMinutes } from '../lib/format';
import type { AttendanceStatus, MonthlyAttendanceResponse } from '../types/hrnest';
import { SkeletonTable } from './MotionPrimitives';

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const CELL_META: Record<AttendanceStatus, { short: string; cls: string; label: string }> = {
  PRESENT: { short: 'P', cls: 'bg-emerald-500/90 text-white', label: 'Present' },
  LATE: { short: 'L', cls: 'bg-amber-400 text-slate-900', label: 'Late' },
  ON_LEAVE: { short: 'Lv', cls: 'bg-sky-500/85 text-white', label: 'On leave' },
  ABSENT: { short: 'A', cls: 'bg-rose-500/90 text-white', label: 'Absent' },
};

export function MonthlyAttendanceMatrix() {
  const { showToast } = useToast();
  const [month, setMonth] = useState(() => new Date().getMonth() + 1);
  const [year, setYear] = useState(() => new Date().getFullYear());
  const [data, setData] = useState<MonthlyAttendanceResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchMatrix = useCallback(async () => {
    setError('');
    setLoading(true);
    try {
      const res = await api.get<MonthlyAttendanceResponse>('/attendance/monthly', {
        params: { month, year },
      });
      setData(res.data);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load monthly attendance matrix'));
    } finally {
      setLoading(false);
    }
  }, [month, year]);

  useEffect(() => {
    void fetchMatrix();
  }, [fetchMatrix]);

  const days = Array.from({ length: data?.daysInMonth ?? 31 }, (_, i) => i + 1);

  const isWeekend = (day: number) => {
    const dow = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
    return dow === 5 || dow === 6; // Fri & Sat for Sun–Thu work week
  };

  const handleExport = () => {
    if (!data) return;
    exportToCsv(
      `hrnest-attendance-matrix-${MONTHS[month - 1].toLowerCase()}-${year}.csv`,
      ['Employee', 'Department', ...days.map((d) => `Day ${d}`), 'Present', 'Late', 'On Leave', 'Absent'],
      data.matrix.map((row) => [
        row.employee.fullName,
        row.employee.department?.name || 'General',
        ...days.map((d) => row.days[d]?.status || (isWeekend(d) ? 'WEEKEND' : '')),
        row.totals.present,
        row.totals.late,
        row.totals.onLeave,
        row.totals.absent,
      ])
    );
    showToast(`Exported ${MONTHS[month - 1]} ${year} attendance matrix`, 'info');
  };

  return (
    <div className="space-y-4">
      {/* Controls & Legend */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white px-4 py-3.5 shadow-xs">
        <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-slate-600">
          {Object.entries(CELL_META).map(([key, meta]) => (
            <span key={key} className="inline-flex items-center gap-1.5">
              <span
                className={`inline-flex h-5 w-5 items-center justify-center rounded-md text-[10px] font-bold ${meta.cls}`}
              >
                {meta.short}
              </span>
              {meta.label}
            </span>
          ))}
          <span className="inline-flex items-center gap-1.5 text-slate-400">
            <span className="inline-flex h-5 w-5 items-center justify-center rounded-md bg-slate-100 text-[10px]">
              ·
            </span>
            Fri/Sat Weekend
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={month}
            onChange={(e) => setMonth(Number(e.target.value))}
            className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 focus:border-[#057A55] focus:outline-none"
          >
            {MONTHS.map((m, idx) => (
              <option key={m} value={idx + 1}>
                {m}
              </option>
            ))}
          </select>
          <select
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 focus:border-[#057A55] focus:outline-none"
          >
            {[year - 1, year, year + 1].map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={!data?.matrix.length}
            onClick={handleExport}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {loading ? (
        <SkeletonTable rows={6} cols={6} />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="min-w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200/80 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                  <th className="sticky left-0 z-10 min-w-[180px] border-r border-slate-200/80 bg-slate-50 px-4 py-3">
                    Employee
                  </th>
                  {days.map((d) => {
                    const wknd = isWeekend(d);
                    return (
                      <th
                        key={d}
                        className={`px-1 py-3 text-center font-semibold ${
                          wknd ? 'bg-slate-100/80 text-slate-400' : ''
                        }`}
                      >
                        {d}
                      </th>
                    );
                  })}
                  <th className="border-l border-slate-200/80 px-2.5 py-3 text-center text-[#057A55]">
                    P
                  </th>
                  <th className="px-2.5 py-3 text-center text-amber-600">L</th>
                  <th className="px-2.5 py-3 text-center text-sky-600">Lv</th>
                  <th className="px-2.5 py-3 text-center text-rose-600">A</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(data?.matrix || []).map((row) => (
                  <tr key={row.employee.id} className="hover:bg-slate-50/60">
                    <td className="sticky left-0 z-10 border-r border-slate-200/80 bg-white px-4 py-2.5 whitespace-nowrap">
                      <p className="font-semibold text-slate-900">{row.employee.fullName}</p>
                      <p className="text-[10px] text-slate-400">
                        {row.employee.department?.name || 'General'}
                      </p>
                    </td>
                    {days.map((d) => {
                      const rec = row.days[d];
                      const wknd = isWeekend(d);
                      const meta = rec ? CELL_META[rec.status] : null;
                      const tooltip = rec
                        ? `${MONTHS[month - 1]} ${d}: ${meta?.label}${
                            rec.workMinutes ? ` (${formatMinutes(rec.workMinutes)})` : ''
                          }`
                        : wknd
                          ? `${MONTHS[month - 1]} ${d}: Weekend`
                          : `${MONTHS[month - 1]} ${d}: No record`;

                      return (
                        <td
                          key={d}
                          title={tooltip}
                          className={`p-1 text-center ${wknd ? 'bg-slate-100/50' : ''}`}
                        >
                          {meta ? (
                            <span
                              className={`mx-auto inline-flex h-6 w-6 items-center justify-center rounded-md text-[10px] font-bold shadow-2xs transition-transform hover:scale-110 ${meta.cls}`}
                            >
                              {meta.short}
                            </span>
                          ) : (
                            <span className="inline-block h-6 w-6 leading-6 text-slate-300">·</span>
                          )}
                        </td>
                      );
                    })}
                    <td className="border-l border-slate-200/80 px-2.5 py-2 text-center font-bold text-[#057A55]">
                      {row.totals.present}
                    </td>
                    <td className="px-2.5 py-2 text-center font-bold text-amber-600">
                      {row.totals.late}
                    </td>
                    <td className="px-2.5 py-2 text-center font-bold text-sky-600">
                      {row.totals.onLeave}
                    </td>
                    <td className="px-2.5 py-2 text-center font-bold text-rose-600">
                      {row.totals.absent}
                    </td>
                  </tr>
                ))}
                {(!data || data.matrix.length === 0) && (
                  <tr>
                    <td colSpan={days.length + 5} className="px-6 py-12 text-center text-slate-400">
                      No employees found for this month.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
