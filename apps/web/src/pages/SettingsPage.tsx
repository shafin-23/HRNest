import { motion } from 'framer-motion';
import { Check, KeyRound, Moon, Palette, ShieldCheck, Sun, UserPlus } from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import { Modal } from '../components/Modal';
import { EASE_SMOOTH, PageTransition } from '../components/MotionPrimitives';
import { useAuth } from '../context/AuthContext';
import { ACCENT_PRESETS, useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { api, getApiErrorMessage } from '../lib/api';
import type { AuditLogItem, Company, UserRole } from '../types/hrnest';

interface TeamUserItem {
  id: string;
  fullName: string;
  email: string;
  role: UserRole;
  createdAt: string;
  employee?: {
    id: string;
    employeeCode: string;
    roleTitle: string;
    department?: { name: string } | null;
  } | null;
}

interface UnlinkedEmployeeItem {
  id: string;
  fullName: string;
  email: string;
  employeeCode: string;
  roleTitle: string;
  department?: { name: string } | null;
}

interface SettingsResponse {
  company: Company | null;
  profile: {
    id: string;
    fullName: string;
    email: string;
    role: string;
    roleTitle: string;
  } | null;
  rolePermissions: {
    role: string;
    employees: string;
    leave: string;
    payroll: string;
    settings: string;
  }[];
  auditLogs: AuditLogItem[];
  teamUsers?: TeamUserItem[];
  employeesWithoutLogin?: UnlinkedEmployeeItem[];
}

export function SettingsPage() {
  const { user, isAdminOrHR, refreshSession } = useAuth();
  const { theme, setTheme, accent, setAccent } = useTheme();
  const { showToast } = useToast();
  const isAdmin = user?.role === 'ADMIN';

  const [companyForm, setCompanyForm] = useState({ name: '', industry: '', workWeek: '' });
  const [profileForm, setProfileForm] = useState({ fullName: '', email: '', roleTitle: '' });
  const [rolePermissions, setRolePermissions] = useState<SettingsResponse['rolePermissions']>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [teamUsers, setTeamUsers] = useState<TeamUserItem[]>([]);
  const [unlinkedEmployees, setUnlinkedEmployees] = useState<UnlinkedEmployeeItem[]>([]);

  const [savingCompany, setSavingCompany] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [error, setError] = useState('');

  // Invite / Enable Login Modal
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [userSaving, setUserSaving] = useState(false);
  const [newUserForm, setNewUserForm] = useState({
    employeeId: '' as string,
    fullName: '',
    email: '',
    role: 'HR_MANAGER' as UserRole,
    password: '',
  });

  // Reset Password Modal
  const [resetTarget, setResetTarget] = useState<TeamUserItem | null>(null);
  const [newPassword, setNewPassword] = useState('');

  const fetchSettings = useCallback(async () => {
    setError('');
    try {
      const res = await api.get<SettingsResponse>('/settings');
      if (res.data.company) {
        setCompanyForm({
          name: res.data.company.name,
          industry: res.data.company.industry,
          workWeek: res.data.company.workWeek,
        });
      }
      if (res.data.profile) {
        setProfileForm({
          fullName: res.data.profile.fullName,
          email: res.data.profile.email,
          roleTitle: res.data.profile.roleTitle,
        });
      }
      setRolePermissions(res.data.rolePermissions);
      setAuditLogs(res.data.auditLogs);
      setTeamUsers(res.data.teamUsers || []);
      setUnlinkedEmployees(res.data.employeesWithoutLogin || []);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load settings'));
    }
  }, []);

  useEffect(() => {
    void fetchSettings();
  }, [fetchSettings]);

  const handleSaveCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCompany(true);
    try {
      await api.patch('/settings/company', companyForm);
      await refreshSession();
      await fetchSettings();
      showToast('Company settings saved!', 'success');
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to update company settings'), 'error');
    } finally {
      setSavingCompany(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await api.patch('/settings/profile', profileForm);
      await refreshSession();
      await fetchSettings();
      showToast('Profile updated successfully!', 'success');
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to update profile'), 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const openInviteNew = () => {
    setNewUserForm({
      employeeId: '',
      fullName: '',
      email: '',
      role: isAdmin ? 'HR_MANAGER' : 'EMPLOYEE',
      password: '',
    });
    setUserModalOpen(true);
  };

  const openEnableForEmployee = (emp: UnlinkedEmployeeItem) => {
    setNewUserForm({
      employeeId: emp.id,
      fullName: emp.fullName,
      email: emp.email,
      role: 'EMPLOYEE',
      password: '',
    });
    setUserModalOpen(true);
  };

  const handleCreateTeamUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setUserSaving(true);
    try {
      await api.post('/settings/users', {
        employeeId: newUserForm.employeeId || null,
        fullName: newUserForm.fullName,
        email: newUserForm.email,
        role: isAdmin ? newUserForm.role : 'EMPLOYEE',
        password: newUserForm.password,
      });
      showToast(
        `Login enabled for ${newUserForm.email}! Share their email & password to sign in.`,
        'success'
      );
      setUserModalOpen(false);
      await fetchSettings();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to create login account'), 'error');
    } finally {
      setUserSaving(false);
    }
  };

  const handleRoleChange = async (member: TeamUserItem, role: UserRole) => {
    try {
      await api.patch(`/settings/users/${member.id}`, { role });
      showToast(`Updated ${member.fullName}'s role to ${role.replace('_', ' ')}`, 'success');
      await fetchSettings();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to update role'), 'error');
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    setUserSaving(true);
    try {
      await api.patch(`/settings/users/${resetTarget.id}`, { password: newPassword });
      showToast(`Password reset for ${resetTarget.email}`, 'success');
      setResetTarget(null);
      setNewPassword('');
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to reset password'), 'error');
    } finally {
      setUserSaving(false);
    }
  };

  return (
    <PageTransition>
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Settings</h1>
        <p className="mt-1 text-sm text-slate-500">Company, profile, and workspace login access</p>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Company & Profile Forms */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <motion.form
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: EASE_SMOOTH }}
          onSubmit={handleSaveCompany}
          className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs"
        >
          <h2 className="text-base font-bold text-slate-900">Company</h2>
          <div className="mt-5 space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700">Company name</label>
              <input
                type="text"
                required
                disabled={!isAdmin}
                value={companyForm.name}
                onChange={(e) => setCompanyForm({ ...companyForm, name: e.target.value })}
                className="mt-1.5 block w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#057A55] focus:ring-2 focus:ring-[#057A55]/20 focus:outline-none disabled:bg-slate-50 disabled:text-slate-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700">Industry</label>
              <input
                type="text"
                required
                disabled={!isAdmin}
                value={companyForm.industry}
                onChange={(e) => setCompanyForm({ ...companyForm, industry: e.target.value })}
                className="mt-1.5 block w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#057A55] focus:ring-2 focus:ring-[#057A55]/20 focus:outline-none disabled:bg-slate-50 disabled:text-slate-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700">Work week</label>
              <input
                type="text"
                required
                disabled={!isAdmin}
                value={companyForm.workWeek}
                onChange={(e) => setCompanyForm({ ...companyForm, workWeek: e.target.value })}
                className="mt-1.5 block w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#057A55] focus:ring-2 focus:ring-[#057A55]/20 focus:outline-none disabled:bg-slate-50 disabled:text-slate-500"
              />
            </div>

            {isAdmin ? (
              <motion.button
                whileTap={{ scale: 0.97 }}
                type="submit"
                disabled={savingCompany}
                className="mt-2 cursor-pointer rounded-xl bg-[#057A55] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#046C4E] disabled:opacity-60"
              >
                {savingCompany ? 'Saving...' : 'Save changes'}
              </motion.button>
            ) : (
              <p className="text-xs text-slate-400">
                Only workspace Admins can edit organization settings.
              </p>
            )}
          </div>
        </motion.form>

        <motion.form
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, delay: 0.06, ease: EASE_SMOOTH }}
          onSubmit={handleSaveProfile}
          className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs"
        >
          <h2 className="text-base font-bold text-slate-900">My profile</h2>
          <div className="mt-5 space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700">Full name</label>
              <input
                type="text"
                required
                value={profileForm.fullName}
                onChange={(e) => setProfileForm({ ...profileForm, fullName: e.target.value })}
                className="mt-1.5 block w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#057A55] focus:ring-2 focus:ring-[#057A55]/20 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700">Email</label>
              <input
                type="email"
                required
                value={profileForm.email}
                onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })}
                className="mt-1.5 block w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#057A55] focus:ring-2 focus:ring-[#057A55]/20 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700">Role</label>
              <input
                type="text"
                value={profileForm.roleTitle}
                onChange={(e) => setProfileForm({ ...profileForm, roleTitle: e.target.value })}
                className="mt-1.5 block w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#057A55] focus:ring-2 focus:ring-[#057A55]/20 focus:outline-none"
              />
            </div>

            <motion.button
              whileTap={{ scale: 0.97 }}
              type="submit"
              disabled={savingProfile}
              className="mt-2 cursor-pointer rounded-xl bg-[#057A55] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#046C4E] disabled:opacity-60"
            >
              {savingProfile ? 'Saving...' : 'Save changes'}
            </motion.button>
          </div>
        </motion.form>
      </div>

      {/* Appearance & Brand Accent Picker */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, delay: 0.1, ease: EASE_SMOOTH }}
        className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs"
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-[#057A55]">
              <Palette className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">Appearance & brand accent</h2>
              <p className="text-xs text-slate-500">
                Personalize light/dark theme and workspace accent color across all pages
              </p>
            </div>
          </div>

          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
            <button
              type="button"
              onClick={() => setTheme('light')}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                theme === 'light'
                  ? 'bg-[#057A55] text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Sun className="h-3.5 w-3.5" />
              Light
            </button>
            <button
              type="button"
              onClick={() => setTheme('dark')}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                theme === 'dark'
                  ? 'bg-[#057A55] text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Moon className="h-3.5 w-3.5" />
              Dark
            </button>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {ACCENT_PRESETS.map((preset) => {
            const active = accent === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  setAccent(preset.id);
                  showToast(`Brand accent switched to ${preset.name}`, 'info');
                }}
                className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 text-left transition-all ${
                  active
                    ? 'border-[#057A55] bg-emerald-50 ring-2 ring-[#057A55]/20'
                    : 'border-slate-200/80 bg-slate-50/60 hover:border-slate-300'
                }`}
              >
                <span
                  style={{ backgroundColor: preset.swatch }}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white shadow-xs"
                >
                  {active && <Check className="h-4 w-4" />}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-slate-900">{preset.name}</p>
                  <p className="truncate text-[10px] text-slate-500">{preset.desc}</p>
                </div>
              </button>
            );
          })}
        </div>
      </motion.div>

      {/* Team Login Access & User Accounts (Admin / HR Manager) */}
      {isAdminOrHR && (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                <ShieldCheck className="h-4.5 w-4.5 text-[#057A55]" />
                Team login accounts ({teamUsers.length})
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Create HR Manager or Employee login credentials so your team can sign in to this
                workspace
              </p>
            </div>
            <button
              type="button"
              onClick={openInviteNew}
              className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#057A55] px-4 py-2 text-xs font-semibold text-white hover:bg-[#046C4E]"
            >
              <UserPlus className="h-3.5 w-3.5" />
              Add HR / Employee login
            </button>
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200/80 text-left text-sm">
                <thead>
                  <tr className="bg-slate-50/60 text-xs font-semibold text-slate-500">
                    <th className="px-6 py-3.5">Member</th>
                    <th className="px-6 py-3.5">Login email</th>
                    <th className="px-6 py-3.5">Access role</th>
                    {isAdmin && <th className="px-6 py-3.5 text-right">Security</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {teamUsers.map((member) => (
                    <tr key={member.id} className="hover:bg-slate-50/70">
                      <td className="px-6 py-3.5 whitespace-nowrap">
                        <p className="font-semibold text-slate-900">
                          {member.fullName}
                          {member.id === user?.id && (
                            <span className="ml-2 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                              You
                            </span>
                          )}
                        </p>
                        <p className="text-xs text-slate-400">
                          {member.employee?.roleTitle || 'Workspace Account'}
                        </p>
                      </td>
                      <td className="px-6 py-3.5 font-mono text-xs whitespace-nowrap text-slate-600">
                        {member.email}
                      </td>
                      <td className="px-6 py-3.5 whitespace-nowrap">
                        {isAdmin && member.id !== user?.id ? (
                          <select
                            value={member.role}
                            onChange={(e) =>
                              void handleRoleChange(member, e.target.value as UserRole)
                            }
                            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800 focus:border-[#057A55] focus:outline-none"
                          >
                            <option value="ADMIN">Admin</option>
                            <option value="HR_MANAGER">HR Manager</option>
                            <option value="EMPLOYEE">Employee</option>
                          </select>
                        ) : (
                          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
                            {member.role === 'ADMIN'
                              ? 'Admin'
                              : member.role === 'HR_MANAGER'
                                ? 'HR Manager'
                                : 'Employee'}
                          </span>
                        )}
                      </td>
                      {isAdmin && (
                        <td className="px-6 py-3.5 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => {
                              setResetTarget(member);
                              setNewPassword('');
                            }}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            <KeyRound className="h-3.5 w-3.5" />
                            Reset password
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Employees without login yet */}
          {unlinkedEmployees.length > 0 && (
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
              <p className="text-xs font-semibold tracking-wider text-slate-400 uppercase">
                Employees without login access yet ({unlinkedEmployees.length})
              </p>
              <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {unlinkedEmployees.map((emp) => (
                  <div
                    key={emp.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-slate-900">
                        {emp.fullName}
                      </p>
                      <p className="truncate text-[11px] text-slate-500">{emp.email}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => openEnableForEmployee(emp)}
                      className="shrink-0 cursor-pointer rounded-lg bg-[#057A55] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#046C4E]"
                    >
                      Enable login
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Role Permissions Table */}
      <div className="space-y-3">
        <h2 className="text-base font-bold text-slate-900">Role permissions</h2>
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200/80 text-left">
              <thead>
                <tr className="bg-slate-50/60 text-xs font-semibold tracking-wide text-slate-500">
                  <th className="px-6 py-3.5">Role</th>
                  <th className="px-6 py-3.5">Employees</th>
                  <th className="px-6 py-3.5">Leave</th>
                  <th className="px-6 py-3.5">Payroll</th>
                  <th className="px-6 py-3.5">Settings</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {rolePermissions.map((row) => (
                  <tr key={row.role}>
                    <td className="px-6 py-4 font-semibold whitespace-nowrap text-slate-900">
                      {row.role}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-slate-700">{row.employees}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-slate-700">{row.leave}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-slate-700">{row.payroll}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-slate-700">{row.settings}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Audit Logs */}
      {auditLogs.length > 0 && (
        <div className="space-y-3">
          <h2 className="text-base font-bold text-slate-900">Recent activity (Audit logs)</h2>
          <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200/80 text-left">
                <thead>
                  <tr className="bg-slate-50/60 text-xs font-semibold tracking-wide text-slate-500">
                    <th className="px-6 py-3">Action</th>
                    <th className="px-6 py-3">Entity</th>
                    <th className="px-6 py-3">Actor</th>
                    <th className="px-6 py-3">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                  {auditLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50/70">
                      <td className="px-6 py-3 whitespace-nowrap">
                        <span className="inline-flex rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
                          {log.action.replaceAll('_', ' ')}
                        </span>
                      </td>
                      <td className="px-6 py-3 whitespace-nowrap text-slate-600 capitalize">
                        {log.entity.replaceAll('_', ' ')}
                      </td>
                      <td className="px-6 py-3 whitespace-nowrap text-slate-600">
                        {log.user?.fullName || 'System'}
                      </td>
                      <td className="px-6 py-3 whitespace-nowrap text-slate-400">
                        {new Date(log.createdAt).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Create / Enable Login Modal */}
      <Modal
        open={userModalOpen}
        onClose={() => setUserModalOpen(false)}
        title={newUserForm.employeeId ? 'Enable employee login' : 'Create HR / Employee login'}
        subtitle="They will sign in at /login using this work email and password."
      >
        <form onSubmit={handleCreateTeamUser} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700">Full name</label>
            <input
              type="text"
              required
              value={newUserForm.fullName}
              onChange={(e) => setNewUserForm({ ...newUserForm, fullName: e.target.value })}
              placeholder="Example: Mim Akter"
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#057A55] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700">Work email</label>
            <input
              type="email"
              required
              value={newUserForm.email}
              onChange={(e) => setNewUserForm({ ...newUserForm, email: e.target.value })}
              placeholder="Example: mim@yourcompany.com"
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#057A55] focus:outline-none"
            />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-slate-700">Access role</label>
              <select
                value={newUserForm.role}
                onChange={(e) =>
                  setNewUserForm({ ...newUserForm, role: e.target.value as UserRole })
                }
                className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#057A55] focus:outline-none"
              >
                <option value="EMPLOYEE">Employee</option>
                {isAdmin && <option value="HR_MANAGER">HR Manager</option>}
                {isAdmin && <option value="ADMIN">Admin</option>}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700">Initial password</label>
              <input
                type="text"
                required
                minLength={6}
                value={newUserForm.password}
                onChange={(e) => setNewUserForm({ ...newUserForm, password: e.target.value })}
                placeholder="Example: Welcome123"
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#057A55] focus:outline-none"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setUserModalOpen(false)}
              className="cursor-pointer rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={userSaving}
              className="cursor-pointer rounded-lg bg-[#057A55] px-5 py-2 text-sm font-semibold text-white hover:bg-[#046C4E] disabled:opacity-60"
            >
              {userSaving ? 'Creating...' : 'Create login'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Reset Password Modal */}
      <Modal
        open={Boolean(resetTarget)}
        onClose={() => setResetTarget(null)}
        title="Reset user password"
        subtitle={`Set a new temporary password for ${resetTarget?.fullName || ''}.`}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleResetPassword} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700">New password</label>
            <input
              type="text"
              required
              minLength={6}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Example: NewPass123"
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#057A55] focus:outline-none"
            />
          </div>
          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setResetTarget(null)}
              className="cursor-pointer rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={userSaving}
              className="cursor-pointer rounded-lg bg-[#057A55] px-5 py-2 text-sm font-semibold text-white hover:bg-[#046C4E]"
            >
              {userSaving ? 'Saving...' : 'Update password'}
            </button>
          </div>
        </form>
      </Modal>
    </PageTransition>
  );
}
