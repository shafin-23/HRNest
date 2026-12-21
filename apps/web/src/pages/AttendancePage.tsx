import { motion } from 'framer-motion';
import { CalendarDays, Clock, Download } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { MonthlyAttendanceMatrix } from '../components/MonthlyAttendanceMatrix';
import {
  AnimatedNumber,
  EASE_SMOOTH,
  PageTransition,
  SkeletonCard,
  SkeletonTable,
} from '../components/MotionPrimitives';
import { StatusBadge } from '../components/StatusBadge';
import { useToast } from '../context/ToastContext';
import { api, getApiErrorMessage } from '../lib/api';
import { exportToCsv } from '../lib/csv';
import { formatMinutes, formatTime12, formatTime24 } from '../lib/format';
import type { AttendanceRecord, AttendanceStatus } from '../types/hrnest';

interface AttendanceResponse {
  date: string;
  summary: {
    totalEmployees: number;
    present: number;
    presentPct: number;
    late: number;
    latePct: number;
    absent: number;
    absentPct: number;
  };
  myShift: AttendanceRecord | null;
  records: AttendanceRecord[];
}

const STATUS_META: Record<
  AttendanceStatus,
  { label: string; variant: 'green' | 'amber' | 'slate' | 'red' }
> = {
  PRESENT: { label: 'Present', variant: 'green' },
  LATE: { label: 'Late', variant: 'amber' },
  ON_LEAVE: { label: 'On leave', variant: 'slate' },
  ABSENT: { label: 'Absent', variant: 'red' },
};

