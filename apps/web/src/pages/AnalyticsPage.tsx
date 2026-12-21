import { motion } from 'framer-motion';
import { Briefcase, Printer, TrendingUp, Users, Wallet } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import {
  AnimatedNumber,
  EASE_SMOOTH,
  PageTransition,
  SkeletonCard,
} from '../components/MotionPrimitives';
import { api, getApiErrorMessage } from '../lib/api';
import { formatBDT, formatBDTCompact } from '../lib/format';
import type { AnalyticsResponse, LeaveType } from '../types/hrnest';

const LEAVE_COLORS: Record<LeaveType, { stroke: string; dot: string; label: string }> = {
  ANNUAL: { stroke: '#057A55', dot: 'bg-[#057A55]', label: 'Annual' },
  SICK: { stroke: '#F59E0B', dot: 'bg-amber-500', label: 'Sick' },
  CASUAL: { stroke: '#0EA5E9', dot: 'bg-sky-500', label: 'Casual' },
  UNPAID: { stroke: '#94A3B8', dot: 'bg-slate-400', label: 'Unpaid' },
};

const STAGE_LABELS: Record<string, string> = {
  APPLIED: 'Applied',
  SCREENING: 'Screening',
  INTERVIEW: 'Interview',
  OFFER: 'Offer',
  HIRED: 'Hired',
};

