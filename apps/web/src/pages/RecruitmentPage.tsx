import { motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, GripVertical, Plus } from 'lucide-react';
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
import type {
  CandidateItem,
  CandidateStage,
  DepartmentItem,
  JobPostingItem,
} from '../types/hrnest';

interface RecruitmentResponse {
  summary: {
    openJobs: number;
    totalCandidates: number;
    newApplicantsThisWeek: number;
    interviewsScheduled: number;
  };
  jobs: JobPostingItem[];
  candidates: CandidateItem[];
}

const PIPELINE_STAGES: { key: CandidateStage; label: string }[] = [
  { key: 'APPLIED', label: 'Applied' },
  { key: 'SCREENING', label: 'Screening' },
  { key: 'INTERVIEW', label: 'Interview' },
  { key: 'OFFER', label: 'Offer' },
];

export function RecruitmentPage() {
  const { isAdminOrHR } = useAuth();
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [data, setData] = useState<RecruitmentResponse | null>(null);
  const [departments, setDepartments] = useState<DepartmentItem[]>([]);
  const [tab, setTab] = useState<'pipeline' | 'jobs'>('pipeline');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverStage, setDragOverStage] = useState<CandidateStage | null>(null);

  const [jobModalOpen, setJobModalOpen] = useState(false);
  const [candidateModalOpen, setCandidateModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [jobForm, setJobForm] = useState({
    title: '',
    departmentId: '',
    location: 'Dhaka, Bangladesh (Hybrid)',
    employmentType: 'Full-time',
    salaryRange: '',
    description: '',
  });

  const [candForm, setCandForm] = useState({
    jobPostingId: '',
    fullName: '',
    email: '',
    phone: '',
    stage: 'APPLIED' as CandidateStage,
    notes: '',
  });

  const fetchRecruitment = useCallback(async () => {
    setError('');
    try {
      const [recRes, deptRes] = await Promise.all([
        api.get<RecruitmentResponse>('/recruitment'),
        api.get<{ departments: DepartmentItem[] }>('/departments'),
      ]);
      setData(recRes.data);
      setDepartments(deptRes.data.departments);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load recruitment pipeline'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchRecruitment();
  }, [fetchRecruitment]);

  useEffect(() => {
    if (searchParams.get('action') === 'post' && isAdminOrHR) {
      setJobModalOpen(true);
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, isAdminOrHR, setSearchParams]);

  const moveCandidateToStage = async (candidate: CandidateItem, targetStage: CandidateStage) => {
    if (candidate.stage === targetStage) return;

    // Optimistic update for snappy Kanban drag-and-drop
    setData((prev) =>
      prev
        ? {
            ...prev,
            candidates: prev.candidates.map((c) =>
              c.id === candidate.id ? { ...c, stage: targetStage } : c
            ),
          }
        : prev
    );

    try {
      await api.patch(`/recruitment/candidates/${candidate.id}/stage`, {
        stage: targetStage,
      });
      const label = PIPELINE_STAGES.find((s) => s.key === targetStage)?.label || targetStage;
      showToast(`Moved ${candidate.fullName} to ${label}`, 'success');
      await fetchRecruitment();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to move candidate'), 'error');
      await fetchRecruitment();
    }
  };

  const handleMoveStep = (candidate: CandidateItem, direction: -1 | 1) => {
    const idx = PIPELINE_STAGES.findIndex((s) => s.key === candidate.stage);
    const nextIdx = idx + direction;
    if (nextIdx < 0 || nextIdx >= PIPELINE_STAGES.length) return;
    void moveCandidateToStage(candidate, PIPELINE_STAGES[nextIdx].key);
  };

  const handleDropOnStage = (targetStage: CandidateStage) => {
    setDragOverStage(null);
    if (!draggingId || !data) return;
    const candidate = data.candidates.find((c) => c.id === draggingId);
    setDraggingId(null);
    if (candidate) {
      void moveCandidateToStage(candidate, targetStage);
    }
  };

  const handleCreateJob = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post('/recruitment/jobs', {
        ...jobForm,
        departmentId: jobForm.departmentId || null,
      });
      showToast(`Published "${jobForm.title}" opening`, 'success');
      setJobModalOpen(false);
      setJobForm({
        title: '',
        departmentId: '',
        location: 'Dhaka, Bangladesh (Hybrid)',
        employmentType: 'Full-time',
        salaryRange: '',
        description: '',
      });
      await fetchRecruitment();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to post job'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateCandidate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post('/recruitment/candidates', candForm);
      showToast(`Added ${candForm.fullName} to pipeline`, 'success');
      setCandidateModalOpen(false);
      setCandForm({
        jobPostingId: data?.jobs[0]?.id || '',
        fullName: '',
        email: '',
        phone: '',
        stage: 'APPLIED',
        notes: '',
      });
      await fetchRecruitment();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to add candidate'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleJobStatus = async (job: JobPostingItem) => {
    try {
      const nextStatus = job.status === 'OPEN' ? 'CLOSED' : 'OPEN';
      await api.patch(`/recruitment/jobs/${job.id}`, { status: nextStatus });
      showToast(
        nextStatus === 'OPEN' ? `Reopened "${job.title}"` : `Closed "${job.title}"`,
        'info'
      );
      await fetchRecruitment();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to update job status'), 'error');
    }
  };

  return (
    <PageTransition>
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Recruitment
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {data?.summary.openJobs ?? 0} open positions · {data?.summary.totalCandidates ?? 0}{' '}
            candidates {isAdminOrHR ? '· Drag cards across stages' : ''}
          </p>
        </div>

        {isAdminOrHR && (
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                setCandForm((prev) => ({
                  ...prev,
                  jobPostingId: data?.jobs[0]?.id || '',
                }));
                setCandidateModalOpen(true);
              }}
              className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 sm:flex-initial"
            >
              <Plus className="h-4 w-4" />
              Add candidate
            </button>
            <motion.button
              whileTap={{ scale: 0.97 }}
              type="button"
              onClick={() => setJobModalOpen(true)}
              className="inline-flex flex-1 cursor-pointer items-center justify-center rounded-xl bg-[#057A55] px-5 py-2.5 text-sm font-semibold text-white shadow-sm shadow-emerald-900/15 transition-colors hover:bg-[#046C4E] sm:flex-initial"
            >
              Post a job
            </motion.button>
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Stat Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {loading
          ? Array.from({ length: 3 }).map((_, i) => <SkeletonCard key={i} />)
          : [
              { label: 'Open jobs', value: data?.summary.openJobs ?? 0, sub: 'Hiring now' },
              {
                label: 'New applicants',
                value: data?.summary.newApplicantsThisWeek ?? 0,
                sub: 'This week',
              },
              {
                label: 'Interviews',
                value: data?.summary.interviewsScheduled ?? 0,
                sub: 'Scheduled',
              },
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
                <p className="mt-1.5 text-xs text-slate-500">{card.sub}</p>
              </motion.div>
            ))}
      </div>

      {/* View Switcher */}
      <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
        {(
          [
            { key: 'pipeline', label: 'Candidate pipeline' },
            { key: 'jobs', label: `Job postings (${data?.jobs.length ?? 0})` },
          ] as const
        ).map((item) => {
          const active = tab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={`relative cursor-pointer rounded-lg px-4 py-1.5 text-xs font-semibold transition-colors ${
                active ? 'text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="recruitment-tab-pill"
                  transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                  className="absolute inset-0 rounded-lg bg-[#057A55]"
                />
              )}
              <span className="relative z-10">{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Drag-and-Drop Kanban Pipeline */}
      {tab === 'pipeline' ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {PIPELINE_STAGES.map((stage, stageIndex) => {
            const stageCandidates = (data?.candidates || []).filter(
              (c) => c.stage === stage.key
            );
            const isOver = dragOverStage === stage.key;

            return (
              <div
                key={stage.key}
                onDragOver={(e) => {
                  if (!isAdminOrHR) return;
                  e.preventDefault();
                  if (dragOverStage !== stage.key) setDragOverStage(stage.key);
                }}
                onDragLeave={() => {
                  if (dragOverStage === stage.key) setDragOverStage(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  handleDropOnStage(stage.key);
                }}
                className={`flex min-h-[260px] flex-col rounded-2xl p-3.5 transition-all ${
                  isOver
                    ? 'bg-emerald-50/90 ring-2 ring-[#057A55] ring-dashed'
                    : 'bg-slate-100/80'
                }`}
              >
                <div className="mb-3 flex items-center justify-between px-1">
                  <h3 className="text-sm font-semibold text-slate-800">{stage.label}</h3>
                  <span className="rounded-full bg-white px-2 py-0.5 text-xs font-semibold text-slate-600 shadow-2xs">
                    {stageCandidates.length}
                  </span>
                </div>

                <div className="space-y-2.5">
                  {stageCandidates.map((cand) => (
                    <div
                      key={cand.id}
                      draggable={isAdminOrHR}
                      onDragStart={(e) => {
                        setDraggingId(cand.id);
                        e.dataTransfer.effectAllowed = 'move';
                      }}
                      onDragEnd={() => {
                        setDraggingId(null);
                        setDragOverStage(null);
                      }}
                      className={`group rounded-xl border border-slate-200/80 bg-white p-4 shadow-2xs transition-all hover:border-emerald-200 hover:shadow-md ${
                        isAdminOrHR ? 'cursor-grab active:cursor-grabbing' : ''
                      } ${draggingId === cand.id ? 'scale-[0.98] opacity-50' : ''}`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-semibold text-slate-900">{cand.fullName}</p>
                          <p className="mt-0.5 text-xs text-slate-500">{cand.jobPosting.title}</p>
                        </div>
                        {isAdminOrHR && (
                          <GripVertical className="h-4 w-4 shrink-0 text-slate-300 transition-colors group-hover:text-slate-500" />
                        )}
                      </div>
                      {cand.notes && (
                        <p className="mt-2 line-clamp-2 text-xs text-slate-400">{cand.notes}</p>
                      )}
                      {isAdminOrHR && (
                        <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5">
                          <button
                            type="button"
                            disabled={stageIndex === 0}
                            onClick={() => handleMoveStep(cand, -1)}
                            className="inline-flex cursor-pointer items-center gap-0.5 text-xs font-medium text-slate-500 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-30"
                          >
                            <ChevronLeft className="h-3.5 w-3.5" />
                            Prev
                          </button>
                          <button
                            type="button"
                            disabled={stageIndex === PIPELINE_STAGES.length - 1}
                            onClick={() => handleMoveStep(cand, 1)}
                            className="inline-flex cursor-pointer items-center gap-0.5 text-xs font-medium text-[#057A55] hover:text-[#046C4E] disabled:cursor-not-allowed disabled:opacity-30"
                          >
                            Next
                            <ChevronRight className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                  {stageCandidates.length === 0 && (
                    <div className="rounded-xl border border-dashed border-slate-300/80 py-8 text-center text-xs text-slate-400">
                      {isOver ? 'Drop candidate here' : 'No candidates'}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* Job Postings List */
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {(data?.jobs || []).map((job, idx) => (
            <motion.div
              key={job.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.24, delay: idx * 0.04, ease: EASE_SMOOTH }}
              className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition-shadow hover:shadow-md"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-semibold text-slate-900">{job.title}</h3>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {job.department?.name || 'General'} · {job.location} · {job.employmentType}
                    </p>
                  </div>
                  <StatusBadge
                    label={
                      job.status === 'OPEN' ? 'Open' : job.status === 'CLOSED' ? 'Closed' : 'Draft'
                    }
                    variant={job.status === 'OPEN' ? 'green' : 'slate'}
                  />
                </div>
                {job.salaryRange && (
                  <p className="mt-3 text-sm font-semibold text-[#057A55]">{job.salaryRange}</p>
                )}
                {job.description && (
                  <p className="mt-2 text-xs text-slate-500">{job.description}</p>
                )}
              </div>
              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
                <span className="text-slate-500">{job._count?.candidates ?? 0} applicants</span>
                {isAdminOrHR && (
                  <button
                    type="button"
                    onClick={() => void handleToggleJobStatus(job)}
                    className="cursor-pointer font-semibold text-[#057A55] underline underline-offset-2 hover:text-[#046C4E]"
                  >
                    {job.status === 'OPEN' ? 'Close position' : 'Reopen position'}
                  </button>
                )}
              </div>
            </motion.div>
          ))}
        </div>
      )}

      {/* Post Job Modal */}
      <Modal
        open={jobModalOpen}
        onClose={() => setJobModalOpen(false)}
        title="Post a job"
        subtitle="Create a new open role for your recruitment pipeline."
      >
        <form onSubmit={handleCreateJob} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700">Job title</label>
            <input
              type="text"
              required
              value={jobForm.title}
              onChange={(e) => setJobForm({ ...jobForm, title: e.target.value })}
              placeholder="Senior Frontend Engineer"
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#057A55] focus:ring-2 focus:ring-[#057A55]/20 focus:outline-none"
            />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-slate-700">Department</label>
              <select
                value={jobForm.departmentId}
                onChange={(e) => setJobForm({ ...jobForm, departmentId: e.target.value })}
                className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#057A55] focus:outline-none"
              >
                <option value="">General</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700">Employment type</label>
              <select
                value={jobForm.employmentType}
                onChange={(e) => setJobForm({ ...jobForm, employmentType: e.target.value })}
                className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#057A55] focus:outline-none"
              >
                <option value="Full-time">Full-time</option>
                <option value="Part-time">Part-time</option>
                <option value="Contract">Contract</option>
                <option value="Internship">Internship</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-slate-700">Location</label>
              <input
                type="text"
                value={jobForm.location}
                onChange={(e) => setJobForm({ ...jobForm, location: e.target.value })}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#057A55] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700">Salary range</label>
              <input
                type="text"
                value={jobForm.salaryRange}
                onChange={(e) => setJobForm({ ...jobForm, salaryRange: e.target.value })}
                placeholder="৳ 75,000 – ৳ 1,10,000"
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#057A55] focus:outline-none"
              />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700">Description</label>
            <textarea
              rows={3}
              value={jobForm.description}
              onChange={(e) => setJobForm({ ...jobForm, description: e.target.value })}
              placeholder="Role responsibilities and requirements"
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#057A55] focus:outline-none"
            />
          </div>
          <div className="flex flex-col-reverse gap-2.5 pt-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => setJobModalOpen(false)}
              className="cursor-pointer rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="cursor-pointer rounded-lg bg-[#057A55] px-5 py-2 text-sm font-semibold text-white hover:bg-[#046C4E] disabled:opacity-60"
            >
              {saving ? 'Posting...' : 'Publish job'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Add Candidate Modal */}
      <Modal
        open={candidateModalOpen}
        onClose={() => setCandidateModalOpen(false)}
        title="Add candidate"
        subtitle="Add an applicant to your hiring pipeline."
      >
        <form onSubmit={handleCreateCandidate} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700">Position</label>
            <select
              required
              value={candForm.jobPostingId}
              onChange={(e) => setCandForm({ ...candForm, jobPostingId: e.target.value })}
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#057A55] focus:outline-none"
            >
              <option value="">Select open position</option>
              {(data?.jobs || []).map((j) => (
                <option key={j.id} value={j.id}>
                  {j.title}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-slate-700">Full name</label>
              <input
                type="text"
                required
                value={candForm.fullName}
                onChange={(e) => setCandForm({ ...candForm, fullName: e.target.value })}
                placeholder="Farhan Kabir"
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#057A55] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700">Email</label>
              <input
                type="email"
                required
                value={candForm.email}
                onChange={(e) => setCandForm({ ...candForm, email: e.target.value })}
                placeholder="farhan@example.com"
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#057A55] focus:outline-none"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-slate-700">Phone</label>
              <input
                type="text"
                value={candForm.phone}
                onChange={(e) => setCandForm({ ...candForm, phone: e.target.value })}
                placeholder="+880 1712-000000"
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#057A55] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700">Initial stage</label>
              <select
                value={candForm.stage}
                onChange={(e) => setCandForm({ ...candForm, stage: e.target.value as CandidateStage })}
                className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#057A55] focus:outline-none"
              >
                {PIPELINE_STAGES.map((s) => (
                  <option key={s.key} value={s.key}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700">Notes</label>
            <textarea
              rows={2}
              value={candForm.notes}
              onChange={(e) => setCandForm({ ...candForm, notes: e.target.value })}
              placeholder="Key skills, portfolio, or interview notes"
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#057A55] focus:outline-none"
            />
          </div>
          <div className="flex flex-col-reverse gap-2.5 pt-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => setCandidateModalOpen(false)}
              className="cursor-pointer rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="cursor-pointer rounded-lg bg-[#057A55] px-5 py-2 text-sm font-semibold text-white hover:bg-[#046C4E] disabled:opacity-60"
            >
              {saving ? 'Adding...' : 'Add candidate'}
            </button>
          </div>
        </form>
      </Modal>
    </PageTransition>
  );
}
