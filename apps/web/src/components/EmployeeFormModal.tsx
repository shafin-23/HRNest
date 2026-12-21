import { KeyRound } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { api, getApiErrorMessage } from '../lib/api';
import type { DepartmentItem, EmployeeItem, EmployeeStatus, UserRole } from '../types/hrnest';
import { Modal } from './Modal';

interface EmployeeFormModalProps {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  departments: DepartmentItem[];
  employee?: EmployeeItem | null;
}

export function EmployeeFormModal({
  open,
  onClose,
  onSaved,
  departments,
  employee,
}: EmployeeFormModalProps) {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';

  const [form, setForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    employeeCode: '',
    departmentId: '',
    roleTitle: '',
    status: 'ACTIVE' as EmployeeStatus,
    baseSalary: '65000',
    allowances: '10000',
    deductions: '5500',
    joinDate: new Date().toISOString().slice(0, 10),
    createLogin: true,
    accountRole: 'EMPLOYEE' as UserRole,
    password: '',
  });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (employee) {
      setForm({
        fullName: employee.fullName,
        email: employee.email,
        phone: employee.phone || '',
        employeeCode: employee.employeeCode,
        departmentId: employee.departmentId || '',
        roleTitle: employee.roleTitle,
        status: employee.status,
        baseSalary: String(employee.baseSalary),
        allowances: String(employee.allowances),
        deductions: String(employee.deductions),
        joinDate: employee.joinDate ? employee.joinDate.slice(0, 10) : new Date().toISOString().slice(0, 10),
        createLogin: false,
        accountRole: 'EMPLOYEE',
        password: '',
      });
    } else {
      setForm({
        fullName: '',
        email: '',
        phone: '',
        employeeCode: '',
        departmentId: departments[0]?.id || '',
        roleTitle: '',
        status: 'ACTIVE',
        baseSalary: '65000',
        allowances: '10000',
        deductions: '5500',
        joinDate: new Date().toISOString().slice(0, 10),
        createLogin: true,
        accountRole: 'EMPLOYEE',
        password: '',
      });
    }
    setError('');
  }, [employee, open, departments]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const payload = {
        fullName: form.fullName,
        email: form.email,
        phone: form.phone || null,
        ...(form.employeeCode.trim() ? { employeeCode: form.employeeCode.trim() } : {}),
        departmentId: form.departmentId || null,
        roleTitle: form.roleTitle,
        status: form.status,
        baseSalary: Number(form.baseSalary) || 0,
        allowances: Number(form.allowances) || 0,
        deductions: Number(form.deductions) || 0,
        joinDate: form.joinDate,
        ...(!employee && form.createLogin
          ? {
              createLogin: true,
              accountRole: isAdmin ? form.accountRole : 'EMPLOYEE',
              password: form.password,
            }
          : {}),
      };
      if (employee) {
        await api.patch(`/employees/${employee.id}`, payload);
      } else {
        await api.post('/employees', payload);
      }
      onSaved();
      onClose();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to save employee'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={employee ? 'Edit employee' : 'Add employee'}
      subtitle={
        employee
          ? 'Update profile, department, and compensation details.'
          : 'Create a new employee profile in your organization.'
      }
      maxWidthClass="max-w-xl"
    >
      {error && (
        <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-sm font-medium text-slate-700">Full name</label>
            <input
              type="text"
              required
              value={form.fullName}
              onChange={(e) => setForm({ ...form, fullName: e.target.value })}
              placeholder="Example: Anika Chowdhury"
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#057A55] focus:ring-2 focus:ring-[#057A55]/20 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700">Work email</label>
            <input
              type="email"
              required
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              placeholder="Example: anika@acme.com"
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#057A55] focus:ring-2 focus:ring-[#057A55]/20 focus:outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-sm font-medium text-slate-700">Department</label>
            <select
              value={form.departmentId}
              onChange={(e) => setForm({ ...form, departmentId: e.target.value })}
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#057A55] focus:ring-2 focus:ring-[#057A55]/20 focus:outline-none"
            >
              <option value="">Unassigned</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700">Role / Title</label>
            <input
              type="text"
              required
              value={form.roleTitle}
              onChange={(e) => setForm({ ...form, roleTitle: e.target.value })}
              placeholder="Example: Senior Engineer"
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#057A55] focus:ring-2 focus:ring-[#057A55]/20 focus:outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label className="block text-sm font-medium text-slate-700">Employee ID</label>
            <input
              type="text"
              value={form.employeeCode}
              onChange={(e) => setForm({ ...form, employeeCode: e.target.value })}
              placeholder="Example: EMP-013 (auto)"
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#057A55] focus:ring-2 focus:ring-[#057A55]/20 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700">Status</label>
            <select
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value as EmployeeStatus })}
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#057A55] focus:ring-2 focus:ring-[#057A55]/20 focus:outline-none"
            >
              <option value="ACTIVE">Active</option>
              <option value="ON_LEAVE">On leave</option>
              <option value="PROBATION">Probation</option>
              <option value="INACTIVE">Inactive</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700">Join date</label>
            <input
              type="date"
              value={form.joinDate}
              onChange={(e) => setForm({ ...form, joinDate: e.target.value })}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#057A55] focus:ring-2 focus:ring-[#057A55]/20 focus:outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label className="block text-sm font-medium text-slate-700">Basic salary (৳)</label>
            <input
              type="number"
              min="0"
              value={form.baseSalary}
              onChange={(e) => setForm({ ...form, baseSalary: e.target.value })}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#057A55] focus:ring-2 focus:ring-[#057A55]/20 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700">Allowances (৳)</label>
            <input
              type="number"
              min="0"
              value={form.allowances}
              onChange={(e) => setForm({ ...form, allowances: e.target.value })}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#057A55] focus:ring-2 focus:ring-[#057A55]/20 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700">Deductions (৳)</label>
            <input
              type="number"
              min="0"
              value={form.deductions}
              onChange={(e) => setForm({ ...form, deductions: e.target.value })}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#057A55] focus:ring-2 focus:ring-[#057A55]/20 focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700">Phone</label>
          <input
            type="text"
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
            placeholder="Example: +880 1711-000000"
            className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#057A55] focus:ring-2 focus:ring-[#057A55]/20 focus:outline-none"
          />
        </div>

        {/* Workspace Login Access Section (when adding new employee) */}
        {!employee && (
          <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4">
            <label className="flex cursor-pointer items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-100 text-[#057A55]">
                  <KeyRound className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    Create workspace login account
                  </p>
                  <p className="text-xs text-slate-500">
                    Allow this person to sign in with their work email & password
                  </p>
                </div>
              </div>
              <input
                type="checkbox"
                checked={form.createLogin}
                onChange={(e) => setForm({ ...form, createLogin: e.target.checked })}
                className="h-4 w-4 accent-[#057A55]"
              />
            </label>

            {form.createLogin && (
              <div className="mt-4 grid grid-cols-1 gap-3 border-t border-slate-200/80 pt-3.5 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Access role</label>
                  <select
                    value={form.accountRole}
                    onChange={(e) =>
                      setForm({ ...form, accountRole: e.target.value as UserRole })
                    }
                    className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#057A55] focus:outline-none"
                  >
                    <option value="EMPLOYEE">Employee</option>
                    {isAdmin && <option value="HR_MANAGER">HR Manager</option>}
                    {isAdmin && <option value="ADMIN">Admin</option>}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Initial password
                  </label>
                  <input
                    type="text"
                    required={form.createLogin}
                    minLength={6}
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    placeholder="Example: Welcome123"
                    className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#057A55] focus:outline-none"
                  />
                </div>
              </div>
            )}
          </div>
        )}

        <div className="flex flex-col-reverse gap-2.5 pt-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="cursor-pointer rounded-lg bg-[#057A55] px-5 py-2 text-sm font-semibold text-white hover:bg-[#046C4E] disabled:opacity-60"
          >
            {saving ? 'Saving...' : employee ? 'Save changes' : 'Add employee'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
