import { motion } from 'framer-motion';
import {
  ArrowUpRight,
  Briefcase,
  CalendarClock,
  CalendarDays,
  UserCheck,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnnouncementsWidget } from '../components/AnnouncementsWidget';
import { EmployeeFormModal } from '../components/EmployeeFormModal';
import {
  AnimatedNumber,
  EASE_SMOOTH,
  PageTransition,
  SkeletonCard,
} from '../components/MotionPrimitives';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api, getApiErrorMessage } from '../lib/api';
import type { DepartmentItem } from '../types/hrnest';

interface DashboardData {
  stats: {
    totalEmployees: number;
    newThisMonth: number;
    presentToday: number;
    attendanceRate: number;
    onLeaveCount: number;
    pendingLeaveRequests: number;
    openPositions: number;
    totalCandidates: number;
  };
  headcountGrowth: { month: string; count: number }[];
  byDepartment: { id: string; name: string; count: number }[];
}

export function DashboardPage() {
  const { user, isAdminOrHR } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [data, setData] = useState<DashboardData | null>(null);
  const [departments, setDepartments] = useState<DepartmentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);

  const fetchDashboard = useCallback(async () => {
    setError('');
    try {
      const [dashRes, deptRes] = await Promise.all([
        api.get<DashboardData>('/dashboard'),
        api.get<{ departments: DepartmentItem[] }>('/departments'),
      ]);
      setData(dashRes.data);
      setDepartments(deptRes.data.departments);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load dashboard data'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchDashboard();
  }, [fetchDashboard]);

  const firstName = user?.fullName?.split(' ')[0] || 'there';
  const maxGrowth = Math.max(1, ...(data?.headcountGrowth.map((g) => g.count) || [1]));
  const maxDept = Math.max(1, ...(data?.byDepartment.map((d) => d.count) || [1]));

  const statCards = [
    {
      label: 'Total employees',
      value: data?.stats.totalEmployees ?? 0,
      sub: `+${data?.stats.newThisMonth ?? 0} this month`,
      icon: Users,
      to: '/employees',
    },
    {
      label: 'Present today',
      value: data?.stats.presentToday ?? 0,
      sub: `${data?.stats.attendanceRate ?? 0}% attendance`,
      icon: UserCheck,
      to: '/attendance',
    },
    {
      label: 'On leave',
      value: data?.stats.onLeaveCount ?? 0,
      sub: `${data?.stats.pendingLeaveRequests ?? 0} pending requests`,
      icon: CalendarDays,
      to: '/leave',
    },
    {
      label: 'Open positions',
      value: data?.stats.openPositions ?? 0,
      sub: `${data?.stats.totalCandidates ?? 0} candidates`,
      icon: Briefcase,
      to: '/recruitment',
    },
  ];

  return (
    <PageTransition>
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Good morning, {firstName}. Here is your workforce today.
          </p>
        </div>
        {isAdminOrHR && (
          <motion.button
            whileTap={{ scale: 0.97 }}
            type="button"
            onClick={() => setShowAddModal(true)}
            className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#057A55] px-5 py-2.5 text-sm font-semibold text-white shadow-sm shadow-emerald-900/15 transition-colors hover:bg-[#046C4E] sm:w-auto"
          >
            <UserPlus className="h-4 w-4" />
            Add employee
          </motion.button>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* KPI Stat Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {loading
          ? Array.from({ length: 4 }).map((_, i) => <SkeletonCard key={i} />)
          : statCards.map((card, index) => {
              const Icon = card.icon;
              return (
                <motion.button
                  key={card.label}
                  type="button"
                  onClick={() => navigate(card.to)}
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.32, delay: index * 0.06, ease: EASE_SMOOTH }}
                  whileHover={{ y: -3 }}
                  className="group cursor-pointer rounded-2xl border border-slate-200/80 bg-white p-5 text-left shadow-xs transition-shadow hover:border-emerald-200 hover:shadow-md"
                >
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-medium text-slate-500">{card.label}</p>
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-[#057A55] transition-colors group-hover:bg-[#057A55] group-hover:text-white">
                      <Icon className="h-4 w-4" />
                    </div>
                  </div>
                  <p className="mt-2.5 text-3xl font-bold tracking-tight text-slate-900">
                    <AnimatedNumber value={card.value} />
                  </p>
                  <div className="mt-2 flex items-center justify-between">
                    <p className="text-xs font-medium text-[#057A55]">{card.sub}</p>
                    <ArrowUpRight className="h-3.5 w-3.5 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#057A55]" />
                  </div>
                </motion.button>
              );
            })}
      </div>

      {/* Charts & Breakdown */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* Headcount Growth Bar Chart */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.16, ease: EASE_SMOOTH }}
          className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs lg:col-span-2"
        >
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Headcount growth</h2>
              <p className="mt-0.5 text-xs text-slate-400">Last 6 months cumulative workforce</p>
            </div>
            <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-[#057A55]">
              Active trend
            </span>
          </div>

          <div className="mt-8 flex h-60 items-end justify-between gap-3 sm:gap-5">
            {(data?.headcountGrowth || []).map((item, idx) => {
              const heightPct = Math.max(14, Math.round((item.count / maxGrowth) * 100));
              const isLatest = idx === (data?.headcountGrowth.length || 1) - 1;
              return (
                <div
                  key={item.month}
                  className="group flex h-full flex-1 flex-col items-center justify-end"
                >
                  <div className="relative flex w-full flex-1 items-end justify-center">
                    <motion.div
                      initial={{ height: 0, opacity: 0.5 }}
                      animate={{ height: `${heightPct}%`, opacity: 1 }}
                      transition={{
                        duration: 0.65,
                        delay: 0.2 + idx * 0.07,
                        ease: EASE_SMOOTH,
                      }}
                      className={`relative w-full max-w-[54px] rounded-t-lg transition-colors ${
                        isLatest
                          ? 'bg-gradient-to-t from-[#046C4E] to-[#10B981]'
                          : 'bg-[#057A55] group-hover:bg-[#046C4E]'
                      }`}
                    >
                      <span className="pointer-events-none absolute -top-7 left-1/2 -translate-x-1/2 rounded-md bg-slate-900 px-2 py-0.5 text-xs font-semibold text-white opacity-0 shadow-sm transition-opacity group-hover:opacity-100">
                        {item.count}
                      </span>
                    </motion.div>
                  </div>
                  <span
                    className={`mt-3 text-xs font-medium ${
                      isLatest ? 'font-semibold text-slate-900' : 'text-slate-500'
                    }`}
                  >
                    {item.month}
                  </span>
                </div>
              );
            })}
            {!loading && (!data || data.headcountGrowth.length === 0) && (
              <p className="w-full text-center text-sm text-slate-400">No headcount data yet.</p>
            )}
          </div>
        </motion.div>

        {/* By Department */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.22, ease: EASE_SMOOTH }}
          className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">By department</h2>
            <button
              type="button"
              onClick={() => navigate('/departments')}
              className="cursor-pointer text-xs font-semibold text-[#057A55] hover:text-[#046C4E]"
            >
              View all
            </button>
          </div>
          <div className="mt-6 space-y-5">
            {(data?.byDepartment || []).map((dept, idx) => {
              const pct = Math.max(8, Math.round((dept.count / maxDept) * 100));
              return (
                <div key={dept.id}>
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-medium text-slate-800">{dept.name}</span>
                    <span className="font-semibold text-slate-600">{dept.count}</span>
                  </div>
                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-emerald-50">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${pct}%` }}
                      transition={{ duration: 0.65, delay: 0.25 + idx * 0.08, ease: EASE_SMOOTH }}
                      className="h-full rounded-full bg-[#057A55]"
                    />
                  </div>
                </div>
              );
            })}
            {!loading && (!data || data.byDepartment.length === 0) && (
              <p className="text-sm text-slate-400">No departments created yet.</p>
            )}
          </div>
        </motion.div>
      </div>

      {/* Company Announcements Notice Board */}
      <AnnouncementsWidget />

      {/* Quick Actions Strip */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, delay: 0.28, ease: EASE_SMOOTH }}
        className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
      >
        {[
          { label: 'Mark attendance', desc: 'Check in or view shifts', icon: CalendarClock, to: '/attendance' },
          { label: 'Review leave requests', desc: `${data?.stats.pendingLeaveRequests ?? 0} awaiting action`, icon: CalendarDays, to: '/leave' },
          { label: 'Process payroll', desc: 'Generate BDT payslips', icon: Wallet, to: '/payroll' },
          { label: 'Hiring pipeline', desc: `${data?.stats.openPositions ?? 0} open roles`, icon: Briefcase, to: '/recruitment' },
        ].map((action) => {
          const Icon = action.icon;
          return (
            <button
              key={action.label}
              type="button"
              onClick={() => navigate(action.to)}
              className="group flex cursor-pointer items-center gap-3.5 rounded-2xl border border-slate-200/80 bg-white px-4 py-3.5 text-left transition-all hover:border-emerald-200 hover:shadow-sm"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600 transition-colors group-hover:bg-emerald-50 group-hover:text-[#057A55]">
                <Icon className="h-4.5 w-4.5" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-slate-900">{action.label}</p>
                <p className="truncate text-xs text-slate-500">{action.desc}</p>
              </div>
            </button>
          );
        })}
      </motion.div>

      <EmployeeFormModal
        open={showAddModal}
        onClose={() => setShowAddModal(false)}
        onSaved={() => {
          showToast('Employee added to your organization!', 'success');
          void fetchDashboard();
        }}
        departments={departments}
      />
    </PageTransition>
  );
}
