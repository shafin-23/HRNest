import { motion } from 'framer-motion';
import {
  CheckCircle2,
  Circle,
  FileCheck2,
  Laptop,
  Plus,
  ShieldOff,
  Trash2,
  UserCheck,
  UserMinus,
  Users,
} from 'lucide-react';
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
import { formatBDT, getInitials } from '../lib/format';
import type {
  OffboardingCaseItem,
  OnboardingCategory,
  OnboardingPlan,
  OnboardingTaskItem,
  SettlementStatus,
} from '../types/hrnest';

interface OnboardingResponse {
  summary: {
    activePlans: number;
    completedPlans: number;
    totalTasks: number;
    completedTasks: number;
    overallProgress: number;
  };
  plans: OnboardingPlan[];
  availableEmployees: {
    id: string;
    fullName: string;
    employeeCode: string;
    roleTitle: string;
    department?: { name: string; head?: { fullName: string } | null } | null;
  }[];
}

interface OffboardingResponse {
  summary: {
    totalCases: number;
    inProgress: number;
    settled: number;
    deactivated: number;
  };
  cases: OffboardingCaseItem[];
}

const CAT_META: Record<OnboardingCategory, { label: string; icon: typeof UserCheck; cls: string }> = {
  WELCOME: { label: 'Welcome', icon: UserCheck, cls: 'bg-emerald-100 text-emerald-700' },
  DOCUMENT: { label: 'Documents', icon: FileCheck2, cls: 'bg-sky-100 text-sky-700' },
  DEPARTMENT_MANAGER: { label: 'Dept & Manager', icon: Users, cls: 'bg-violet-100 text-violet-700' },
  EQUIPMENT: { label: 'Equipment', icon: Laptop, cls: 'bg-amber-100 text-amber-700' },
};

