import { motion } from 'framer-motion';
import { Building2, GitBranch, LayoutGrid, Plus } from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Modal } from '../components/Modal';
import {
  AnimatedNumber,
  EASE_SMOOTH,
  PageTransition,
  SkeletonCard,
} from '../components/MotionPrimitives';
import { OrgChartView } from '../components/OrgChartView';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api, getApiErrorMessage } from '../lib/api';
import type { DepartmentItem, EmployeeItem } from '../types/hrnest';

export function DepartmentsPage() {
  const { isAdminOrHR } = useAuth();
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [view, setView] = useState<'cards' | 'org'>(() =>
    searchParams.get('view') === 'org' ? 'org' : 'cards'
  );
  const [departments, setDepartments] = useState<DepartmentItem[]>([]);
  const [employees, setEmployees] = useState<EmployeeItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<DepartmentItem | null>(null);
  const [deleting, setDeleting] = useState<DepartmentItem | null>(null);
  const [form, setForm] = useState({ name: '', headEmployeeId: '', description: '' });
  const [saving, setSaving] = useState(false);

  const fetchData = useCallback(async () => {
    setError('');
    try {
      const [deptRes, empRes] = await Promise.all([
        api.get<{ departments: DepartmentItem[] }>('/departments'),
        api.get<{ employees: EmployeeItem[] }>('/employees'),
      ]);
      setDepartments(deptRes.data.departments);
      setEmployees(empRes.data.employees);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load departments'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchData();
  }, [fetchData]);

  useEffect(() => {
    if (searchParams.get('view') === 'org') {
      setView('org');
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const openCreate = () => {
    setEditing(null);
    setForm({ name: '', headEmployeeId: '', description: '' });
    setModalOpen(true);
  };

  const openEdit = (dept: DepartmentItem) => {
    setEditing(dept);
    setForm({
      name: dept.name,
      headEmployeeId: dept.headEmployeeId || '',
      description: dept.description || '',
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const payload = {
        name: form.name,
        headEmployeeId: form.headEmployeeId || null,
        description: form.description || null,
      };
      if (editing) {
        await api.patch(`/departments/${editing.id}`, payload);
        showToast(`Updated "${form.name}" department`, 'success');
      } else {
        await api.post('/departments', payload);
        showToast(`Created "${form.name}" department`, 'success');
      }
      setModalOpen(false);
      await fetchData();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to save department'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    setSaving(true);
    try {
      await api.delete(`/departments/${deleting.id}`);
      showToast(`Deleted "${deleting.name}" department`, 'info');
      setDeleting(null);
      await fetchData();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to delete department'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const maxCount = Math.max(1, ...departments.map((d) => d.employeeCount));

  return (
    <PageTransition>
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Departments
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {departments.length} {departments.length === 1 ? 'department' : 'departments'} across
            your organization
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
            {(
              [
                { key: 'cards', label: 'Cards', icon: LayoutGrid },
                { key: 'org', label: 'Org Chart', icon: GitBranch },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = view === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setView(item.key)}
                  className={`relative inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                    active ? 'text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="dept-view-tab"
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
          {isAdminOrHR && (
            <motion.button
              whileTap={{ scale: 0.97 }}
              type="button"
              onClick={openCreate}
              className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#057A55] px-5 py-2.5 text-sm font-semibold text-white shadow-sm shadow-emerald-900/15 transition-colors hover:bg-[#046C4E] sm:flex-initial"
            >
              <Plus className="h-4 w-4" />
              Add department
            </motion.button>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Org Chart OR Cards View */}
      {view === 'org' ? (
        <OrgChartView />
      ) : (
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {loading
          ? Array.from({ length: 6 }).map((_, i) => <SkeletonCard key={i} />)
          : departments.map((dept, idx) => {
              const pct = Math.max(10, Math.round((dept.employeeCount / maxCount) * 100));
              return (
                <motion.div
                  key={dept.id}
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.3, delay: idx * 0.05, ease: EASE_SMOOTH }}
                  whileHover={{ y: -3 }}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs transition-shadow hover:border-emerald-200 hover:shadow-md"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h2 className="text-base font-bold text-slate-900">{dept.name}</h2>
                        <p className="mt-1 text-sm text-slate-500">Head: {dept.headName}</p>
                      </div>
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-[#057A55]">
                        <Building2 className="h-4 w-4" />
                      </div>
                    </div>

                    <div className="mt-5 flex items-baseline gap-2">
                      <span className="text-3xl font-bold tracking-tight text-[#057A55]">
                        <AnimatedNumber value={dept.employeeCount} />
                      </span>
                      <span className="text-sm text-slate-500">
                        {dept.employeeCount === 1 ? 'person' : 'people'}
                      </span>
                    </div>

                    <div className="mt-3.5 h-2 w-full overflow-hidden rounded-full bg-emerald-50">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${pct}%` }}
                        transition={{ duration: 0.6, delay: 0.15 + idx * 0.06, ease: EASE_SMOOTH }}
                        className="h-full rounded-full bg-[#057A55]"
                      />
                    </div>
                  </div>

                  {isAdminOrHR && (
                    <div className="mt-5 flex items-center gap-4 pt-1">
                      <button
                        type="button"
                        onClick={() => openEdit(dept)}
                        className="cursor-pointer text-sm font-medium text-[#057A55] underline underline-offset-2 hover:text-[#046C4E]"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleting(dept)}
                        className="cursor-pointer text-sm font-medium text-rose-600 underline underline-offset-2 hover:text-rose-700"
                      >
                        Delete
                      </button>
                    </div>
                  )}
                </motion.div>
              );
            })}

        {!loading && departments.length === 0 && (
          <div className="col-span-full rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center text-sm text-slate-400">
            No departments found. Click &ldquo;Add department&rdquo; to create one.
          </div>
        )}
      </div>
      )}

      {/* Add / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit department' : 'Add department'}
        subtitle="Organize teams and assign department leadership."
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700">Department name</label>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Engineering"
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#057A55] focus:ring-2 focus:ring-[#057A55]/20 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700">Department head</label>
            <select
              value={form.headEmployeeId}
              onChange={(e) => setForm({ ...form, headEmployeeId: e.target.value })}
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#057A55] focus:ring-2 focus:ring-[#057A55]/20 focus:outline-none"
            >
              <option value="">Unassigned</option>
              {employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.fullName} ({e.roleTitle})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700">Description</label>
            <textarea
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Scope and responsibilities of this department"
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#057A55] focus:ring-2 focus:ring-[#057A55]/20 focus:outline-none"
            />
          </div>

          <div className="flex flex-col-reverse gap-2.5 pt-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="cursor-pointer rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="cursor-pointer rounded-lg bg-[#057A55] px-5 py-2 text-sm font-semibold text-white hover:bg-[#046C4E] disabled:opacity-60"
            >
              {saving ? 'Saving...' : editing ? 'Save changes' : 'Add department'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Modal */}
      <Modal
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        title="Delete department"
        subtitle="Employees in this department will become unassigned."
        maxWidthClass="max-w-md"
      >
        <p className="text-sm text-slate-600">
          Are you sure you want to delete{' '}
          <span className="font-semibold text-slate-900">{deleting?.name}</span>?
        </p>
        <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={() => setDeleting(null)}
            className="cursor-pointer rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleDelete}
            className="cursor-pointer rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
          >
            {saving ? 'Deleting...' : 'Delete'}
          </button>
        </div>
      </Modal>
    </PageTransition>
  );
}
