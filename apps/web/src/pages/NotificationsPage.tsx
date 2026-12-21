import { AnimatePresence, motion } from 'framer-motion';
import {
  Award,
  Bell,
  CalendarDays,
  CheckCheck,
  ExternalLink,
  FolderLock,
  MailOpen,
  Megaphone,
  SlidersHorizontal,
  Trash2,
  UserCheck,
  Users,
  Wallet,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { EASE_SMOOTH, PageTransition } from '../components/MotionPrimitives';
import { useToast } from '../context/ToastContext';
import { api, getApiErrorMessage } from '../lib/api';
import type {
  NotificationItem,
  NotificationPreferences,
  NotificationType,
} from '../types/hrnest';

interface NotificationsResponse {
  unreadCount: number;
  notifications: NotificationItem[];
  preferences: NotificationPreferences;
}

const TYPE_META: Record<NotificationType, { label: string; icon: typeof Bell; cls: string }> = {
  LEAVE: { label: 'Leave', icon: CalendarDays, cls: 'bg-sky-100 text-sky-700' },
  EMPLOYEE: { label: 'Employee', icon: Users, cls: 'bg-emerald-100 text-emerald-700' },
  PAYROLL: { label: 'Payroll', icon: Wallet, cls: 'bg-violet-100 text-violet-700' },
  ANNOUNCEMENT: { label: 'Announcement', icon: Megaphone, cls: 'bg-amber-100 text-amber-700' },
  LIFECYCLE: { label: 'Lifecycle', icon: UserCheck, cls: 'bg-rose-100 text-rose-700' },
  DOCUMENT: { label: 'Documents', icon: FolderLock, cls: 'bg-orange-100 text-orange-700' },
  PERFORMANCE: { label: 'Performance', icon: Award, cls: 'bg-indigo-100 text-indigo-700' },
};

const PREF_ROWS: { key: keyof NotificationPreferences; label: string; desc: string }[] = [
  { key: 'leaveUpdates', label: 'Leave approvals & rejections', desc: 'Instant alert when leave status changes' },
  { key: 'newEmployee', label: 'New employee added', desc: 'Notify HR when new hires join' },
  { key: 'payrollProcessed', label: 'Payroll processed', desc: 'Alert when monthly salaries & payslips are ready' },
  { key: 'announcements', label: 'Company announcements', desc: 'Pinned notices, events & policy updates' },
  { key: 'documentExpiry', label: 'Document expiry reminders', desc: 'Warn before NID, passport or contract expires' },
  { key: 'performanceReviews', label: 'Performance reviews', desc: 'Alert when a quarterly review is published' },
];

export function NotificationsPage() {
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [filter, setFilter] = useState<'ALL' | 'UNREAD' | NotificationType>('ALL');
  const [data, setData] = useState<NotificationsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchNotifications = useCallback(async () => {
    try {
      const params: Record<string, string> = {};
      if (filter === 'UNREAD') params.unreadOnly = 'true';
      else if (filter !== 'ALL') params.type = filter;

      const res = await api.get<NotificationsResponse>('/notifications', { params });
      setData(res.data);
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to load notifications'), 'error');
    } finally {
      setLoading(false);
    }
  }, [filter, showToast]);

  useEffect(() => {
    void fetchNotifications();
  }, [fetchNotifications]);

  const handleToggleRead = async (item: NotificationItem) => {
    try {
      await api.patch(`/notifications/${item.id}/read`, { isRead: !item.isRead });
      await fetchNotifications();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to update notification'), 'error');
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await api.post('/notifications/mark-all-read');
      showToast('All notifications marked as read', 'success');
      await fetchNotifications();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to mark all as read'), 'error');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await api.delete(`/notifications/${id}`);
      await fetchNotifications();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to delete notification'), 'error');
    }
  };

  const handleTogglePref = async (key: keyof NotificationPreferences) => {
    if (!data) return;
    const nextVal = !data.preferences[key];
    setData({
      ...data,
      preferences: { ...data.preferences, [key]: nextVal },
    });
    try {
      await api.patch('/notifications/preferences', { [key]: nextVal });
      showToast('Notification preferences updated', 'success');
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to save preferences'), 'error');
      await fetchNotifications();
    }
  };

  return (
    <PageTransition>
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Notification Center
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {data?.unreadCount ?? 0} unread alerts · Manage history and notification preferences
          </p>
        </div>

        {(data?.unreadCount ?? 0) > 0 && (
          <motion.button
            whileTap={{ scale: 0.97 }}
            type="button"
            onClick={() => void handleMarkAllRead()}
            className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#057A55] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#046C4E] sm:w-auto"
          >
            <CheckCheck className="h-4 w-4" />
            Mark all as read
          </motion.button>
        )}
      </div>

      {/* Main Grid: Feed + Preferences */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Feed Column */}
        <div className="space-y-4 lg:col-span-2">
          {/* Filter Chips */}
          <div className="flex flex-wrap gap-2">
            {(
              [
                { key: 'ALL', label: 'All' },
                { key: 'UNREAD', label: `Unread (${data?.unreadCount ?? 0})` },
                { key: 'LEAVE', label: 'Leave' },
                { key: 'PAYROLL', label: 'Payroll' },
                { key: 'EMPLOYEE', label: 'Employees' },
                { key: 'ANNOUNCEMENT', label: 'Announcements' },
                { key: 'DOCUMENT', label: 'Documents' },
              ] as const
            ).map((chip) => (
              <button
                key={chip.key}
                type="button"
                onClick={() => setFilter(chip.key)}
                className={`cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  filter === chip.key
                    ? 'border-[#057A55] bg-[#057A55] text-white'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {chip.label}
              </button>
            ))}
          </div>

          {/* Notification History List */}
          <div className="space-y-2.5">
            {loading ? (
              <div className="space-y-2.5">
                <div className="skeleton-shimmer h-20 rounded-2xl" />
                <div className="skeleton-shimmer h-20 rounded-2xl" />
                <div className="skeleton-shimmer h-20 rounded-2xl" />
              </div>
            ) : (
              <AnimatePresence mode="popLayout">
                {(data?.notifications || []).map((item) => {
                  const meta = TYPE_META[item.type] || TYPE_META.ANNOUNCEMENT;
                  const Icon = meta.icon;
                  return (
                    <motion.div
                      key={item.id}
                      layout
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, x: 30, scale: 0.97 }}
                      transition={{ duration: 0.2, ease: EASE_SMOOTH }}
                      className={`flex flex-col justify-between gap-3 rounded-2xl border p-4 shadow-2xs transition-colors sm:flex-row sm:items-center ${
                        !item.isRead
                          ? 'border-emerald-200 bg-emerald-50/40'
                          : 'border-slate-200/80 bg-white'
                      }`}
                    >
                      <div className="flex min-w-0 items-start gap-3.5">
                        <div
                          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${meta.cls}`}
                        >
                          <Icon className="h-4.5 w-4.5" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-semibold text-slate-900">{item.title}</p>
                            {!item.isRead && (
                              <span className="h-2 w-2 rounded-full bg-[#057A55]" />
                            )}
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500">
                              {meta.label}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-slate-600">{item.message}</p>
                          <p className="mt-1.5 text-[11px] text-slate-400">
                            {new Date(item.createdAt).toLocaleString()}
                          </p>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5 self-end sm:self-center">
                        {item.link && (
                          <button
                            type="button"
                            onClick={() => navigate(item.link!)}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            Open
                            <ExternalLink className="h-3 w-3" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleToggleRead(item)}
                          title={item.isRead ? 'Mark as unread' : 'Mark as read'}
                          className="cursor-pointer rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 hover:bg-slate-50 hover:text-[#057A55]"
                        >
                          <MailOpen className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(item.id)}
                          title="Delete notification"
                          className="cursor-pointer rounded-lg border border-slate-200 bg-white p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            )}

            {!loading && (!data || data.notifications.length === 0) && (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center text-sm text-slate-400">
                No notifications match this filter.
              </div>
            )}
          </div>
        </div>

        {/* Preferences Card */}
        <div className="h-fit rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-[#057A55]">
              <SlidersHorizontal className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">Preferences</h2>
              <p className="text-xs text-slate-500">Choose which alerts you receive</p>
            </div>
          </div>

          <div className="mt-5 divide-y divide-slate-100">
            {PREF_ROWS.map((row) => {
              const enabled = data?.preferences?.[row.key] ?? true;
              return (
                <div key={row.key} className="flex items-center justify-between gap-3 py-3.5">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{row.label}</p>
                    <p className="text-xs text-slate-500">{row.desc}</p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={enabled}
                    onClick={() => void handleTogglePref(row.key)}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full transition-colors ${
                      enabled ? 'bg-[#057A55]' : 'bg-slate-300'
                    }`}
                  >
                    <span
                      className={`mt-0.5 inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                        enabled ? 'translate-x-5.5' : 'translate-x-0.5'
                      }`}
                    />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </PageTransition>
  );
}