export function AnalyticsPage() {
  const [data, setData] = useState<AnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchAnalytics = useCallback(async () => {
    setError('');
    try {
      const res = await api.get<AnalyticsResponse>('/analytics');
      setData(res.data);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load HR analytics'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchAnalytics();
  }, [fetchAnalytics]);

  const maxDeptPay = Math.max(
    1,
    ...(data?.payrollByDepartment.map((d) => d.totalNetPay) || [1])
  );
  const maxTrendTotal = Math.max(
    1,
    ...(data?.attendanceTrend.map((d) => d.present + d.late + d.onLeave + d.absent) || [1])
  );
  const maxFunnel = Math.max(1, ...(data?.recruitmentFunnel.map((f) => f.count) || [1]));

  // Donut calculations for Leave Distribution
  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  const totalLeaveDays = (data?.leaveDistribution || []).reduce((s, i) => s + i.totalDays, 0);
  const donutSegments = (() => {
    let accumulated = 0;
    return (data?.leaveDistribution || []).map((item) => {
      const fraction = totalLeaveDays > 0 ? item.totalDays / totalLeaveDays : 0;
      const dashLength = fraction * circumference;
      const offset = -accumulated;
      accumulated += dashLength;
      return { ...item, dashLength, offset };
    });
  })();

  return (
    <PageTransition className="report-print-area space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            HR Analytics & Reports
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Live workforce intelligence for {data?.companyName || 'your organization'}
          </p>
        </div>
        <motion.button
          whileTap={{ scale: 0.97 }}
          type="button"
          onClick={() => window.print()}
          className="no-print inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#057A55] px-5 py-2.5 text-sm font-semibold text-white shadow-sm shadow-emerald-900/15 transition-colors hover:bg-[#046C4E] sm:w-auto"
        >
          <Printer className="h-4 w-4" />
          Print executive report
        </motion.button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Executive Overview KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {loading ? (
          Array.from({ length: 4 }).map((_, i) => <SkeletonCard key={i} />)
        ) : (
          <>
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.28, ease: EASE_SMOOTH }}
              className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs"
            >
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-slate-500">Active workforce</p>
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-[#057A55]">
                  <Users className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-2 text-3xl font-bold text-slate-900">
                <AnimatedNumber value={data?.overview.totalEmployees ?? 0} />
              </p>
              <p className="mt-1.5 text-xs text-slate-500">
                Across {data?.overview.departmentCount ?? 0} departments
              </p>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.28, delay: 0.05, ease: EASE_SMOOTH }}
              className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs"
            >
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-slate-500">Monthly payroll burn</p>
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-[#057A55]">
                  <Wallet className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-2 text-3xl font-bold text-slate-900">
                <AnimatedNumber
                  value={data?.overview.monthlyPayrollBurn ?? 0}
                  formatter={formatBDTCompact}
                />
              </p>
              <p className="mt-1.5 text-xs font-medium text-[#057A55]">
                Avg {formatBDT(data?.overview.averageSalary ?? 0)} / employee
              </p>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.28, delay: 0.1, ease: EASE_SMOOTH }}
              className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs"
            >
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-slate-500">14-day attendance</p>
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-[#057A55]">
                  <TrendingUp className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-2 text-3xl font-bold text-slate-900">
                <AnimatedNumber
                  value={data?.overview.avgAttendanceRate ?? 0}
                  formatter={(n) => `${n}%`}
                />
              </p>
              <p className="mt-1.5 text-xs text-slate-500">Average workday presence</p>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.28, delay: 0.15, ease: EASE_SMOOTH }}
              className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs"
            >
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-slate-500">Talent pipeline</p>
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-[#057A55]">
                  <Briefcase className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-2 text-3xl font-bold text-slate-900">
                <AnimatedNumber value={data?.overview.totalCandidates ?? 0} />
              </p>
              <p className="mt-1.5 text-xs font-medium text-[#057A55]">
                {data?.overview.openJobs ?? 0} open positions
              </p>
            </motion.div>
          </>
        )}
      </div>

      {/* Row 1: 14-Day Attendance Trend + Leave Donut */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* 14-Day Attendance Trend */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.15, ease: EASE_SMOOTH }}
          className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs lg:col-span-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-900">14-day attendance trend</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Daily breakdown of present, late, and leave/absent logs
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] font-medium text-slate-500">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#057A55]" /> Present
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-amber-400" /> Late
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-slate-300" /> Leave/Absent
              </span>
            </div>
          </div>

          <div className="mt-7 flex h-56 items-end gap-1.5 sm:gap-2.5">
            {(data?.attendanceTrend || []).map((day, idx) => {
              const total = day.present + day.late + day.onLeave + day.absent;
              const barPct = total > 0 ? Math.max(12, Math.round((total / maxTrendTotal) * 100)) : 4;
              const presentShare = total > 0 ? (day.present / total) * 100 : 0;
              const lateShare = total > 0 ? (day.late / total) * 100 : 0;
              const otherShare = total > 0 ? ((day.onLeave + day.absent) / total) * 100 : 100;

              return (
                <div
                  key={day.date}
                  className="group relative flex h-full flex-1 flex-col items-center justify-end"
                >
                  <div className="relative flex w-full flex-1 items-end justify-center">
                    <motion.div
                      initial={{ height: 0 }}
                      animate={{ height: `${barPct}%` }}
                      transition={{ duration: 0.55, delay: 0.12 + idx * 0.03, ease: EASE_SMOOTH }}
                      className="flex w-full max-w-[28px] flex-col overflow-hidden rounded-t-md bg-slate-100"
                    >
                      {total > 0 ? (
                        <>
                          <div
                            style={{ height: `${otherShare}%` }}
                            className="w-full bg-slate-300"
                          />
                          <div
                            style={{ height: `${lateShare}%` }}
                            className="w-full bg-amber-400"
                          />
                          <div
                            style={{ height: `${presentShare}%` }}
                            className="w-full bg-[#057A55]"
                          />
                        </>
                      ) : (
                        <div className="h-full w-full bg-slate-200/70" />
                      )}
                    </motion.div>

                    {/* Hover Tooltip */}
                    <div className="pointer-events-none absolute -top-14 left-1/2 z-20 hidden -translate-x-1/2 rounded-lg bg-slate-900 px-2.5 py-1.5 text-[10px] whitespace-nowrap text-white shadow-lg group-hover:block">
                      <p className="font-bold">{day.label}</p>
                      <p>
                        {total > 0
                          ? `P: ${day.present} · L: ${day.late} · ${day.rate}%`
                          : 'Weekend / No logs'}
                      </p>
                    </div>
                  </div>
                  <span className="mt-2 truncate text-[10px] font-medium text-slate-400">
                    {day.label.split(' ')[1]}
                  </span>
                </div>
              );
            })}
          </div>
        </motion.div>

        {/* Leave Distribution Donut Chart */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.2, ease: EASE_SMOOTH }}
          className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs"
        >
          <h2 className="text-base font-semibold text-slate-900">Leave distribution</h2>
          <p className="mt-0.5 text-xs text-slate-500">Total leave days requested by category</p>

          <div className="mt-6 flex flex-col items-center">
            <div className="relative flex h-40 w-40 items-center justify-center">
              <svg viewBox="0 0 140 140" className="h-full w-full -rotate-90">
                <circle
                  cx="70"
                  cy="70"
                  r={radius}
                  fill="none"
                  stroke="currentColor"
                  className="text-slate-100"
                  strokeWidth="16"
                />
                {donutSegments.map((seg, idx) => (
                  <motion.circle
                    key={seg.type}
                    cx="70"
                    cy="70"
                    r={radius}
                    fill="none"
                    stroke={LEAVE_COLORS[seg.type].stroke}
                    strokeWidth="16"
                    strokeDasharray={`${seg.dashLength} ${circumference}`}
                    strokeDashoffset={seg.offset}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ duration: 0.5, delay: 0.2 + idx * 0.08 }}
                  />
                ))}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-2xl font-bold text-slate-900">{totalLeaveDays}</span>
                <span className="text-[11px] font-medium text-slate-500">total days</span>
              </div>
            </div>

            <div className="mt-5 grid w-full grid-cols-2 gap-2.5 text-xs">
              {(data?.leaveDistribution || []).map((item) => (
                <div
                  key={item.type}
                  className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2"
                >
                  <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                    <span className={`h-2.5 w-2.5 rounded-full ${LEAVE_COLORS[item.type].dot}`} />
                    {LEAVE_COLORS[item.type].label}
                  </span>
                  <span className="font-bold text-slate-900">{item.totalDays}d</span>
                </div>
              ))}
            </div>
          </div>
        </motion.div>
      </div>

      {/* Row 2: Payroll by Department + Recruitment Funnel */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Payroll Cost by Department */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.24, ease: EASE_SMOOTH }}
          className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs"
        >
          <h2 className="text-base font-semibold text-slate-900">Payroll cost by department</h2>
          <p className="mt-0.5 text-xs text-slate-500">Monthly net compensation allocation (BDT)</p>

          <div className="mt-6 space-y-4">
            {(data?.payrollByDepartment || []).map((dept, idx) => {
              const pct = Math.max(8, Math.round((dept.totalNetPay / maxDeptPay) * 100));
              return (
                <div key={dept.department}>
                  <div className="flex items-baseline justify-between gap-2 text-sm">
                    <span className="font-semibold text-slate-900">
                      {dept.department}{' '}
                      <span className="text-xs font-normal text-slate-400">
                        ({dept.employeeCount})
                      </span>
                    </span>
                    <span className="font-bold text-[#057A55]">{formatBDT(dept.totalNetPay)}</span>
                  </div>
                  <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-emerald-50">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${pct}%` }}
                      transition={{ duration: 0.65, delay: 0.2 + idx * 0.06, ease: EASE_SMOOTH }}
                      className="h-full rounded-full bg-gradient-to-r from-[#057A55] to-[#10B981]"
                    />
                  </div>
                  <p className="mt-1 text-[11px] text-slate-400">
                    Avg {formatBDT(dept.avgSalary)} / person
                  </p>
                </div>
              );
            })}
          </div>
        </motion.div>

        {/* Recruitment Funnel & Workforce Status */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.28, ease: EASE_SMOOTH }}
          className="flex flex-col justify-between gap-6 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs"
        >
          <div>
            <h2 className="text-base font-semibold text-slate-900">Recruitment pipeline funnel</h2>
            <p className="mt-0.5 text-xs text-slate-500">Active candidates across hiring stages</p>

            <div className="mt-5 space-y-3.5">
              {(data?.recruitmentFunnel || []).map((item, idx) => {
                const pct = item.count > 0 ? Math.max(12, Math.round((item.count / maxFunnel) * 100)) : 4;
                return (
                  <div key={item.stage} className="flex items-center gap-3">
                    <span className="w-20 shrink-0 text-xs font-semibold text-slate-600">
                      {STAGE_LABELS[item.stage] || item.stage}
                    </span>
                    <div className="h-6 flex-1 overflow-hidden rounded-lg bg-slate-100">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${pct}%` }}
                        transition={{ duration: 0.6, delay: 0.2 + idx * 0.06, ease: EASE_SMOOTH }}
                        className="flex h-full items-center justify-end rounded-lg bg-[#057A55] px-2 text-[11px] font-bold text-white"
                      >
                        {item.count}
                      </motion.div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Workforce Status Breakdown */}
          <div className="border-t border-slate-100 pt-5">
            <h3 className="text-xs font-semibold tracking-wider text-slate-400 uppercase">
              Workforce status breakdown
            </h3>
            <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {(data?.statusBreakdown || []).map((st) => (
                <div
                  key={st.status}
                  className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2.5 text-center"
                >
                  <p className="text-lg font-bold text-slate-900">{st.count}</p>
                  <p className="text-[11px] font-medium text-slate-500 capitalize">
                    {st.status.replace('_', ' ').toLowerCase()}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </motion.div>
      </div>
    </PageTransition>
  );
}
