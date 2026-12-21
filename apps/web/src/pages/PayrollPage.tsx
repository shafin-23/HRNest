import { motion } from 'framer-motion';
import { Download, FileText, Play } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import {
  AnimatedNumber,
  EASE_SMOOTH,
  PageTransition,
  SkeletonCard,
  SkeletonTable,
} from '../components/MotionPrimitives';
import { PayslipModal } from '../components/PayslipModal';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api, getApiErrorMessage } from '../lib/api';
import { exportToCsv } from '../lib/csv';
import { formatBDT, formatBDTCompact } from '../lib/format';
import type { PayrollItem } from '../types/hrnest';

interface PayrollResponse {
  month: number;
  year: number;
  summary: {
    totalPayout: number;
    totalDeductions: number;
    employeeCount: number;
    paidCount: number;
    pendingCount: number;
  };
  records: PayrollItem[];
}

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

export function PayrollPage() {
  const { company, isAdminOrHR } = useAuth();
  const { showToast } = useToast();
  const [month, setMonth] = useState(() => new Date().getMonth() + 1);
  const [year, setYear] = useState(() => new Date().getFullYear());
  const [data, setData] = useState<PayrollResponse | null>(null);
  const [payslipRecord, setPayslipRecord] = useState<PayrollItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState('');

  const fetchPayroll = useCallback(async () => {
    setError('');
    try {
      const res = await api.get<PayrollResponse>('/payroll', { params: { month, year } });
      setData(res.data);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load payroll records'));
    } finally {
      setLoading(false);
    }
  }, [month, year]);

  useEffect(() => {
    void fetchPayroll();
  }, [fetchPayroll]);

  const handleRunPayroll = async () => {
    setRunning(true);
    try {
      const res = await api.post<{ message: string }>('/payroll/run', {
        month,
        year,
        markAllPaid: true,
      });
      showToast(res.data.message, 'success');
      await fetchPayroll();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to run payroll'), 'error');
    } finally {
      setRunning(false);
    }
  };

  const handleMarkPaid = async (row: PayrollItem) => {
    try {
      await api.patch(`/payroll/${row.id}`, { status: 'PAID' });
      showToast(`Marked ${row.employee.fullName} as Paid`, 'success');
      await fetchPayroll();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to update payroll status'), 'error');
    }
  };

  const handleExportCsv = () => {
    const rows = data?.records || [];
    exportToCsv(
      `hrnest-payroll-${MONTHS[month - 1].toLowerCase()}-${year}.csv`,
      ['Employee', 'Code', 'Basic (BDT)', 'Allowances (BDT)', 'Deductions (BDT)', 'Net Pay (BDT)', 'Status'],
      rows.map((r) => [
        r.employee.fullName,
        r.employee.employeeCode,
        r.basicSalary,
        r.allowances,
        r.deductions,
        r.netPay,
        r.status,
      ])
    );
    showToast(`Exported ${MONTHS[month - 1]} ${year} payroll CSV`, 'info');
  };

  return (
    <PageTransition>
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Payroll</h1>
          <p className="mt-1 text-sm text-slate-500">
            {MONTHS[month - 1]} {year} cycle · Click any row to preview printable payslip
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={month}
            onChange={(e) => setMonth(Number(e.target.value))}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 focus:border-[#057A55] focus:outline-none"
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
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 focus:border-[#057A55] focus:outline-none"
          >
            {[year - 1, year, year + 1].map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={!data?.records.length}
            onClick={handleExportCsv}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            CSV
          </button>
          {isAdminOrHR && (
            <motion.button
              whileTap={{ scale: 0.97 }}
              type="button"
              disabled={running}
              onClick={() => void handleRunPayroll()}
              className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#057A55] px-5 py-2 text-sm font-semibold text-white shadow-sm shadow-emerald-900/15 transition-colors hover:bg-[#046C4E] disabled:opacity-60 sm:flex-initial"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              {running ? 'Running...' : 'Run payroll'}
            </motion.button>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Stat Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {loading ? (
          Array.from({ length: 3 }).map((_, i) => <SkeletonCard key={i} />)
        ) : (
          <>
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.28, ease: EASE_SMOOTH }}
              className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs"
            >
              <p className="text-sm font-medium text-slate-500">Total payout</p>
              <p className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
                <AnimatedNumber
                  value={data?.summary.totalPayout ?? 0}
                  formatter={formatBDTCompact}
                />
              </p>
              <p className="mt-2 text-xs text-slate-500">
                {data?.summary.employeeCount ?? 0} employees
              </p>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.28, delay: 0.06, ease: EASE_SMOOTH }}
              className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs"
            >
              <p className="text-sm font-medium text-slate-500">Deductions</p>
              <p className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
                <AnimatedNumber
                  value={data?.summary.totalDeductions ?? 0}
                  formatter={formatBDTCompact}
                />
              </p>
              <p className="mt-2 text-xs text-slate-500">Tax and provident fund</p>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.28, delay: 0.12, ease: EASE_SMOOTH }}
              className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs"
            >
              <p className="text-sm font-medium text-slate-500">Processed</p>
              <p className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
                <AnimatedNumber value={data?.summary.paidCount ?? 0} />
              </p>
              <p className="mt-2 text-xs text-slate-500">
                {data?.summary.pendingCount ?? 0} pending
              </p>
            </motion.div>
          </>
        )}
      </div>

      {/* Payroll Table */}
      {loading ? (
        <SkeletonTable rows={5} cols={6} />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200/80 text-left">
              <thead>
                <tr className="bg-slate-50/60 text-xs font-semibold tracking-wide text-slate-500">
                  <th className="px-6 py-3.5">Employee</th>
                  <th className="px-6 py-3.5">Basic</th>
                  <th className="px-6 py-3.5">Allowances</th>
                  <th className="px-6 py-3.5">Deductions</th>
                  <th className="px-6 py-3.5">Net pay</th>
                  <th className="px-6 py-3.5">Status</th>
                  <th className="px-6 py-3.5 text-right">Payslip</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {(data?.records || []).map((row) => (
                  <tr
                    key={row.id}
                    onClick={() => setPayslipRecord(row)}
                    className="cursor-pointer transition-colors hover:bg-emerald-50/40"
                  >
                    <td className="px-6 py-4 font-medium whitespace-nowrap text-slate-900">
                      {row.employee.fullName}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-slate-600">
                      {formatBDT(row.basicSalary)}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-slate-600">
                      {formatBDT(row.allowances)}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-slate-600">
                      {formatBDT(row.deductions)}
                    </td>
                    <td className="px-6 py-4 font-semibold whitespace-nowrap text-slate-900">
                      {formatBDT(row.netPay)}
                    </td>
                    <td
                      className="px-6 py-4 whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="flex items-center gap-3">
                        <StatusBadge
                          label={row.status === 'PAID' ? 'Paid' : 'Pending'}
                          variant={row.status === 'PAID' ? 'green' : 'amber'}
                        />
                        {isAdminOrHR && row.status === 'PENDING' && (
                          <button
                            type="button"
                            onClick={() => void handleMarkPaid(row)}
                            className="cursor-pointer text-xs font-medium text-[#057A55] underline underline-offset-2 hover:text-[#046C4E]"
                          >
                            Mark paid
                          </button>
                        )}
                      </div>
                    </td>
                    <td
                      className="px-6 py-4 text-right whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => setPayslipRecord(row)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-emerald-300 hover:text-[#057A55]"
                      >
                        <FileText className="h-3.5 w-3.5" />
                        View
                      </button>
                    </td>
                  </tr>
                ))}
                {(!data || data.records.length === 0) && (
                  <tr>
                    <td colSpan={7} className="px-6 py-12 text-center text-sm text-slate-400">
                      No payroll records for {MONTHS[month - 1]} {year}. Click &ldquo;Run
                      payroll&rdquo; to generate this cycle.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <PayslipModal
        record={payslipRecord}
        companyName={company?.name || 'Acme Ltd.'}
        monthLabel={MONTHS[month - 1]}
        year={year}
        onClose={() => setPayslipRecord(null)}
      />
    </PageTransition>
  );
}
