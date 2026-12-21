import { motion } from 'framer-motion';
import { Award, Plus, Star, Target, Trash2 } from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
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
import type {
  EmployeeItem,
  GoalStatus,
  PerformanceGoalItem,
  PerformanceReviewItem,
} from '../types/hrnest';

interface PerformanceResponse {
  summary: {
    totalGoals: number;
    completedGoals: number;
    avgGoalProgress: number;
    totalReviews: number;
    avgRating: number;
  };
  goals: PerformanceGoalItem[];
  reviews: PerformanceReviewItem[];
}

const GOAL_STATUS_META: Record<
  GoalStatus,
  { label: string; variant: 'green' | 'amber' | 'slate' | 'red' }
> = {
  COMPLETED: { label: 'Completed', variant: 'green' },
  IN_PROGRESS: { label: 'In Progress', variant: 'amber' },
  AT_RISK: { label: 'At Risk', variant: 'red' },
  NOT_STARTED: { label: 'Not Started', variant: 'slate' },
};

export function PerformancePage() {
  const { isAdminOrHR } = useAuth();
  const { showToast } = useToast();

  const [tab, setTab] = useState<'goals' | 'reviews'>('goals');
  const [data, setData] = useState<PerformanceResponse | null>(null);
  const [employees, setEmployees] = useState<EmployeeItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [reviewModalOpen, setReviewModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [goalForm, setGoalForm] = useState({
    employeeId: '',
    title: '',
    description: '',
    quarter: 'Q4 2026',
    dueDate: '',
  });

  const [reviewForm, setReviewForm] = useState({
    employeeId: '',
    period: 'Q4 2026',
    rating: 5,
    strengths: '',
    improvements: '',
    comments: '',
  });

  const fetchPerformance = useCallback(async () => {
    try {
      const [perfRes, empRes] = await Promise.all([
        api.get<PerformanceResponse>('/performance'),
        isAdminOrHR
          ? api.get<{ employees: EmployeeItem[] }>('/employees')
          : Promise.resolve({ data: { employees: [] } }),
      ]);
      setData(perfRes.data);
      setEmployees(empRes.data.employees);
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to load performance data'), 'error');
    } finally {
      setLoading(false);
    }
  }, [isAdminOrHR, showToast]);

  useEffect(() => {
    void fetchPerformance();
  }, [fetchPerformance]);

  const handleProgressChange = async (goal: PerformanceGoalItem, progress: number) => {
    setData((prev) =>
      prev
        ? {
            ...prev,
            goals: prev.goals.map((g) => (g.id === goal.id ? { ...g, progress } : g)),
          }
        : prev
    );
    try {
      await api.patch(`/performance/goals/${goal.id}`, { progress });
      await fetchPerformance();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to update progress'), 'error');
    }
  };

  const handleCreateGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post('/performance/goals', {
        ...goalForm,
        dueDate: goalForm.dueDate || null,
      });
      showToast('OKR goal assigned!', 'success');
      setGoalModalOpen(false);
      setGoalForm({ employeeId: employees[0]?.id || '', title: '', description: '', quarter: 'Q4 2026', dueDate: '' });
      await fetchPerformance();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to create goal'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateReview = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post('/performance/reviews', reviewForm);
      showToast('Performance review published!', 'success');
      setReviewModalOpen(false);
      setReviewForm({
        employeeId: employees[0]?.id || '',
        period: 'Q4 2026',
        rating: 5,
        strengths: '',
        improvements: '',
        comments: '',
      });
      setTab('reviews');
      await fetchPerformance();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to publish review'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteGoal = async (id: string) => {
    try {
      await api.delete(`/performance/goals/${id}`);
      showToast('Goal deleted', 'info');
      await fetchPerformance();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to delete goal'), 'error');
    }
  };

  const handleDeleteReview = async (id: string) => {
    try {
      await api.delete(`/performance/reviews/${id}`);
      showToast('Review removed', 'info');
      await fetchPerformance();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to delete review'), 'error');
    }
  };

  return (
    <PageTransition>
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Performance Management
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Track quarterly OKR goals, live progress, and employee performance reviews
          </p>
        </div>

        {isAdminOrHR && (
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                setGoalForm((p) => ({ ...p, employeeId: p.employeeId || employees[0]?.id || '' }));
                setGoalModalOpen(true);
              }}
              className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 sm:flex-initial"
            >
              <Plus className="h-4 w-4" />
              New goal
            </button>
            <motion.button
              whileTap={{ scale: 0.97 }}
              type="button"
              onClick={() => {
                setReviewForm((p) => ({ ...p, employeeId: p.employeeId || employees[0]?.id || '' }));
                setReviewModalOpen(true);
              }}
              className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#057A55] px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#046C4E] sm:flex-initial"
            >
              <Award className="h-4 w-4" />
              Write review
            </motion.button>
          </div>
        )}
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {loading ? (
          Array.from({ length: 4 }).map((_, i) => <SkeletonCard key={i} lines={2} />)
        ) : (
          <>
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
              <p className="text-sm font-medium text-slate-500">Avg review rating</p>
              <p className="mt-2 flex items-center gap-1.5 text-3xl font-bold text-slate-900">
                {data?.summary.avgRating ?? 0}
                <Star className="h-6 w-6 fill-amber-400 text-amber-400" />
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
              <p className="text-sm font-medium text-slate-500">Avg goal progress</p>
              <p className="mt-2 text-3xl font-bold text-[#057A55]">
                <AnimatedNumber
                  value={data?.summary.avgGoalProgress ?? 0}
                  formatter={(n) => `${n}%`}
                />
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
              <p className="text-sm font-medium text-slate-500">Completed goals</p>
              <p className="mt-2 text-3xl font-bold text-slate-900">
                {data?.summary.completedGoals ?? 0} / {data?.summary.totalGoals ?? 0}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
              <p className="text-sm font-medium text-slate-500">Published reviews</p>
              <p className="mt-2 text-3xl font-bold text-slate-900">
                <AnimatedNumber value={data?.summary.totalReviews ?? 0} />
              </p>
            </div>
          </>
        )}
      </div>

      {/* Tabs */}
      <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
        {(
          [
            { key: 'goals', label: `Goals & OKRs (${data?.goals.length ?? 0})`, icon: Target },
            { key: 'reviews', label: `Reviews (${data?.reviews.length ?? 0})`, icon: Award },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`relative inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
                active ? 'text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="perf-tab-pill"
                  transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                  className="absolute inset-0 rounded-lg bg-[#057A55]"
                />
              )}
              <Icon className="relative z-10 h-3.5 w-3.5" />
              <span className="relative z-10">{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* GOALS TAB */}
      {tab === 'goals' ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {(data?.goals || []).map((goal, idx) => {
            const st = GOAL_STATUS_META[goal.status] || GOAL_STATUS_META.IN_PROGRESS;
            return (
              <motion.div
                key={goal.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25, delay: idx * 0.04, ease: EASE_SMOOTH }}
                className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                          {goal.quarter}
                        </span>
                        <StatusBadge label={st.label} variant={st.variant} />
                      </div>
                      <h3 className="mt-2 text-base font-bold text-slate-900">{goal.title}</h3>
                      <p className="mt-0.5 text-xs font-medium text-[#057A55]">
                        {goal.employee.fullName} · {goal.employee.roleTitle}
                      </p>
                    </div>
                    {isAdminOrHR && (
                      <button
                        type="button"
                        onClick={() => void handleDeleteGoal(goal.id)}
                        className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                  {goal.description && (
                    <p className="mt-2 text-xs leading-relaxed text-slate-500">
                      {goal.description}
                    </p>
                  )}
                </div>

                {/* Live Interactive Progress Slider */}
                <div className="mt-5 border-t border-slate-100 pt-4">
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span className="text-slate-500">Goal completion</span>
                    <span className="text-[#057A55]">{goal.progress}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={goal.progress}
                    onChange={(e) => void handleProgressChange(goal, Number(e.target.value))}
                    className="mt-2 h-2 w-full cursor-pointer accent-[#057A55]"
                  />
                  {goal.dueDate && (
                    <p className="mt-1.5 text-[11px] text-slate-400">
                      Target date: {new Date(goal.dueDate).toLocaleDateString()}
                    </p>
                  )}
                </div>
              </motion.div>
            );
          })}
          {!loading && (!data || data.goals.length === 0) && (
            <div className="col-span-full rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center text-sm text-slate-400">
              No OKR goals created yet.
            </div>
          )}
        </div>
      ) : (
        /* REVIEWS TAB */
        <div className="space-y-4">
          {(data?.reviews || []).map((rev, idx) => (
            <motion.div
              key={rev.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25, delay: idx * 0.04, ease: EASE_SMOOTH }}
              className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-bold text-slate-900">{rev.employee.fullName}</h3>
                    <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-[#057A55]">
                      {rev.period}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {rev.employee.roleTitle} · Reviewed by {rev.reviewer?.fullName || 'HR Admin'}
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-0.5">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <Star
                        key={star}
                        className={`h-4.5 w-4.5 ${
                          star <= rev.rating
                            ? 'fill-amber-400 text-amber-400'
                            : 'text-slate-200'
                        }`}
                      />
                    ))}
                  </div>
                  {isAdminOrHR && (
                    <button
                      type="button"
                      onClick={() => void handleDeleteReview(rev.id)}
                      className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
                {rev.strengths && (
                  <div className="rounded-xl bg-emerald-50/50 p-3.5">
                    <p className="text-[11px] font-semibold text-[#057A55] uppercase">Strengths</p>
                    <p className="mt-1 text-xs leading-relaxed text-slate-700">{rev.strengths}</p>
                  </div>
                )}
                {rev.improvements && (
                  <div className="rounded-xl bg-slate-50 p-3.5">
                    <p className="text-[11px] font-semibold text-slate-500 uppercase">
                      Growth & improvements
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-slate-700">
                      {rev.improvements}
                    </p>
                  </div>
                )}
              </div>
              {rev.comments && (
                <p className="mt-3 text-xs text-slate-500 italic">&ldquo;{rev.comments}&rdquo;</p>
              )}
            </motion.div>
          ))}
        </div>
      )}

      {/* New Goal Modal */}
      <Modal
        open={goalModalOpen}
        onClose={() => setGoalModalOpen(false)}
        title="Assign OKR goal"
        subtitle="Set measurable quarterly objectives for an employee."
      >
        <form onSubmit={handleCreateGoal} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-slate-700">Employee</label>
              <select
                required
                value={goalForm.employeeId}
                onChange={(e) => setGoalForm({ ...goalForm, employeeId: e.target.value })}
                className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#057A55] focus:outline-none"
              >
                <option value="">Select employee</option>
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.fullName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700">Quarter</label>
              <input
                type="text"
                required
                value={goalForm.quarter}
                onChange={(e) => setGoalForm({ ...goalForm, quarter: e.target.value })}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#057A55] focus:outline-none"
              />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700">Goal title</label>
            <input
              type="text"
              required
              value={goalForm.title}
              onChange={(e) => setGoalForm({ ...goalForm, title: e.target.value })}
              placeholder="Ship automated QA test suite for core payroll engine"
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#057A55] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700">Description</label>
            <textarea
              rows={3}
              value={goalForm.description}
              onChange={(e) => setGoalForm({ ...goalForm, description: e.target.value })}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#057A55] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700">Target due date</label>
            <input
              type="date"
              value={goalForm.dueDate}
              onChange={(e) => setGoalForm({ ...goalForm, dueDate: e.target.value })}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#057A55] focus:outline-none"
            />
          </div>
          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setGoalModalOpen(false)}
              className="cursor-pointer rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="cursor-pointer rounded-lg bg-[#057A55] px-5 py-2 text-sm font-semibold text-white hover:bg-[#046C4E]"
            >
              {saving ? 'Saving...' : 'Create goal'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Write Review Modal */}
      <Modal
        open={reviewModalOpen}
        onClose={() => setReviewModalOpen(false)}
        title="Publish performance review"
        subtitle="Rate performance and share structured feedback."
      >
        <form onSubmit={handleCreateReview} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-slate-700">Employee</label>
              <select
                required
                value={reviewForm.employeeId}
                onChange={(e) => setReviewForm({ ...reviewForm, employeeId: e.target.value })}
                className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#057A55] focus:outline-none"
              >
                <option value="">Select employee</option>
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.fullName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700">Review period</label>
              <input
                type="text"
                required
                value={reviewForm.period}
                onChange={(e) => setReviewForm({ ...reviewForm, period: e.target.value })}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#057A55] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700">Overall rating</label>
            <div className="mt-2 flex items-center gap-2">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setReviewForm({ ...reviewForm, rating: star })}
                  className="cursor-pointer p-1"
                >
                  <Star
                    className={`h-7 w-7 transition-transform hover:scale-110 ${
                      star <= reviewForm.rating
                        ? 'fill-amber-400 text-amber-400'
                        : 'text-slate-300'
                    }`}
                  />
                </button>
              ))}
              <span className="ml-2 text-sm font-semibold text-slate-700">
                {reviewForm.rating} / 5
              </span>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700">Key strengths</label>
            <textarea
              rows={2}
              value={reviewForm.strengths}
              onChange={(e) => setReviewForm({ ...reviewForm, strengths: e.target.value })}
              placeholder="Highlights and major wins this cycle..."
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#057A55] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700">Areas for growth</label>
            <textarea
              rows={2}
              value={reviewForm.improvements}
              onChange={(e) => setReviewForm({ ...reviewForm, improvements: e.target.value })}
              placeholder="Skills or goals to focus on next quarter..."
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#057A55] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700">Summary comments</label>
            <input
              type="text"
              value={reviewForm.comments}
              onChange={(e) => setReviewForm({ ...reviewForm, comments: e.target.value })}
              placeholder="Optional closing note"
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#057A55] focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setReviewModalOpen(false)}
              className="cursor-pointer rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="cursor-pointer rounded-lg bg-[#057A55] px-5 py-2 text-sm font-semibold text-white hover:bg-[#046C4E]"
            >
              {saving ? 'Publishing...' : 'Publish review'}
            </button>
          </div>
        </form>
      </Modal>
    </PageTransition>
  );
}
