import { AnimatePresence, motion } from 'framer-motion';
import { CalendarPlus } from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Modal } from '../components/Modal';
import {
  AnimatedNumber,
  EASE_SMOOTH,
  PageTransition,
  SkeletonCard,
} from '../components/MotionPrimitives';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api, getApiErrorMessage } from '../lib/api';
import { formatDateRange } from '../lib/format';
import type { EmployeeItem, LeaveRequestItem, LeaveStatus, LeaveType } from '../types/hrnest';

interface LeaveResponse {
  summary: {
    pending: number;
    approvedThisMonth: number;
    rejected: number;
  };
  requests: LeaveRequestItem[];
}

const LEAVE_LABELS: Record<LeaveType, string> = {
  ANNUAL: 'Annual leave',
  SICK: 'Sick leave',
  CASUAL: 'Casual leave',
  UNPAID: 'Unpaid leave',
};

export function LeavePage() {
  const { user, isAdminOrHR } = useAuth();
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [filter, setFilter] = useState<'PENDING' | 'APPROVED' | 'REJECTED' | 'ALL'>('PENDING');
  const [data, setData] = useState<LeaveResponse | null>(null);
  const [employees, setEmployees] = useState<EmployeeItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionId, setActionId] = useState<string | null>(null);

  const [applyOpen, setApplyOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState(() => {
    const today = new Date().toISOString().slice(0, 10);
    return {
      employeeId: '',
      leaveType: 'ANNUAL' as LeaveType,
      startDate: today,
      endDate: today,
      reason: '',
    };
  });

  const fetchLeaves = useCallback(async () => {
    setError('');
    try {
      const [leaveRes, empRes] = await Promise.all([
        api.get<LeaveResponse>('/leave', {
          params: filter !== 'ALL' ? { status: filter } : undefined,
        }),
        isAdminOrHR
          ? api.get<{ employees: EmployeeItem[] }>('/employees')
          : Promise.resolve({ data: { employees: [] } }),
      ]);
      setData(leaveRes.data);
      setEmployees(empRes.data.employees);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load leave requests'));
    } finally {
      setLoading(false);
    }
  }, [filter, isAdminOrHR]);

  useEffect(() => {
    void fetchLeaves();
  }, [fetchLeaves]);

  useEffect(() => {
    if (searchParams.get('action') === 'apply') {
      setForm((prev) => ({ ...prev, employeeId: user?.employeeId || employees[0]?.id || '' }));
      setApplyOpen(true);
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, user, employees, setSearchParams]);

  const handleReview = async (
    req: LeaveRequestItem,
    status: Extract<LeaveStatus, 'APPROVED' | 'REJECTED'>
  ) => {
    setActionId(req.id);
    try {
      await api.patch(`/leave/${req.id}/status`, { status });
      showToast(
        status === 'APPROVED'
          ? `Approved ${req.employee.fullName}'s leave request`
          : `Rejected ${req.employee.fullName}'s leave request`,
        status === 'APPROVED' ? 'success' : 'info'
      );
      await fetchLeaves();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to update leave status'), 'error');
    } finally {
      setActionId(null);
    }
  };

  const handleApply = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post('/leave', {
        ...(isAdminOrHR && form.employeeId ? { employeeId: form.employeeId } : {}),
        leaveType: form.leaveType,
        startDate: form.startDate,
        endDate: form.endDate,
        reason: form.reason || null,
      });
      showToast('Leave request submitted!', 'success');
      setApplyOpen(false);
      const today = new Date().toISOString().slice(0, 10);
      setForm({
        employeeId: user?.employeeId || '',
        leaveType: 'ANNUAL',
        startDate: today,
        endDate: today,
        reason: '',
      });
      setFilter('PENDING');
      await fetchLeaves();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to submit leave request'), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const sectionTitle =
    filter === 'PENDING'
      ? 'Pending requests'
      : filter === 'APPROVED'
        ? 'Approved requests'
        : filter === 'REJECTED'
          ? 'Rejected requests'
          : 'All leave requests';

  return (
    <PageTransition>
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Leave</h1>
          <p className="mt-1 text-sm text-slate-500">Review and manage time-off requests</p>
        </div>
        <motion.button
          whileTap={{ scale: 0.97 }}
          type="button"
          onClick={() => {
            setForm((prev) => ({ ...prev, employeeId: user?.employeeId || employees[0]?.id || '' }));
            setApplyOpen(true);
          }}
          className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#057A55] px-5 py-2.5 text-sm font-semibold text-white shadow-sm shadow-emerald-900/15 transition-colors hover:bg-[#046C4E] sm:w-auto"
        >
          <CalendarPlus className="h-4 w-4" />
          Apply for leave
        </motion.button>
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {loading
          ? Array.from({ length: 3 }).map((_, i) => <SkeletonCard key={i} lines={2} />)
          : [
              { label: 'Pending', value: data?.summary.pending ?? 0 },
              { label: 'Approved this month', value: data?.summary.approvedThisMonth ?? 0 },
              { label: 'Rejected', value: data?.summary.rejected ?? 0 },
            ].map((card, idx) => (
              <motion.div
                key={card.label}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.28, delay: idx * 0.05, ease: EASE_SMOOTH }}
                className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs"
              >
                <p className="text-sm font-medium text-slate-500">{card.label}</p>
                <p className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
                  <AnimatedNumber value={card.value} />
                </p>
              </motion.div>
            ))}
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Filter Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-base font-bold text-slate-900">{sectionTitle}</h2>
        <div className="inline-flex w-full overflow-x-auto rounded-xl border border-slate-200 bg-white p-1 sm:w-auto">
          {(
            [
              { key: 'PENDING', label: 'Pending' },
              { key: 'APPROVED', label: 'Approved' },
              { key: 'REJECTED', label: 'Rejected' },
              { key: 'ALL', label: 'All' },
            ] as const
          ).map((tab) => {
            const active = filter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilter(tab.key)}
                className={`relative flex-1 cursor-pointer rounded-lg px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors sm:flex-initial ${
                  active ? 'text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="leave-filter-pill"
                    transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                    className="absolute inset-0 rounded-lg bg-[#057A55]"
                  />
                )}
                <span className="relative z-10">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Animated Request Cards */}
      <div className="space-y-3">
        <AnimatePresence mode="popLayout">
          {(data?.requests || []).map((req) => (
            <motion.div
              key={req.id}
              layout
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, x: 40, scale: 0.97 }}
              transition={{ duration: 0.25, ease: EASE_SMOOTH }}
              className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition-shadow hover:shadow-sm sm:flex-row sm:items-center"
            >
              <div>
                <p className="text-base font-semibold text-slate-900">{req.employee.fullName}</p>
                <p className="mt-1 text-sm text-slate-500">
                  {LEAVE_LABELS[req.leaveType]} · {formatDateRange(req.startDate, req.endDate)} ·{' '}
                  {req.days} {req.days === 1 ? 'day' : 'days'}
                </p>
                {req.reason && <p className="mt-1 text-xs text-slate-400">Reason: {req.reason}</p>}
              </div>

              {req.status === 'PENDING' && isAdminOrHR ? (
                <div className="flex items-center gap-2.5">
                  <motion.button
                    whileTap={{ scale: 0.96 }}
                    type="button"
                    disabled={actionId === req.id}
                    onClick={() => void handleReview(req, 'REJECTED')}
                    className="flex-1 cursor-pointer rounded-xl border border-rose-300 bg-white px-4 py-2 text-sm font-semibold text-rose-600 transition-colors hover:bg-rose-50 disabled:opacity-50 sm:flex-initial"
                  >
                    Reject
                  </motion.button>
                  <motion.button
                    whileTap={{ scale: 0.96 }}
                    type="button"
                    disabled={actionId === req.id}
                    onClick={() => void handleReview(req, 'APPROVED')}
                    className="flex-1 cursor-pointer rounded-xl bg-[#057A55] px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#046C4E] disabled:opacity-50 sm:flex-initial"
                  >
                    Approve
                  </motion.button>
                </div>
              ) : (
                <div>
                  <StatusBadge
                    label={
                      req.status === 'APPROVED'
                        ? 'Approved'
                        : req.status === 'REJECTED'
                          ? 'Rejected'
                          : 'Pending'
                    }
                    variant={
                      req.status === 'APPROVED'
                        ? 'green'
                        : req.status === 'REJECTED'
                          ? 'red'
                          : 'amber'
                    }
                  />
                </div>
              )}
            </motion.div>
          ))}
        </AnimatePresence>

        {!loading && (!data || data.requests.length === 0) && (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center text-sm text-slate-400">
            No {filter.toLowerCase()} leave requests found.
          </div>
        )}
      </div>

      {/* Apply Leave Modal */}
      <Modal
        open={applyOpen}
        onClose={() => setApplyOpen(false)}
        title="Apply for leave"
        subtitle="Submit a time-off request for review."
      >
        <form onSubmit={handleApply} className="space-y-4">
          {isAdminOrHR && (
            <div>
              <label className="block text-sm font-medium text-slate-700">Employee</label>
              <select
                required
                value={form.employeeId}
                onChange={(e) => setForm({ ...form, employeeId: e.target.value })}
                className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#057A55] focus:ring-2 focus:ring-[#057A55]/20 focus:outline-none"
              >
                <option value="">Select employee</option>
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.fullName} — {e.roleTitle}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-slate-700">Leave type</label>
            <select
              value={form.leaveType}
              onChange={(e) => setForm({ ...form, leaveType: e.target.value as LeaveType })}
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#057A55] focus:ring-2 focus:ring-[#057A55]/20 focus:outline-none"
            >
              <option value="ANNUAL">Annual leave</option>
              <option value="SICK">Sick leave</option>
              <option value="CASUAL">Casual leave</option>
              <option value="UNPAID">Unpaid leave</option>
            </select>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-slate-700">Start date</label>
              <input
                type="date"
                required
                value={form.startDate}
                onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#057A55] focus:ring-2 focus:ring-[#057A55]/20 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700">End date</label>
              <input
                type="date"
                required
                value={form.endDate}
                onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#057A55] focus:ring-2 focus:ring-[#057A55]/20 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700">Reason</label>
            <textarea
              rows={3}
              value={form.reason}
              onChange={(e) => setForm({ ...form, reason: e.target.value })}
              placeholder="Optional note for your manager"
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#057A55] focus:ring-2 focus:ring-[#057A55]/20 focus:outline-none"
            />
          </div>

          <div className="flex flex-col-reverse gap-2.5 pt-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => setApplyOpen(false)}
              className="cursor-pointer rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="cursor-pointer rounded-lg bg-[#057A55] px-5 py-2 text-sm font-semibold text-white hover:bg-[#046C4E] disabled:opacity-60"
            >
              {submitting ? 'Submitting...' : 'Submit request'}
            </button>
          </div>
        </form>
      </Modal>
    </PageTransition>
  );
}