export function LifecyclePage() {
  const { isAdminOrHR } = useAuth();
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [tab, setTab] = useState<'onboarding' | 'offboarding'>(() =>
    searchParams.get('tab') === 'offboarding' ? 'offboarding' : 'onboarding'
  );
  const [onboarding, setOnboarding] = useState<OnboardingResponse | null>(null);
  const [offboarding, setOffboarding] = useState<OffboardingResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const [initModalOpen, setInitModalOpen] = useState(false);
  const [taskModalEmpId, setTaskModalEmpId] = useState<string | null>(null);
  const [resignModalOpen, setResignModalOpen] = useState(false);
  const [deactivateTarget, setDeactivateTarget] = useState<OffboardingCaseItem | null>(null);
  const [saving, setSaving] = useState(false);

  const [initForm, setInitForm] = useState({ employeeId: '', managerName: '', equipmentItem: '' });
  const [taskForm, setTaskForm] = useState({
    title: '',
    category: 'WELCOME' as OnboardingCategory,
    assignedTo: '',
    equipmentItem: '',
    dueDate: '',
  });
  const [resignForm, setResignForm] = useState(() => {
    const today = new Date().toISOString().slice(0, 10);
    const in30 = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
    return {
      employeeId: '',
      reason: '',
      resignationDate: today,
      lastWorkingDay: in30,
      settlementAmount: '',
    };
  });
  const [notesDraft, setNotesDraft] = useState<Record<string, string>>({});

  const fetchAll = useCallback(async () => {
    try {
      const [onRes, offRes] = await Promise.all([
        api.get<OnboardingResponse>('/lifecycle/onboarding'),
        api.get<OffboardingResponse>('/lifecycle/offboarding'),
      ]);
      setOnboarding(onRes.data);
      setOffboarding(offRes.data);
      const drafts: Record<string, string> = {};
      for (const c of offRes.data.cases) {
        drafts[c.id] = c.exitInterviewNotes || '';
      }
      setNotesDraft(drafts);
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to load lifecycle data'), 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void fetchAll();
  }, [fetchAll]);

  useEffect(() => {
    const t = searchParams.get('tab');
    if (t === 'offboarding' || t === 'onboarding') {
      setTab(t);
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const handleInitOnboarding = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.post<{ message: string }>('/lifecycle/onboarding/init', initForm);
      showToast(res.data.message, 'success');
      setInitModalOpen(false);
      setInitForm({ employeeId: '', managerName: '', equipmentItem: '' });
      await fetchAll();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to start onboarding'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskModalEmpId) return;
    setSaving(true);
    try {
      await api.post('/lifecycle/onboarding/tasks', {
        employeeId: taskModalEmpId,
        ...taskForm,
        dueDate: taskForm.dueDate || null,
      });
      showToast('Onboarding task added', 'success');
      setTaskModalEmpId(null);
      setTaskForm({ title: '', category: 'WELCOME', assignedTo: '', equipmentItem: '', dueDate: '' });
      await fetchAll();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to add task'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleTask = async (task: OnboardingTaskItem) => {
    try {
      await api.patch(`/lifecycle/onboarding/tasks/${task.id}`, { completed: !task.completed });
      await fetchAll();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to update task'), 'error');
    }
  };

  const handleDeleteTask = async (taskId: string) => {
    try {
      await api.delete(`/lifecycle/onboarding/tasks/${taskId}`);
      showToast('Task removed', 'info');
      await fetchAll();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to remove task'), 'error');
    }
  };

  const handleCreateOffboarding = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post('/lifecycle/offboarding', {
        employeeId: resignForm.employeeId,
        reason: resignForm.reason,
        resignationDate: resignForm.resignationDate,
        lastWorkingDay: resignForm.lastWorkingDay,
        settlementAmount: resignForm.settlementAmount ? Number(resignForm.settlementAmount) : null,
      });
      showToast('Offboarding case initiated', 'success');
      setResignModalOpen(false);
      setTab('offboarding');
      await fetchAll();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to submit resignation/offboarding'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateOffboarding = async (
    c: OffboardingCaseItem,
    patch: Record<string, unknown>,
    toastMsg?: string
  ) => {
    try {
      await api.patch(`/lifecycle/offboarding/${c.id}`, patch);
      if (toastMsg) showToast(toastMsg, 'success');
      await fetchAll();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to update offboarding case'), 'error');
    }
  };

  const handleDeactivate = async () => {
    if (!deactivateTarget) return;
    setSaving(true);
    try {
      await api.post(`/lifecycle/offboarding/${deactivateTarget.id}/deactivate`);
      showToast(`Deactivated ${deactivateTarget.employee.fullName}'s account`, 'info');
      setDeactivateTarget(null);
      await fetchAll();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to deactivate account'), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <PageTransition>
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Onboarding & Offboarding
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage employee welcome checklists, equipment, exit interviews, and final settlement
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isAdminOrHR && tab === 'onboarding' && (
            <motion.button
              whileTap={{ scale: 0.97 }}
              type="button"
              onClick={() => {
                setInitForm({
                  employeeId: onboarding?.availableEmployees[0]?.id || '',
                  managerName: '',
                  equipmentItem: 'Laptop + Office Access Badge',
                });
                setInitModalOpen(true);
              }}
              className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#057A55] px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#046C4E] sm:flex-initial"
            >
              <Plus className="h-4 w-4" />
              Start onboarding
            </motion.button>
          )}

          <motion.button
            whileTap={{ scale: 0.97 }}
            type="button"
            onClick={() => {
              setResignForm((prev) => ({
                ...prev,
                employeeId: onboarding?.availableEmployees[0]?.id || '',
              }));
              setResignModalOpen(true);
            }}
            className={`inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors sm:flex-initial ${
              tab === 'offboarding'
                ? 'bg-[#057A55] text-white hover:bg-[#046C4E]'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <UserMinus className="h-4 w-4" />
            Resignation request
          </motion.button>
        </div>
      </div>

      {/* Sliding Tab Switcher */}
      <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
        {(
          [
            { key: 'onboarding', label: `Onboarding (${onboarding?.plans.length ?? 0})`, icon: UserCheck },
            { key: 'offboarding', label: `Offboarding (${offboarding?.cases.length ?? 0})`, icon: UserMinus },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={`relative inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
                active ? 'text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="lifecycle-tab-pill"
                  transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                  className="absolute inset-0 rounded-lg bg-[#057A55]"
                />
              )}
              <Icon className="relative z-10 h-3.5 w-3.5" />
              <span className="relative z-10">{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* ONBOARDING TAB */}
      {tab === 'onboarding' ? (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {loading ? (
              Array.from({ length: 3 }).map((_, i) => <SkeletonCard key={i} lines={2} />)
            ) : (
              <>
                <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
                  <p className="text-sm font-medium text-slate-500">Active onboarding plans</p>
                  <p className="mt-2 text-3xl font-bold text-slate-900">
                    <AnimatedNumber value={onboarding?.summary.activePlans ?? 0} />
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
                  <p className="text-sm font-medium text-slate-500">Overall completion</p>
                  <p className="mt-2 text-3xl font-bold text-[#057A55]">
                    <AnimatedNumber
                      value={onboarding?.summary.overallProgress ?? 0}
                      formatter={(n) => `${n}%`}
                    />
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
                  <p className="text-sm font-medium text-slate-500">Tasks completed</p>
                  <p className="mt-2 text-3xl font-bold text-slate-900">
                    {onboarding?.summary.completedTasks ?? 0} / {onboarding?.summary.totalTasks ?? 0}
                  </p>
                </div>
              </>
            )}
          </div>

          <div className="space-y-5">
            {(onboarding?.plans || []).map((plan, idx) => (
              <motion.div
                key={plan.employee.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.28, delay: idx * 0.05, ease: EASE_SMOOTH }}
                className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs"
              >
                {/* Plan Header */}
                <div className="flex flex-col gap-4 border-b border-slate-100 bg-slate-50/60 p-5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-3.5">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#057A55] text-sm font-bold text-white">
                      {getInitials(plan.employee.fullName)}
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-bold text-slate-900">
                          {plan.employee.fullName}
                        </h3>
                        <StatusBadge
                          label={plan.progressPct === 100 ? 'Completed' : `${plan.progressPct}% Done`}
                          variant={plan.progressPct === 100 ? 'green' : 'amber'}
                        />
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {plan.employee.roleTitle} · {plan.employee.department?.name || 'Unassigned'}{' '}
                        {plan.employee.department?.head?.fullName
                          ? `· Manager: ${plan.employee.department.head.fullName}`
                          : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="w-36 sm:w-44">
                      <div className="flex justify-between text-[11px] font-semibold text-slate-500">
                        <span>Progress</span>
                        <span className="text-[#057A55]">
                          {plan.completedCount}/{plan.totalCount}
                        </span>
                      </div>
                      <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-emerald-50">
                        <motion.div
                          initial={{ width: 0 }}
                          animate={{ width: `${plan.progressPct}%` }}
                          transition={{ duration: 0.5, ease: EASE_SMOOTH }}
                          className="h-full rounded-full bg-[#057A55]"
                        />
                      </div>
                    </div>
                    {isAdminOrHR && (
                      <button
                        type="button"
                        onClick={() => setTaskModalEmpId(plan.employee.id)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Task
                      </button>
                    )}
                  </div>
                </div>

                {/* Tasks List */}
                <div className="divide-y divide-slate-100">
                  {plan.tasks.map((task) => {
                    const meta = CAT_META[task.category] || CAT_META.WELCOME;
                    return (
                      <div
                        key={task.id}
                        className="flex items-start justify-between gap-3 px-5 py-3.5 transition-colors hover:bg-slate-50/70"
                      >
                        <button
                          type="button"
                          onClick={() => void handleToggleTask(task)}
                          className="flex min-w-0 flex-1 cursor-pointer items-start gap-3 text-left"
                        >
                          {task.completed ? (
                            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#057A55]" />
                          ) : (
                            <Circle className="mt-0.5 h-5 w-5 shrink-0 text-slate-300" />
                          )}
                          <div className="min-w-0 flex-1">
                            <p
                              className={`text-sm font-medium ${
                                task.completed
                                  ? 'text-slate-400 line-through'
                                  : 'text-slate-900'
                              }`}
                            >
                              {task.title}
                            </p>
                            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px]">
                              <span className={`rounded-full px-2 py-0.5 font-semibold ${meta.cls}`}>
                                {meta.label}
                              </span>
                              {task.assignedTo && (
                                <span className="text-slate-500">Owner: {task.assignedTo}</span>
                              )}
                              {task.equipmentItem && (
                                <span className="rounded-md bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
                                  Equipment: {task.equipmentItem}
                                </span>
                              )}
                              {task.dueDate && (
                                <span className="text-slate-400">
                                  Due {new Date(task.dueDate).toLocaleDateString()}
                                </span>
                              )}
                            </div>
                          </div>
                        </button>

                        {isAdminOrHR && (
                          <button
                            type="button"
                            onClick={() => void handleDeleteTask(task.id)}
                            className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                            aria-label="Delete task"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </motion.div>
            ))}

            {!loading && (!onboarding || onboarding.plans.length === 0) && (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center text-sm text-slate-400">
                No active onboarding checklists yet. Click &ldquo;Start onboarding&rdquo; to launch one.
              </div>
            )}
          </div>
        </div>
      ) : (
        /* OFFBOARDING TAB */
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
              <p className="text-sm font-medium text-slate-500">Total cases</p>
              <p className="mt-2 text-3xl font-bold text-slate-900">
                {offboarding?.summary.totalCases ?? 0}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
              <p className="text-sm font-medium text-slate-500">Active exits</p>
              <p className="mt-2 text-3xl font-bold text-amber-600">
                {offboarding?.summary.inProgress ?? 0}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
              <p className="text-sm font-medium text-slate-500">Final settled</p>
              <p className="mt-2 text-3xl font-bold text-[#057A55]">
                {offboarding?.summary.settled ?? 0}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
              <p className="text-sm font-medium text-slate-500">Deactivated</p>
              <p className="mt-2 text-3xl font-bold text-slate-700">
                {offboarding?.summary.deactivated ?? 0}
              </p>
            </div>
          </div>

          <div className="space-y-5">
            {(offboarding?.cases || []).map((c) => {
              const assets = Array.isArray(c.assetsChecklist) ? c.assetsChecklist : [];
              const returnedCount = assets.filter((a) => a.returned).length;

              return (
                <div
                  key={c.id}
                  className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs"
                >
                  <div className="flex flex-col gap-3 border-b border-slate-100 bg-slate-50/60 p-5 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-bold text-slate-900">{c.employee.fullName}</h3>
                        <StatusBadge
                          label={c.accountDeactivated ? 'Account Deactivated' : 'In Offboarding'}
                          variant={c.accountDeactivated ? 'slate' : 'amber'}
                        />
                        <StatusBadge
                          label={`Settlement: ${c.settlementStatus.replace('_', ' ')}`}
                          variant={c.settlementStatus === 'SETTLED' ? 'green' : 'amber'}
                        />
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        {c.employee.roleTitle} · {c.employee.department?.name || 'General'} ·
                        Resigned {new Date(c.resignationDate).toLocaleDateString()} · Last day{' '}
                        <span className="font-semibold text-slate-700">
                          {new Date(c.lastWorkingDay).toLocaleDateString()}
                        </span>
                      </p>
                      <p className="mt-1 text-xs text-slate-500">Reason: {c.reason}</p>
                    </div>

                    {isAdminOrHR && !c.accountDeactivated && (
                      <button
                        type="button"
                        onClick={() => setDeactivateTarget(c)}
                        className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700"
                      >
                        <ShieldOff className="h-3.5 w-3.5" />
                        Deactivate account
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-5 p-5 lg:grid-cols-3">
                    {/* Asset Return Checklist */}
                    <div className="space-y-2.5">
                      <p className="text-xs font-semibold tracking-wider text-slate-400 uppercase">
                        Asset return checklist ({returnedCount}/{assets.length})
                      </p>
                      <div className="space-y-2">
                        {assets.map((asset) => (
                          <button
                            key={asset.id}
                            type="button"
                            disabled={!isAdminOrHR}
                            onClick={() => {
                              const nextAssets = assets.map((a) =>
                                a.id === asset.id ? { ...a, returned: !a.returned } : a
                              );
                              void handleUpdateOffboarding(c, { assetsChecklist: nextAssets });
                            }}
                            className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200/80 px-3 py-2 text-left text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:cursor-default"
                          >
                            {asset.returned ? (
                              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#057A55]" />
                            ) : (
                              <Circle className="h-4 w-4 shrink-0 text-slate-300" />
                            )}
                            <span className={asset.returned ? 'text-slate-400 line-through' : ''}>
                              {asset.label}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Exit Interview */}
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-semibold tracking-wider text-slate-400 uppercase">
                          Exit interview
                        </p>
                        <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-slate-700">
                          <input
                            type="checkbox"
                            disabled={!isAdminOrHR}
                            checked={c.exitInterviewDone}
                            onChange={(e) =>
                              void handleUpdateOffboarding(
                                c,
                                { exitInterviewDone: e.target.checked },
                                e.target.checked ? 'Exit interview marked completed' : undefined
                              )
                            }
                            className="h-4 w-4 accent-[#057A55]"
                          />
                          Completed
                        </label>
                      </div>
                      <textarea
                        rows={4}
                        disabled={!isAdminOrHR}
                        value={notesDraft[c.id] ?? ''}
                        onChange={(e) =>
                          setNotesDraft((prev) => ({ ...prev, [c.id]: e.target.value }))
                        }
                        placeholder="Record exit interview feedback..."
                        className="block w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#057A55] focus:outline-none"
                      />
                      {isAdminOrHR && (
                        <button
                          type="button"
                          onClick={() =>
                            void handleUpdateOffboarding(
                              c,
                              { exitInterviewNotes: notesDraft[c.id] ?? '' },
                              'Exit interview notes saved'
                            )
                          }
                          className="cursor-pointer rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          Save notes
                        </button>
                      )}
                    </div>

                    {/* Final Settlement */}
                    <div className="space-y-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-4">
                      <p className="text-xs font-semibold tracking-wider text-slate-400 uppercase">
                        Final settlement
                      </p>
                      <div>
                        <p className="text-xs text-slate-500">Estimated settlement amount</p>
                        <p className="mt-0.5 text-xl font-bold text-[#057A55]">
                          {c.settlementAmount ? formatBDT(c.settlementAmount) : 'Not calculated'}
                        </p>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-600">
                          Settlement status
                        </label>
                        <select
                          disabled={!isAdminOrHR}
                          value={c.settlementStatus}
                          onChange={(e) =>
                            void handleUpdateOffboarding(
                              c,
                              { settlementStatus: e.target.value as SettlementStatus },
                              'Final settlement status updated'
                            )
                          }
                          className="mt-1 block w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 focus:border-[#057A55] focus:outline-none"
                        >
                          <option value="PENDING">Pending</option>
                          <option value="IN_PROGRESS">In Progress</option>
                          <option value="SETTLED">Settled</option>
                        </select>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}

            {!loading && (!offboarding || offboarding.cases.length === 0) && (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center text-sm text-slate-400">
                No offboarding cases active.
              </div>
            )}
          </div>
        </div>
      )}

      {/* Start Onboarding Modal */}
      <Modal
        open={initModalOpen}
        onClose={() => setInitModalOpen(false)}
        title="Start employee onboarding"
        subtitle="Generates welcome, document submission, manager assignment, and equipment tasks."
      >
        <form onSubmit={handleInitOnboarding} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700">Employee</label>
            <select
              required
              value={initForm.employeeId}
              onChange={(e) => setInitForm({ ...initForm, employeeId: e.target.value })}
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#057A55] focus:outline-none"
            >
              <option value="">Select employee</option>
              {(onboarding?.availableEmployees || []).map((e) => (
                <option key={e.id} value={e.id}>
                  {e.fullName} — {e.roleTitle}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700">
              Reporting manager (optional)
            </label>
            <input
              type="text"
              value={initForm.managerName}
              onChange={(e) => setInitForm({ ...initForm, managerName: e.target.value })}
              placeholder="Defaults to Department Head"
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#057A55] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700">Equipment to assign</label>
            <input
              type="text"
              value={initForm.equipmentItem}
              onChange={(e) => setInitForm({ ...initForm, equipmentItem: e.target.value })}
              placeholder="MacBook Pro 14 + Office Access Badge"
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#057A55] focus:outline-none"
            />
          </div>
          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setInitModalOpen(false)}
              className="cursor-pointer rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="cursor-pointer rounded-lg bg-[#057A55] px-5 py-2 text-sm font-semibold text-white hover:bg-[#046C4E] disabled:opacity-60"
            >
              {saving ? 'Creating...' : 'Create checklist'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Add Custom Onboarding Task Modal */}
      <Modal
        open={Boolean(taskModalEmpId)}
        onClose={() => setTaskModalEmpId(null)}
        title="Add onboarding task"
        subtitle="Add a custom checklist or equipment assignment item."
      >
        <form onSubmit={handleAddTask} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700">Task title</label>
            <input
              type="text"
              required
              value={taskForm.title}
              onChange={(e) => setTaskForm({ ...taskForm, title: e.target.value })}
              placeholder="Configure GitHub & Slack workspace access"
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#057A55] focus:outline-none"
            />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-slate-700">Category</label>
              <select
                value={taskForm.category}
                onChange={(e) =>
                  setTaskForm({ ...taskForm, category: e.target.value as OnboardingCategory })
                }
                className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#057A55] focus:outline-none"
              >
                <option value="WELCOME">Welcome Checklist</option>
                <option value="DOCUMENT">Document Submission</option>
                <option value="DEPARTMENT_MANAGER">Dept & Manager</option>
                <option value="EQUIPMENT">Equipment Assignment</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700">Due date</label>
              <input
                type="date"
                value={taskForm.dueDate}
                onChange={(e) => setTaskForm({ ...taskForm, dueDate: e.target.value })}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#057A55] focus:outline-none"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-slate-700">Assigned owner</label>
              <input
                type="text"
                value={taskForm.assignedTo}
                onChange={(e) => setTaskForm({ ...taskForm, assignedTo: e.target.value })}
                placeholder="IT / HR / Manager"
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#057A55] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700">Equipment item</label>
              <input
                type="text"
                value={taskForm.equipmentItem}
                onChange={(e) => setTaskForm({ ...taskForm, equipmentItem: e.target.value })}
                placeholder="Optional device/asset"
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#057A55] focus:outline-none"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setTaskModalEmpId(null)}
              className="cursor-pointer rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="cursor-pointer rounded-lg bg-[#057A55] px-5 py-2 text-sm font-semibold text-white hover:bg-[#046C4E]"
            >
              Add task
            </button>
          </div>
        </form>
      </Modal>

      {/* Resignation / Offboarding Modal */}
      <Modal
        open={resignModalOpen}
        onClose={() => setResignModalOpen(false)}
        title="Initiate resignation / offboarding"
        subtitle="Creates exit interview, asset return checklist, and final settlement tracker."
      >
        <form onSubmit={handleCreateOffboarding} className="space-y-4">
          {isAdminOrHR && (
            <div>
              <label className="block text-sm font-medium text-slate-700">Employee</label>
              <select
                required
                value={resignForm.employeeId}
                onChange={(e) => setResignForm({ ...resignForm, employeeId: e.target.value })}
                className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#057A55] focus:outline-none"
              >
                <option value="">Select employee</option>
                {(onboarding?.availableEmployees || []).map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.fullName} — {e.roleTitle}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label className="block text-sm font-medium text-slate-700">Reason</label>
            <input
              type="text"
              required
              value={resignForm.reason}
              onChange={(e) => setResignForm({ ...resignForm, reason: e.target.value })}
              placeholder="Career progression / Relocation / Higher studies"
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#057A55] focus:outline-none"
            />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-slate-700">Resignation date</label>
              <input
                type="date"
                required
                value={resignForm.resignationDate}
                onChange={(e) => setResignForm({ ...resignForm, resignationDate: e.target.value })}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#057A55] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700">Last working day</label>
              <input
                type="date"
                required
                value={resignForm.lastWorkingDay}
                onChange={(e) => setResignForm({ ...resignForm, lastWorkingDay: e.target.value })}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#057A55] focus:outline-none"
              />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700">
              Final settlement amount (৳, optional)
            </label>
            <input
              type="number"
              min="0"
              value={resignForm.settlementAmount}
              onChange={(e) => setResignForm({ ...resignForm, settlementAmount: e.target.value })}
              placeholder="65000"
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#057A55] focus:outline-none"
            />
          </div>
          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setResignModalOpen(false)}
              className="cursor-pointer rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="cursor-pointer rounded-lg bg-[#057A55] px-5 py-2 text-sm font-semibold text-white hover:bg-[#046C4E]"
            >
              Submit offboarding
            </button>
          </div>
        </form>
      </Modal>

      {/* Deactivate Confirmation Modal */}
      <Modal
        open={Boolean(deactivateTarget)}
        onClose={() => setDeactivateTarget(null)}
        title="Deactivate employee account"
        subtitle="Marks employee as INACTIVE across payroll, attendance, and directory."
        maxWidthClass="max-w-md"
      >
        <p className="text-sm text-slate-600">
          Confirm deactivation for{' '}
          <span className="font-semibold text-slate-900">
            {deactivateTarget?.employee.fullName}
          </span>
          ? Ensure all company assets have been returned.
        </p>
        <div className="mt-6 flex justify-end gap-2.5">
          <button
            type="button"
            onClick={() => setDeactivateTarget(null)}
            className="cursor-pointer rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleDeactivate()}
            className="cursor-pointer rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
          >
            {saving ? 'Deactivating...' : 'Deactivate account'}
          </button>
        </div>
      </Modal>
    </PageTransition>
  );
}
