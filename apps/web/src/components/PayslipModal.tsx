import { Printer } from 'lucide-react';
import { formatBDT } from '../lib/format';
import type { PayrollItem } from '../types/hrnest';
import { BrandLogo } from './BrandLogo';
import { Modal } from './Modal';
import { StatusBadge } from './StatusBadge';

interface PayslipModalProps {
  record: PayrollItem | null;
  companyName: string;
  monthLabel: string;
  year: number;
  onClose: () => void;
}

export function PayslipModal({
  record,
  companyName,
  monthLabel,
  year,
  onClose,
}: PayslipModalProps) {
  if (!record) return null;

  const gross = record.basicSalary + record.allowances;

  return (
    <Modal
      open={Boolean(record)}
      onClose={onClose}
      title="Salary payslip"
      subtitle={`${monthLabel} ${year} · ${record.employee.fullName}`}
      maxWidthClass="max-w-xl"
    >
      <div className="payslip-print-area space-y-5">
        {/* Payslip Header */}
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <BrandLogo theme="light" size="sm" animated={false} />
            <p className="mt-2 text-sm font-semibold text-slate-900">{companyName}</p>
            <p className="text-xs text-slate-500">
              Pay Period: {monthLabel} {year}
            </p>
          </div>
          <div className="text-right">
            <StatusBadge
              label={record.status === 'PAID' ? 'Paid' : 'Pending'}
              variant={record.status === 'PAID' ? 'green' : 'amber'}
            />
            {record.paidAt && (
              <p className="mt-1.5 text-[11px] text-slate-400">
                Disbursed {new Date(record.paidAt).toLocaleDateString()}
              </p>
            )}
          </div>
        </div>

        {/* Employee Details */}
        <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 text-xs sm:text-sm">
          <div>
            <p className="text-slate-400">Employee</p>
            <p className="mt-0.5 font-semibold text-slate-900">{record.employee.fullName}</p>
          </div>
          <div>
            <p className="text-slate-400">Employee ID</p>
            <p className="mt-0.5 font-semibold text-slate-900">{record.employee.employeeCode}</p>
          </div>
          <div>
            <p className="text-slate-400">Role</p>
            <p className="mt-0.5 font-medium text-slate-800">{record.employee.roleTitle}</p>
          </div>
          <div>
            <p className="text-slate-400">Department</p>
            <p className="mt-0.5 font-medium text-slate-800">
              {record.employee.department?.name || 'General'}
            </p>
          </div>
        </div>

        {/* Earnings & Deductions */}
        <div className="overflow-hidden rounded-xl border border-slate-200">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50 text-xs font-semibold text-slate-500">
              <tr>
                <th className="px-4 py-2.5 text-left">Component</th>
                <th className="px-4 py-2.5 text-right">Amount (BDT)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              <tr>
                <td className="px-4 py-3 text-slate-700">Basic Salary</td>
                <td className="px-4 py-3 text-right font-medium text-slate-900">
                  {formatBDT(record.basicSalary)}
                </td>
              </tr>
              <tr>
                <td className="px-4 py-3 text-slate-700">Allowances (House, Medical, Transport)</td>
                <td className="px-4 py-3 text-right font-medium text-emerald-700">
                  + {formatBDT(record.allowances)}
                </td>
              </tr>
              <tr className="bg-slate-50/60">
                <td className="px-4 py-2.5 font-medium text-slate-700">Gross Earnings</td>
                <td className="px-4 py-2.5 text-right font-semibold text-slate-900">
                  {formatBDT(gross)}
                </td>
              </tr>
              <tr>
                <td className="px-4 py-3 text-slate-700">Deductions (Income Tax & Provident Fund)</td>
                <td className="px-4 py-3 text-right font-medium text-rose-600">
                  − {formatBDT(record.deductions)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Net Payable Banner */}
        <div className="flex items-center justify-between rounded-xl bg-[#0F172A] px-5 py-4 text-white">
          <div>
            <p className="text-xs font-medium text-slate-300">Net Payable Amount</p>
            <p className="text-[11px] text-slate-400">Computer-generated payslip via HRNest</p>
          </div>
          <p className="text-2xl font-bold tracking-tight text-[#34D399]">
            {formatBDT(record.netPay)}
          </p>
        </div>
      </div>

      {/* Print Footer */}
      <div className="no-print mt-5 flex flex-col-reverse gap-2.5 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
        <button
          type="button"
          onClick={onClose}
          className="cursor-pointer rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          Close
        </button>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#057A55] px-5 py-2 text-sm font-semibold text-white hover:bg-[#046C4E]"
        >
          <Printer className="h-4 w-4" />
          Print / Save PDF
        </button>
      </div>
    </Modal>
  );
}
