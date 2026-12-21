import { motion } from 'framer-motion';
import { Download, Search, Upload, UserPlus } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CsvImportModal } from '../components/CsvImportModal';
import { EmployeeDetailDrawer } from '../components/EmployeeDetailDrawer';
import { EmployeeFormModal } from '../components/EmployeeFormModal';
import { Modal } from '../components/Modal';
import { EASE_SMOOTH, PageTransition, SkeletonTable } from '../components/MotionPrimitives';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api, getApiErrorMessage } from '../lib/api';
import { exportToCsv } from '../lib/csv';
import type { DepartmentItem, EmployeeItem, EmployeeStatus } from '../types/hrnest';

const STATUS_META: Record<
  EmployeeStatus,
  { label: string; variant: 'green' | 'amber' | 'slate' | 'red' }
> = {
  ACTIVE: { label: 'Active', variant: 'green' },
  ON_LEAVE: { label: 'On leave', variant: 'amber' },
  PROBATION: { label: 'Probation', variant: 'slate' },
  INACTIVE: { label: 'Inactive', variant: 'red' },
};

export function EmployeesPage() {
  const { isAdminOrHR } = useAuth();
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [employees, setEmployees] = useState<EmployeeItem[]>([]);
  const [departments, setDepartments] = useState<DepartmentItem[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [search, setSearch] = useState('');
  const [departmentId, setDepartmentId] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [selected, setSelected] = useState<EmployeeItem | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [editing, setEditing] = useState<EmployeeItem | null>(null);
  const [deleting, setDeleting] = useState<EmployeeItem | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const fetchEmployees = useCallback(async () => {
    setError('');
    try {
      const [empRes, deptRes] = await Promise.all([
        api.get<{ totalCount: number; employees: EmployeeItem[] }>('/employees', {
          params: {
            ...(search.trim() ? { search: search.trim() } : {}),
            ...(departmentId !== 'all' ? { departmentId } : {}),
          },
        }),
        api.get<{ departments: DepartmentItem[] }>('/departments'),
      ]);
      setEmployees(empRes.data.employees);
      setTotalCount(empRes.data.totalCount);
      setDepartments(deptRes.data.departments);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load employees'));
    } finally {
      setLoading(false);
    }
  }, [search, departmentId]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchEmployees();
    }, 180);
    return () => clearTimeout(timer);
  }, [fetchEmployees]);

  // Support deep links from Ctrl+K Command Palette
  useEffect(() => {
    const action = searchParams.get('action');
    const empId = searchParams.get('employee');
    if (action === 'add' && isAdminOrHR) {
      setEditing(null);
      setFormOpen(true);
      setSearchParams({}, { replace: true });
    } else if (action === 'import' && isAdminOrHR) {
      setImportOpen(true);
      setSearchParams({}, { replace: true });
    } else if (empId && employees.length > 0) {
      const match = employees.find((e) => e.id === empId);
      if (match) {
        setSelected(match);
        setSearchParams({}, { replace: true });
      }
    }
  }, [searchParams, employees, isAdminOrHR, setSearchParams]);

  const handleExportCsv = () => {
    exportToCsv(
      `hrnest-employees-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Employee ID', 'Full Name', 'Email', 'Department', 'Role', 'Status', 'Basic Salary', 'Allowances', 'Deductions'],
      employees.map((e) => [
        e.employeeCode,
        e.fullName,
        e.email,
        e.department?.name || 'Unassigned',
        e.roleTitle,
        e.status,
        e.baseSalary,
        e.allowances,
        e.deductions,
      ])
    );
    showToast(`Exported ${employees.length} employees to CSV`, 'info');
  };

  const handleDelete = async () => {
    if (!deleting) return;
    setDeleteBusy(true);
    try {
      await api.delete(`/employees/${deleting.id}`);
      showToast(`Removed ${deleting.fullName} from directory`, 'info');
      setDeleting(null);
      await fetchEmployees();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to delete employee'), 'error');
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <PageTransition>
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Employees
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {totalCount} {totalCount === 1 ? 'person' : 'people'} in your organization · Click any
            row to view profile
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={employees.length === 0}
            onClick={handleExportCsv}
            className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 sm:flex-initial"
          >
            <Download className="h-4 w-4" />
            Export CSV
          </button>
          {isAdminOrHR && (
            <button
              type="button"
              onClick={() => setImportOpen(true)}
              className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 sm:flex-initial"
            >
              <Upload className="h-4 w-4" />
              Import CSV
            </button>
          )}
          {isAdminOrHR && (
            <motion.button
              whileTap={{ scale: 0.97 }}
              type="button"
              onClick={() => {
                setEditing(null);
                setFormOpen(true);
              }}
              className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#057A55] px-5 py-2.5 text-sm font-semibold text-white shadow-sm shadow-emerald-900/15 transition-colors hover:bg-[#046C4E] sm:flex-initial"
            >
              <UserPlus className="h-4 w-4" />
              Add employee
            </motion.button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, role or ID"
            className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pr-4 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#057A55] focus:ring-2 focus:ring-[#057A55]/20 focus:outline-none"
          />
        </div>
        <select
          value={departmentId}
          onChange={(e) => setDepartmentId(e.target.value)}
          className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 focus:border-[#057A55] focus:ring-2 focus:ring-[#057A55]/20 focus:outline-none sm:w-52"
        >
          <option value="all">All departments</option>
          {departments.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Employees Table */}
      {loading ? (
        <SkeletonTable rows={6} cols={5} />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200/80 text-left">
              <thead>
                <tr className="bg-slate-50/60 text-xs font-semibold tracking-wide text-slate-500">
                  <th className="px-6 py-3.5">Name</th>
                  <th className="px-6 py-3.5">Department</th>
                  <th className="px-6 py-3.5">Role</th>
                  <th className="px-6 py-3.5">Status</th>
                  {isAdminOrHR && <th className="px-6 py-3.5">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {employees.map((emp, idx) => {
                  const statusInfo = STATUS_META[emp.status] || STATUS_META.ACTIVE;
                  return (
                    <motion.tr
                      key={emp.id}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.22, delay: Math.min(idx * 0.03, 0.25), ease: EASE_SMOOTH }}
                      onClick={() => setSelected(emp)}
                      className="cursor-pointer transition-colors hover:bg-emerald-50/40"
                    >
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="flex items-center gap-3.5">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-xs font-semibold text-emerald-700">
                            {emp.fullName.charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <p className="font-semibold text-slate-900">{emp.fullName}</p>
                            <p className="text-xs text-slate-400">{emp.employeeCode}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-slate-600">
                        {emp.department?.name || 'Unassigned'}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-slate-600">{emp.roleTitle}</td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <StatusBadge label={statusInfo.label} variant={statusInfo.variant} />
                      </td>
                      {isAdminOrHR && (
                        <td
                          className="px-6 py-4 whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="flex items-center gap-4">
                            <button
                              type="button"
                              onClick={() => {
                                setEditing(emp);
                                setFormOpen(true);
                              }}
                              className="cursor-pointer text-sm font-medium text-[#057A55] underline underline-offset-2 hover:text-[#046C4E]"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleting(emp)}
                              className="cursor-pointer text-sm font-medium text-rose-600 underline underline-offset-2 hover:text-rose-700"
                            >
                              Delete
                            </button>
                          </div>
                        </td>
                      )}
                    </motion.tr>
                  );
                })}

                {employees.length === 0 && (
                  <tr>
                    <td
                      colSpan={isAdminOrHR ? 5 : 4}
                      className="px-6 py-12 text-center text-sm text-slate-400"
                    >
                      No employees matched your filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Slide-Over Employee Profile Drawer */}
      <EmployeeDetailDrawer
        employee={selected}
        onClose={() => setSelected(null)}
        canManage={isAdminOrHR}
        onEdit={(emp) => {
          setEditing(emp);
          setFormOpen(true);
        }}
        onDelete={(emp) => setDeleting(emp)}
      />

      <EmployeeFormModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        onSaved={() => {
          showToast(editing ? 'Employee profile updated' : 'New employee added!', 'success');
          void fetchEmployees();
        }}
        departments={departments}
        employee={editing}
      />

      <CsvImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onImported={() => void fetchEmployees()}
      />

      <Modal
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        title="Delete employee"
        subtitle="This action permanently removes the employee and their linked HR records."
        maxWidthClass="max-w-md"
      >
        <p className="text-sm text-slate-600">
          Are you sure you want to delete{' '}
          <span className="font-semibold text-slate-900">{deleting?.fullName}</span>?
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
            disabled={deleteBusy}
            onClick={handleDelete}
            className="cursor-pointer rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
          >
            {deleteBusy ? 'Deleting...' : 'Delete employee'}
          </button>
        </div>
      </Modal>
    </PageTransition>
  );
}
