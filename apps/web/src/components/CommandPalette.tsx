import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  Award,
  BarChart3,
  Bell,
  Briefcase,
  Building2,
  Calendar,
  CalendarClock,
  CalendarDays,
  FolderLock,
  GitBranch,
  LayoutDashboard,
  Search,
  Settings,
  Upload,
  UserCheck,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import type { EmployeeItem } from '../types/hrnest';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
}

interface CommandItem {
  id: string;
  label: string;
  sublabel?: string;
  group: 'Pages' | 'Quick actions' | 'Employees';
  icon: typeof LayoutDashboard;
  onSelect: () => void;
}

export function CommandPalette({ open, onClose }: CommandPaletteProps) {
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [employees, setEmployees] = useState<EmployeeItem[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (!open) {
      setQuery('');
      setActiveIndex(0);
      return;
    }
    setTimeout(() => inputRef.current?.focus(), 40);
    api
      .get<{ employees: EmployeeItem[] }>('/employees')
      .then((res) => setEmployees(res.data.employees))
      .catch(() => {});
  }, [open]);

  const items = useMemo<CommandItem[]>(() => {
    const go = (path: string) => () => {
      navigate(path);
      onClose();
    };

    const base: CommandItem[] = [
      { id: 'p-dash', label: 'Dashboard', sublabel: 'Workforce overview & charts', group: 'Pages', icon: LayoutDashboard, onSelect: go('/') },
      { id: 'p-emp', label: 'Employees', sublabel: 'Directory, profiles & compensation', group: 'Pages', icon: Users, onSelect: go('/employees') },
      { id: 'p-dept', label: 'Departments', sublabel: 'Teams & department heads', group: 'Pages', icon: Building2, onSelect: go('/departments') },
      { id: 'p-att', label: 'Attendance', sublabel: 'Daily shift check-in & records', group: 'Pages', icon: CalendarClock, onSelect: go('/attendance') },
      { id: 'p-leave', label: 'Leave', sublabel: 'Approve or apply for time off', group: 'Pages', icon: CalendarDays, onSelect: go('/leave') },
      { id: 'p-pay', label: 'Payroll', sublabel: 'Monthly salary cycles & payslips', group: 'Pages', icon: Wallet, onSelect: go('/payroll') },
      { id: 'p-rec', label: 'Recruitment', sublabel: 'Open jobs & candidate pipeline', group: 'Pages', icon: Briefcase, onSelect: go('/recruitment') },
      { id: 'p-life', label: 'Onboarding & Offboarding', sublabel: 'Checklists, equipment, exit interviews & settlement', group: 'Pages', icon: UserCheck, onSelect: go('/lifecycle') },
      { id: 'p-doc', label: 'Employee Documents Vault', sublabel: 'CVs, NID/Passport, contracts & expiry alerts', group: 'Pages', icon: FolderLock, onSelect: go('/documents') },
      { id: 'p-perf', label: 'Performance & OKRs', sublabel: 'Employee goals, progress sliders & reviews', group: 'Pages', icon: Award, onSelect: go('/performance') },
      { id: 'p-cal', label: 'Company Calendar', sublabel: 'Holidays, events, leaves & interviews', group: 'Pages', icon: Calendar, onSelect: go('/calendar') },
      { id: 'p-not', label: 'Notification Center', sublabel: 'History, unread alerts & preferences', group: 'Pages', icon: Bell, onSelect: go('/notifications') },
      { id: 'p-ana', label: 'Analytics & Reports', sublabel: 'Payroll cost, attendance trends & executive report', group: 'Pages', icon: BarChart3, onSelect: go('/analytics') },
      { id: 'p-set', label: 'Settings', sublabel: 'Company profile, roles & audit logs', group: 'Pages', icon: Settings, onSelect: go('/settings') },
      { id: 'a-emp', label: 'Add new employee', sublabel: 'Open employee directory', group: 'Quick actions', icon: UserPlus, onSelect: go('/employees?action=add') },
      { id: 'a-csv', label: 'Bulk CSV import employees', sublabel: 'Upload CSV to add employees in batch', group: 'Quick actions', icon: Upload, onSelect: go('/employees?action=import') },
      { id: 'a-org', label: 'Interactive Org Chart', sublabel: 'Visual company hierarchy tree', group: 'Quick actions', icon: GitBranch, onSelect: go('/departments?view=org') },
      { id: 'a-mat', label: 'Monthly Attendance Matrix', sublabel: 'Color-coded monthly heatmap view', group: 'Quick actions', icon: CalendarClock, onSelect: go('/attendance?view=monthly') },
      { id: 'a-leave', label: 'Apply for leave', sublabel: 'Submit a time-off request', group: 'Quick actions', icon: CalendarDays, onSelect: go('/leave?action=apply') },
      { id: 'a-pay', label: 'Run monthly payroll', sublabel: 'Go to current payroll cycle', group: 'Quick actions', icon: Wallet, onSelect: go('/payroll') },
      { id: 'a-job', label: 'Post a job opening', sublabel: 'Create a new role in recruitment', group: 'Quick actions', icon: Briefcase, onSelect: go('/recruitment?action=post') },
    ];

    const empItems: CommandItem[] = employees.slice(0, 20).map((emp) => ({
      id: `e-${emp.id}`,
      label: emp.fullName,
      sublabel: `${emp.roleTitle} · ${emp.department?.name || 'Unassigned'} · ${emp.employeeCode}`,
      group: 'Employees',
      icon: Users,
      onSelect: go(`/employees?employee=${emp.id}`),
    }));

    const all = [...base, ...empItems];
    const q = query.trim().toLowerCase();
    if (!q) return all.slice(0, 12);

    return all.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        (item.sublabel && item.sublabel.toLowerCase().includes(q)) ||
        item.group.toLowerCase().includes(q)
    );
  }, [employees, navigate, onClose, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) => (items.length ? (prev + 1) % items.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) => (items.length ? (prev - 1 + items.length) % items.length : 0));
      } else if (e.key === 'Enter' && items[activeIndex]) {
        e.preventDefault();
        items[activeIndex].onSelect();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, items, activeIndex, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-[60] flex items-start justify-center bg-slate-900/50 px-4 pt-[12vh] backdrop-blur-[2px]"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: -10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: -8 }}
            transition={{ type: 'spring', stiffness: 460, damping: 34 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
          >
            <div className="flex items-center gap-3 border-b border-slate-100 px-4 py-3.5">
              <Search className="h-4.5 w-4.5 shrink-0 text-slate-400" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search pages, employees, or actions..."
                className="flex-1 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
              />
              <kbd className="hidden rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[11px] font-medium text-slate-500 sm:inline-block">
                ESC
              </kbd>
            </div>

            <div className="max-h-[360px] overflow-y-auto p-2">
              {items.length === 0 ? (
                <p className="py-10 text-center text-sm text-slate-400">
                  No matches found for &ldquo;{query}&rdquo;.
                </p>
              ) : (
                <ul className="space-y-0.5">
                  {items.map((item, idx) => {
                    const Icon = item.icon;
                    const isActive = idx === activeIndex;
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          onMouseEnter={() => setActiveIndex(idx)}
                          onClick={item.onSelect}
                          className={`flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${
                            isActive ? 'bg-emerald-50 text-slate-900' : 'text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <div
                              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                                isActive
                                  ? 'bg-[#057A55] text-white'
                                  : 'bg-slate-100 text-slate-500'
                              }`}
                            >
                              <Icon className="h-4 w-4" />
                            </div>
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold">{item.label}</p>
                              {item.sublabel && (
                                <p className="truncate text-xs text-slate-500">{item.sublabel}</p>
                              )}
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-500">
                              {item.group}
                            </span>
                            {isActive && <ArrowRight className="h-3.5 w-3.5 text-[#057A55]" />}
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/80 px-4 py-2 text-[11px] text-slate-500">
              <span>Navigate with ↑↓ · Select with Enter</span>
              <span className="font-medium text-[#057A55]">HRNest Quick Jump</span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
