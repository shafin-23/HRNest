import { AnimatePresence, motion } from 'framer-motion';
import {
  Award,
  BarChart3,
  Bell,
  Briefcase,
  Building2,
  Calendar,
  CalendarClock,
  CalendarDays,
  Check,
  CheckCheck,
  ChevronRight,
  Command,
  FolderLock,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  Moon,
  Search,
  Settings,
  ShieldCheck,
  Sun,
  User,
  UserCheck,
  UserCog,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { api } from '../lib/api';
import { getInitials } from '../lib/format';
import type { NotificationItem, NotificationType, UserRole } from '../types/hrnest';
import { BrandLogo } from './BrandLogo';
import { CommandPalette } from './CommandPalette';

interface NavSection {
  title: string;
  items: { to: string; label: string; icon: typeof LayoutDashboard; end?: boolean }[];
}

const NAV_SECTIONS: NavSection[] = [
  {
    title: 'Overview',
    items: [
      { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
      { to: '/analytics', label: 'Analytics', icon: BarChart3 },
      { to: '/calendar', label: 'Calendar', icon: Calendar },
    ],
  },
  {
    title: 'People & Lifecycle',
    items: [
      { to: '/employees', label: 'Employees', icon: Users },
      { to: '/departments', label: 'Departments', icon: Building2 },
      { to: '/lifecycle', label: 'Onboarding', icon: UserCheck },
      { to: '/documents', label: 'Documents', icon: FolderLock },
    ],
  },
  {
    title: 'Operations',
    items: [
      { to: '/attendance', label: 'Attendance', icon: CalendarClock },
      { to: '/leave', label: 'Leave', icon: CalendarDays },
      { to: '/payroll', label: 'Payroll', icon: Wallet },
    ],
  },
  {
    title: 'Talent & Growth',
    items: [
      { to: '/recruitment', label: 'Recruitment', icon: Briefcase },
      { to: '/performance', label: 'Performance', icon: Award },
      { to: '/notifications', label: 'Notifications', icon: Bell },
      { to: '/settings', label: 'Settings', icon: Settings },
    ],
  },
];

const ALL_NAV_ITEMS = NAV_SECTIONS.flatMap((s) => s.items);

const NOTIF_ICONS: Record<NotificationType, typeof Bell> = {
  LEAVE: CalendarDays,
  EMPLOYEE: Users,
  PAYROLL: Wallet,
  ANNOUNCEMENT: Megaphone,
  LIFECYCLE: UserCheck,
  DOCUMENT: FolderLock,
  PERFORMANCE: Award,
};

const ROLE_BADGE_META: Record<
  UserRole,
  { label: string; topCls: string; sideCls: string; icon: typeof ShieldCheck }
> = {
  ADMIN: {
    label: 'Admin',
    topCls: 'border-emerald-200 bg-emerald-50 text-[#057A55]',
    sideCls: 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/30',
    icon: ShieldCheck,
  },
  HR_MANAGER: {
    label: 'HR Manager',
    topCls: 'border-sky-200 bg-sky-50 text-sky-700',
    sideCls: 'bg-sky-500/20 text-sky-300 ring-1 ring-sky-400/30',
    icon: UserCog,
  },
  EMPLOYEE: {
    label: 'Employee',
    topCls: 'border-slate-200 bg-slate-100 text-slate-700',
    sideCls: 'bg-slate-700/80 text-slate-200 ring-1 ring-slate-600',
    icon: User,
  },
};

export function Layout() {
  const { user, company, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const notifRef = useRef<HTMLDivElement>(null);

  const fetchNotifications = useCallback(async () => {
    try {
      const res = await api.get<{ unreadCount: number; notifications: NotificationItem[] }>(
        '/notifications'
      );
      setUnreadCount(res.data.unreadCount);
      setNotifications(res.data.notifications.slice(0, 6));
    } catch {
      // silent fallback
    }
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    void fetchNotifications();
  }, [fetchNotifications, location.pathname]);

  useEffect(() => {
    if (!notifOpen) return;
    const onClickOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, [notifOpen]);

  const handleMarkAllRead = async () => {
    try {
      await api.post('/notifications/mark-all-read');
      await fetchNotifications();
    } catch {
      // ignore
    }
  };

  const handleNotifClick = async (item: NotificationItem) => {
    if (!item.isRead) {
      api.patch(`/notifications/${item.id}/read`, { isRead: true }).catch(() => {});
      setUnreadCount((c) => Math.max(0, c - 1));
      setNotifications((prev) =>
        prev.map((n) => (n.id === item.id ? { ...n, isRead: true } : n))
      );
    }
    setNotifOpen(false);
    if (item.link) navigate(item.link);
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const initials = getInitials(user?.fullName || 'HR');
  const roleKey: UserRole = user?.role || 'EMPLOYEE';
  const roleBadge = ROLE_BADGE_META[roleKey];
  const RoleIcon = roleBadge.icon;
  const displayJobTitle = user?.roleTitle || roleBadge.label;

  const currentNav =
    ALL_NAV_ITEMS.find((item) =>
      item.end ? location.pathname === item.to : location.pathname.startsWith(item.to)
    ) || ALL_NAV_ITEMS[0];

  const renderSidebar = (isMobile = false) => (
    <div className="flex h-full flex-col bg-[#0F172A] text-white">
      <div className="flex items-center justify-between px-5 pt-5 pb-4">
        <BrandLogo theme="dark" size="md" />
        {isMobile && (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
            aria-label="Close navigation menu"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      <nav className="sidebar-scroll flex-1 space-y-4 overflow-y-auto px-3 py-2">
        {NAV_SECTIONS.map((section) => (
          <div key={section.title}>
            <p className="mb-1.5 px-3 text-[10px] font-semibold tracking-wider text-slate-500 uppercase">
              {section.title}
            </p>
            <div className="space-y-0.5">
              {section.items.map((item) => {
                const Icon = item.icon;
                const isActive = item.end
                  ? location.pathname === item.to
                  : location.pathname.startsWith(item.to);

                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={() => setMobileOpen(false)}
                    className={`relative flex items-center gap-3 rounded-xl px-3.5 py-2 text-[13px] font-medium transition-colors ${
                      isActive
                        ? 'text-white'
                        : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId={isMobile ? 'sidebar-pill-mobile' : 'sidebar-pill-desktop'}
                        transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                        className="absolute inset-0 rounded-xl bg-[#057A55] shadow-md shadow-emerald-950/40"
                      />
                    )}
                    <Icon className="relative z-10 h-4 w-4 shrink-0" />
                    <span className="relative z-10">{item.label}</span>
                    {item.to === '/notifications' && unreadCount > 0 && (
                      <span
                        className={`relative z-10 ml-auto rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                          isActive ? 'bg-white/20 text-white' : 'bg-emerald-500/20 text-emerald-300'
                        }`}
                      >
                        {unreadCount}
                      </span>
                    )}
                  </NavLink>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="border-t border-slate-800/80 p-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#057A55] text-xs font-semibold text-white ring-2 ring-emerald-400/20">
              {initials}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <p className="truncate text-sm font-semibold text-white">
                  {user?.fullName || 'Sara Rahman'}
                </p>
              </div>
              <div className="mt-0.5 flex items-center gap-1.5">
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${roleBadge.sideCls}`}
                >
                  <RoleIcon className="h-2.5 w-2.5" />
                  {roleBadge.label}
                </span>
                {displayJobTitle !== roleBadge.label && (
                  <span className="truncate text-[11px] text-slate-400">{displayJobTitle}</span>
                )}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            title="Sign out"
            className="cursor-pointer rounded-lg p-2 text-slate-400 transition-colors hover:bg-slate-800 hover:text-white"
            aria-label="Sign out"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F8FAFC] transition-colors duration-200 lg:flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-60">
        {renderSidebar(false)}
      </aside>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="fixed inset-0 z-40 bg-slate-900/60 backdrop-blur-[2px] lg:hidden"
              onClick={() => setMobileOpen(false)}
            />
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', stiffness: 360, damping: 34 }}
              className="fixed inset-y-0 left-0 z-50 w-64 lg:hidden"
            >
              {renderSidebar(true)}
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* Main Content Area */}
      <div className="flex min-h-screen flex-1 flex-col lg:pl-60">
        {/* Global Sticky Utility Bar */}
        <header className="no-print sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b border-slate-200/80 bg-white/90 px-4 backdrop-blur-md transition-colors sm:px-6 lg:px-10">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="cursor-pointer rounded-lg p-2 text-slate-700 hover:bg-slate-100 lg:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="lg:hidden">
              <BrandLogo theme={theme === 'dark' ? 'dark' : 'light'} size="sm" />
            </div>

            <div className="hidden items-center gap-2 text-sm lg:flex">
              <span className="font-medium text-slate-400">{company?.name || 'Acme Ltd.'}</span>
              <ChevronRight className="h-3.5 w-3.5 text-slate-300" />
              <span className="font-semibold text-slate-800">{currentNav.label}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5">
            {/* Active User Role Indicator Pill */}
            <span
              title={`Signed in as ${user?.fullName || ''} (${roleBadge.label})`}
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${roleBadge.topCls}`}
            >
              <RoleIcon className="h-3.5 w-3.5" />
              <span>{roleBadge.label}</span>
            </span>

            {/* Command Palette Trigger */}
            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/80 px-3 py-1.5 text-xs font-medium text-slate-500 transition-colors hover:border-slate-300 hover:bg-white hover:text-slate-800 sm:w-52 sm:justify-between"
            >
              <span className="flex items-center gap-2">
                <Search className="h-3.5 w-3.5 text-slate-400" />
                <span className="hidden sm:inline">Search or jump...</span>
              </span>
              <kbd className="hidden items-center gap-0.5 rounded-md border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 sm:inline-flex">
                <Command className="h-2.5 w-2.5" />K
              </kbd>
            </button>

            {/* Dark / Light Theme Toggle */}
            <motion.button
              whileTap={{ scale: 0.92 }}
              type="button"
              onClick={toggleTheme}
              title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              aria-label="Toggle color theme"
              className="cursor-pointer rounded-xl border border-slate-200 bg-white p-2 text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4 text-amber-400" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </motion.button>

            {/* Advanced Notification Bell */}
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((prev) => !prev);
                  void fetchNotifications();
                }}
                className="relative cursor-pointer rounded-xl border border-slate-200 bg-white p-2 text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
                aria-label="Notifications"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-[#057A55] px-1 text-[10px] font-bold text-white ring-2 ring-white dark:ring-[#111827]">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              <AnimatePresence>
                {notifOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 8, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.97 }}
                    transition={{ duration: 0.16 }}
                    className="absolute right-0 mt-2 w-80 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl sm:w-96"
                  >
                    <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-slate-900">Notifications</span>
                        {unreadCount > 0 && (
                          <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-[#057A55]">
                            {unreadCount} unread
                          </span>
                        )}
                      </div>
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={() => void handleMarkAllRead()}
                          className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-semibold text-[#057A55] hover:underline"
                        >
                          <CheckCheck className="h-3.5 w-3.5" />
                          Mark all read
                        </button>
                      )}
                    </div>

                    <div className="max-h-80 divide-y divide-slate-100 overflow-y-auto">
                      {notifications.length === 0 ? (
                        <p className="px-4 py-8 text-center text-xs text-slate-400">
                          All caught up! No notifications yet.
                        </p>
                      ) : (
                        notifications.map((item) => {
                          const Icon = NOTIF_ICONS[item.type] || Bell;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => void handleNotifClick(item)}
                              className={`flex w-full cursor-pointer items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-50 ${
                                !item.isRead ? 'bg-emerald-50/40' : ''
                              }`}
                            >
                              <div
                                className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                                  !item.isRead
                                    ? 'bg-[#057A55] text-white'
                                    : 'bg-slate-100 text-slate-500'
                                }`}
                              >
                                <Icon className="h-4 w-4" />
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-2">
                                  <p className="truncate text-xs font-semibold text-slate-900">
                                    {item.title}
                                  </p>
                                  {!item.isRead && (
                                    <span className="h-2 w-2 shrink-0 rounded-full bg-[#057A55]" />
                                  )}
                                </div>
                                <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-500">
                                  {item.message}
                                </p>
                                <p className="mt-1 text-[10px] text-slate-400">
                                  {new Date(item.createdAt).toLocaleString()}
                                </p>
                              </div>
                              {item.isRead && <Check className="mt-1 h-3.5 w-3.5 text-slate-300" />}
                            </button>
                          );
                        })
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setNotifOpen(false);
                        navigate('/notifications');
                      }}
                      className="block w-full cursor-pointer border-t border-slate-100 bg-slate-50 py-2.5 text-center text-xs font-semibold text-[#057A55] hover:bg-emerald-50"
                    >
                      Open Notification Center & Preferences
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#057A55] text-xs font-semibold text-white lg:hidden">
              {initials}
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-10 lg:py-8">
          <Outlet />
        </main>
      </div>

      <CommandPalette open={cmdOpen} onClose={() => setCmdOpen(false)} />
    </div>
  );
}
