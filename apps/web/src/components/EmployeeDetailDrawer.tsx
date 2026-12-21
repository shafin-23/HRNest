import { AnimatePresence, motion } from 'framer-motion';
import {
  Building2,
  Calendar,
  Hash,
  Mail,
  Pencil,
  Phone,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { useEffect } from 'react';
import { formatBDT, getInitials } from '../lib/format';
import type { EmployeeItem, EmployeeStatus } from '../types/hrnest';
import { StatusBadge } from './StatusBadge';

interface EmployeeDetailDrawerProps {
  employee: EmployeeItem | null;
  onClose: () => void;
  canManage: boolean;
  onEdit: (emp: EmployeeItem) => void;
  onDelete: (emp: EmployeeItem) => void;
}

const STATUS_META: Record<
  EmployeeStatus,
  { label: string; variant: 'green' | 'amber' | 'slate' | 'red' }
> = {
  ACTIVE: { label: 'Active', variant: 'green' },
  ON_LEAVE: { label: 'On leave', variant: 'amber' },
  PROBATION: { label: 'Probation', variant: 'slate' },
  INACTIVE: { label: 'Inactive', variant: 'red' },
};

export function EmployeeDetailDrawer({
  employee,
  onClose,
  canManage,
  onEdit,
  onDelete,
}: EmployeeDetailDrawerProps) {
  useEffect(() => {
    if (!employee) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [employee, onClose]);

  const netPay = employee
    ? Math.max(0, employee.baseSalary + employee.allowances - employee.deductions)
    : 0;
  const statusInfo = employee ? STATUS_META[employee.status] || STATUS_META.ACTIVE : STATUS_META.ACTIVE;

  return (
    <AnimatePresence>
      {employee && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px]"
            onClick={onClose}
          />
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 360, damping: 34 }}
            className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col bg-white shadow-2xl"
          >
            {/* Header */}
            <div className="flex items-start justify-between border-b border-slate-100 bg-[#0F172A] px-6 py-6 text-white">
              <div className="flex items-center gap-4">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#057A55] text-lg font-bold text-white ring-4 ring-emerald-400/20">
                  {getInitials(employee.fullName)}
                </div>
                <div>
                  <h2 className="text-lg font-bold text-white">{employee.fullName}</h2>
                  <p className="text-sm text-slate-300">{employee.roleTitle}</p>
                  <div className="mt-2">
                    <StatusBadge label={statusInfo.label} variant={statusInfo.variant} />
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
                aria-label="Close employee profile"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 space-y-6 overflow-y-auto p-6">
              <div>
                <h3 className="text-xs font-semibold tracking-wider text-slate-400 uppercase">
                  Profile details
                </h3>
                <div className="mt-3 space-y-3 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 text-sm">
                  <div className="flex items-center gap-3 text-slate-700">
                    <Hash className="h-4 w-4 text-slate-400" />
                    <span className="text-slate-500">Employee ID:</span>
                    <span className="ml-auto font-semibold text-slate-900">
                      {employee.employeeCode}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 text-slate-700">
                    <Building2 className="h-4 w-4 text-slate-400" />
                    <span className="text-slate-500">Department:</span>
                    <span className="ml-auto font-semibold text-slate-900">
                      {employee.department?.name || 'Unassigned'}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 text-slate-700">
                    <Mail className="h-4 w-4 text-slate-400" />
                    <span className="text-slate-500">Email:</span>
                    <span className="ml-auto truncate font-medium text-slate-900">
                      {employee.email}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 text-slate-700">
                    <Phone className="h-4 w-4 text-slate-400" />
                    <span className="text-slate-500">Phone:</span>
                    <span className="ml-auto font-medium text-slate-900">
                      {employee.phone || 'Not provided'}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 text-slate-700">
                    <Calendar className="h-4 w-4 text-slate-400" />
                    <span className="text-slate-500">Joined:</span>
                    <span className="ml-auto font-medium text-slate-900">
                      {new Date(employee.joinDate).toLocaleDateString('en-US', {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                      })}
                    </span>
                  </div>
                </div>
              </div>

              {/* Compensation Breakdown */}
              <div>
                <h3 className="flex items-center gap-1.5 text-xs font-semibold tracking-wider text-slate-400 uppercase">
                  <Wallet className="h-3.5 w-3.5" /> Monthly compensation
                </h3>
                <div className="mt-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs">
                  <div className="space-y-2.5 text-sm">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">Basic salary</span>
                      <span className="font-medium text-slate-800">
                        {formatBDT(employee.baseSalary)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">Allowances</span>
                      <span className="font-medium text-emerald-700">
                        + {formatBDT(employee.allowances)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">Deductions (Tax & PF)</span>
                      <span className="font-medium text-rose-600">
                        − {formatBDT(employee.deductions)}
                      </span>
                    </div>
                    <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3">
                      <span className="font-semibold text-slate-900">Net monthly pay</span>
                      <span className="text-lg font-bold text-[#057A55]">
                        {formatBDT(netPay)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Footer Actions */}
            {canManage && (
              <div className="flex items-center gap-3 border-t border-slate-100 bg-slate-50/70 px-6 py-4">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onEdit(employee);
                  }}
                  className="inline-flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#057A55] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#046C4E]"
                >
                  <Pencil className="h-4 w-4" />
                  Edit profile
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onDelete(employee);
                  }}
                  className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-white px-4 py-2.5 text-sm font-semibold text-rose-600 transition-colors hover:bg-rose-50"
                >
                  <Trash2 className="h-4 w-4" />
                  Delete
                </button>
              </div>
            )}
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