export function AttendancePage() {
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const [view, setView] = useState<'daily' | 'monthly'>(() =>
    searchParams.get('view') === 'monthly' ? 'monthly' : 'daily'
  );
  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [data, setData] = useState<AttendanceResponse | null>(null);
  const [now, setNow] = useState(() => new Date());
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<'in' | 'out' | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 15000);
    return () => clearInterval(id);
  }, []);

  const fetchAttendance = useCallback(async () => {
    setError('');
    try {
      const res = await api.get<AttendanceResponse>('/attendance', {
        params: { date: selectedDate },
      });
      setData(res.data);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load attendance records'));
    } finally {
      setLoading(false);
    }
  }, [selectedDate]);

  useEffect(() => {
    void fetchAttendance();
  }, [fetchAttendance]);

  useEffect(() => {
    if (searchParams.get('view') === 'monthly') {
      setView('monthly');
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const handleCheckIn = async () => {
    setBusyAction('in');
    try {
      await api.post('/attendance/check-in');
      showToast('Checked in for today’s shift!', 'success');
      await fetchAttendance();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to check in'), 'error');
    } finally {
      setBusyAction(null);
    }
  };

  const handleCheckOut = async () => {
    setBusyAction('out');
    try {
      await api.post('/attendance/check-out');
      showToast('Checked out — shift hours recorded!', 'success');
      await fetchAttendance();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to check out'), 'error');
    } finally {
      setBusyAction(null);
    }
  };

  const handleExportCsv = () => {
    const records = data?.records || [];
    exportToCsv(
      `hrnest-attendance-${selectedDate}.csv`,
      ['Employee', 'Check In', 'Check Out', 'Hours', 'Status'],
      records.map((r) => [
        r.employee?.fullName || 'Unknown',
        formatTime24(r.checkIn),
        formatTime24(r.checkOut),
        formatMinutes(r.workMinutes),
        r.status,
      ])
    );
    showToast(`Exported attendance for ${selectedDate}`, 'info');
  };

  const displayDate = new Date(`${selectedDate}T00:00:00`).toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

  const timeString = now.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });

  const myShift = data?.myShift;
  const isShiftActive = Boolean(myShift?.checkIn && !myShift?.checkOut);
  const shiftSubtitle = myShift?.checkOut
    ? `Checked out at ${formatTime12(myShift.checkOut)}`
    : myShift?.checkIn
      ? `Checked in at ${formatTime12(myShift.checkIn)}`
      : 'Not checked in yet';

  return (
    <PageTransition>
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Attendance
          </h1>
          <p className="mt-1 text-sm text-slate-500">{displayDate}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
            {(
              [
                { key: 'daily', label: 'Daily', icon: Clock },
                { key: 'monthly', label: 'Monthly Matrix', icon: CalendarDays },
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
                      layoutId="attendance-view-tab"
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
          {view === 'daily' && (
            <>
              <button
                type="button"
                disabled={!data?.records.length}
                onClick={handleExportCsv}
                className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 sm:flex-initial"
              >
                <Download className="h-4 w-4" />
                Export CSV
              </button>
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="flex-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 focus:border-[#057A55] focus:ring-2 focus:ring-[#057A55]/20 focus:outline-none sm:flex-initial"
              />
            </>
          )}
        </div>
      </div>

      {view === 'monthly' ? (
        <MonthlyAttendanceMatrix />
      ) : (
        <>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Top Row: Shift Card + 3 Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: EASE_SMOOTH }}
          className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs sm:col-span-2 lg:col-span-2"
        >
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-slate-500">Your shift today</p>
            {isShiftActive && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-[#057A55]">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-[#057A55]" />
                </span>
                Active shift
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
                {timeString}
              </p>
              <p className="mt-1.5 text-xs text-slate-500">{shiftSubtitle}</p>
            </div>
            <div className="flex items-center gap-2.5">
              <motion.button
                whileTap={{ scale: 0.96 }}
                type="button"
                disabled={busyAction !== null || Boolean(myShift?.checkIn)}
                onClick={handleCheckIn}
                className="cursor-pointer rounded-xl border border-[#057A55] bg-white px-4 py-2.5 text-sm font-semibold text-[#057A55] transition-colors hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-45"
              >
                {busyAction === 'in' ? '...' : 'Check in'}
              </motion.button>
              <motion.button
                whileTap={{ scale: 0.96 }}
                type="button"
                disabled={busyAction !== null || !myShift?.checkIn || Boolean(myShift?.checkOut)}
                onClick={handleCheckOut}
                className="cursor-pointer rounded-xl bg-[#057A55] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#046C4E] disabled:cursor-not-allowed disabled:opacity-45"
              >
                {busyAction === 'out' ? '...' : 'Check out'}
              </motion.button>
            </div>
          </div>
        </motion.div>

        {loading
          ? Array.from({ length: 3 }).map((_, i) => <SkeletonCard key={i} />)
          : [
              {
                label: 'Present',
                count: data?.summary.present ?? 0,
                pct: `${data?.summary.presentPct ?? 0}%`,
                accent: 'text-[#057A55]',
              },
              {
                label: 'Late',
                count: data?.summary.late ?? 0,
                pct: `${data?.summary.latePct ?? 0}%`,
                accent: 'text-amber-600',
              },
              {
                label: 'Absent',
                count: data?.summary.absent ?? 0,
                pct: `${data?.summary.absentPct ?? 0}%`,
                accent: 'text-slate-500',
              },
            ].map((stat, idx) => (
              <motion.div
                key={stat.label}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, delay: 0.06 * (idx + 1), ease: EASE_SMOOTH }}
                className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs"
              >
                <p className="text-sm font-medium text-slate-500">{stat.label}</p>
                <p className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
                  <AnimatedNumber value={stat.count} />
                </p>
                <p className={`mt-2 text-xs font-semibold ${stat.accent}`}>{stat.pct}</p>
              </motion.div>
            ))}
      </div>

      {/* Today's records */}
      <div className="space-y-3">
        <h2 className="text-base font-bold text-slate-900">Today&apos;s records</h2>
        {loading ? (
          <SkeletonTable rows={5} cols={5} />
        ) : (
          <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200/80 text-left">
                <thead>
                  <tr className="bg-slate-50/60 text-xs font-semibold tracking-wide text-slate-500">
                    <th className="px-6 py-3.5">Employee</th>
                    <th className="px-6 py-3.5">Check in</th>
                    <th className="px-6 py-3.5">Check out</th>
                    <th className="px-6 py-3.5">Hours</th>
                    <th className="px-6 py-3.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {(data?.records || []).map((rec) => {
                    const statusInfo = STATUS_META[rec.status] || STATUS_META.PRESENT;
                    return (
                      <tr key={rec.id} className="transition-colors hover:bg-slate-50/70">
                        <td className="px-6 py-4 font-medium whitespace-nowrap text-slate-900">
                          {rec.employee?.fullName || 'Unknown'}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-slate-600">
                          {formatTime24(rec.checkIn)}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-slate-600">
                          {formatTime24(rec.checkOut)}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-slate-600">
                          {formatMinutes(rec.workMinutes)}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <StatusBadge label={statusInfo.label} variant={statusInfo.variant} />
                        </td>
                      </tr>
                    );
                  })}
                  {(!data || data.records.length === 0) && (
                    <tr>
                      <td colSpan={5} className="px-6 py-12 text-center text-sm text-slate-400">
                        No attendance records for this date.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
        </>
      )}
    </PageTransition>
  );
}
