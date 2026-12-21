import { motion } from 'framer-motion';
import {
  ChevronLeft,
  ChevronRight,
  MapPin,
  Plus,
  Trash2,
} from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import { Modal } from '../components/Modal';
import { PageTransition } from '../components/MotionPrimitives';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api, getApiErrorMessage } from '../lib/api';
import type { CalendarEventType, CalendarFeedItem } from '../types/hrnest';

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const KIND_STYLES: Record<
  CalendarFeedItem['kind'],
  { label: string; pill: string; dot: string }
> = {
  HOLIDAY: { label: 'Holiday', pill: 'bg-rose-100 text-rose-700', dot: 'bg-rose-500' },
  COMPANY_EVENT: { label: 'Event', pill: 'bg-emerald-100 text-emerald-700', dot: 'bg-[#057A55]' },
  MEETING: { label: 'Meeting', pill: 'bg-sky-100 text-sky-700', dot: 'bg-sky-500' },
  DEADLINE: { label: 'Deadline', pill: 'bg-amber-100 text-amber-700', dot: 'bg-amber-500' },
  LEAVE: { label: 'Leave', pill: 'bg-violet-100 text-violet-700', dot: 'bg-violet-500' },
  INTERVIEW: { label: 'Interview', pill: 'bg-indigo-100 text-indigo-700', dot: 'bg-indigo-500' },
};

export function CalendarPage() {
  const { isAdminOrHR } = useAuth();
  const { showToast } = useToast();

  const [month, setMonth] = useState(() => new Date().getMonth() + 1);
  const [year, setYear] = useState(() => new Date().getFullYear());
  const [selectedDay, setSelectedDay] = useState(() => new Date().toISOString().slice(0, 10));
  const [items, setItems] = useState<CalendarFeedItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(() => ({
    title: '',
    description: '',
    eventType: 'COMPANY_EVENT' as CalendarEventType,
    startDate: new Date().toISOString().slice(0, 10),
    endDate: new Date().toISOString().slice(0, 10),
    location: '',
  }));

  const fetchCalendar = useCallback(async () => {
    try {
      const res = await api.get<{ items: CalendarFeedItem[] }>('/calendar', {
        params: { month, year },
      });
      setItems(res.data.items);
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to load company calendar'), 'error');
    } finally {
      setLoading(false);
    }
  }, [month, year, showToast]);

  useEffect(() => {
    void fetchCalendar();
  }, [fetchCalendar]);

  const goMonth = (delta: number) => {
    const next = new Date(year, month - 1 + delta, 1);
    setMonth(next.getMonth() + 1);
    setYear(next.getFullYear());
  };

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post('/calendar/events', form);
      showToast(`Added "${form.title}" to Company Calendar`, 'success');
      setModalOpen(false);
      setForm({
        title: '',
        description: '',
        eventType: 'COMPANY_EVENT',
        startDate: selectedDay,
        endDate: selectedDay,
        location: '',
      });
      await fetchCalendar();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to create event'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteEvent = async (id: string) => {
    try {
      await api.delete(`/calendar/events/${id}`);
      showToast('Event removed from calendar', 'info');
      await fetchCalendar();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to delete event'), 'error');
    }
  };

  // Build calendar cells
  const firstDayDow = new Date(year, month - 1, 1).getDay();
  const daysInMonth = new Date(year, month, 0).getDate();
  const todayStr = new Date().toISOString().slice(0, 10);

  const cells: (string | null)[] = [
    ...Array.from({ length: firstDayDow }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => {
      const d = String(i + 1).padStart(2, '0');
      const m = String(month).padStart(2, '0');
      return `${year}-${m}-${d}`;
    }),
  ];

  const itemsForDay = (dateStr: string) =>
    items.filter((it) => it.startDate <= dateStr && it.endDate >= dateStr);

  const selectedDayItems = itemsForDay(selectedDay);

  return (
    <PageTransition>
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Company Calendar
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Unified schedule of holidays, company events, approved leaves & candidate interviews
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white p-1">
            <button
              type="button"
              onClick={() => goMonth(-1)}
              className="cursor-pointer rounded-lg p-1.5 text-slate-600 hover:bg-slate-100"
              aria-label="Previous month"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="min-w-[130px] text-center text-sm font-semibold text-slate-800">
              {MONTHS[month - 1]} {year}
            </span>
            <button
              type="button"
              onClick={() => goMonth(1)}
              className="cursor-pointer rounded-lg p-1.5 text-slate-600 hover:bg-slate-100"
              aria-label="Next month"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          {isAdminOrHR && (
            <motion.button
              whileTap={{ scale: 0.97 }}
              type="button"
              onClick={() => {
                setForm((p) => ({ ...p, startDate: selectedDay, endDate: selectedDay }));
                setModalOpen(true);
              }}
              className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#057A55] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#046C4E] sm:flex-initial"
            >
              <Plus className="h-4 w-4" />
              Add event
            </motion.button>
          )}
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-slate-600">
        {Object.entries(KIND_STYLES).map(([k, st]) => (
          <span key={k} className="inline-flex items-center gap-1.5">
            <span className={`h-2.5 w-2.5 rounded-full ${st.dot}`} />
            {st.label}
          </span>
        ))}
      </div>

      {/* Calendar + Agenda Split */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* Month Grid */}
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs lg:col-span-2">
          <div className="grid grid-cols-7 border-b border-slate-200/80 bg-slate-50/70 text-center text-xs font-semibold text-slate-500">
            {WEEKDAYS.map((day, idx) => (
              <div
                key={day}
                className={`py-3 ${idx === 5 || idx === 6 ? 'text-slate-400' : ''}`}
              >
                {day}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 divide-x divide-y divide-slate-100">
            {cells.map((dateStr, idx) => {
              if (!dateStr) {
                return <div key={`empty-${idx}`} className="min-h-[84px] bg-slate-50/40 sm:min-h-[100px]" />;
              }
              const dayNum = Number(dateStr.slice(-2));
              const dow = idx % 7;
              const isWeekend = dow === 5 || dow === 6;
              const isToday = dateStr === todayStr;
              const isSelected = dateStr === selectedDay;
              const dayItems = itemsForDay(dateStr);

              return (
                <button
                  key={dateStr}
                  type="button"
                  onClick={() => setSelectedDay(dateStr)}
                  className={`flex min-h-[84px] cursor-pointer flex-col items-start p-1.5 text-left transition-colors sm:min-h-[100px] sm:p-2 ${
                    isSelected
                      ? 'bg-emerald-50/70 ring-2 ring-[#057A55] ring-inset'
                      : isWeekend
                        ? 'bg-slate-50/60 hover:bg-slate-100/70'
                        : 'hover:bg-slate-50'
                  }`}
                >
                  <span
                    className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold ${
                      isToday
                        ? 'bg-[#057A55] text-white'
                        : isWeekend
                          ? 'text-slate-400'
                          : 'text-slate-800'
                    }`}
                  >
                    {dayNum}
                  </span>

                  <div className="mt-1 w-full space-y-1">
                    {dayItems.slice(0, 2).map((it) => (
                      <div
                        key={it.id}
                        className={`truncate rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                          KIND_STYLES[it.kind].pill
                        }`}
                      >
                        {it.title}
                      </div>
                    ))}
                    {dayItems.length > 2 && (
                      <p className="px-1 text-[10px] font-semibold text-slate-400">
                        +{dayItems.length - 2} more
                      </p>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected Day Agenda & Month Highlights */}
        <div className="space-y-5">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
            <h2 className="text-sm font-bold text-slate-900">
              Agenda ·{' '}
              {new Date(`${selectedDay}T00:00:00`).toLocaleDateString('en-US', {
                weekday: 'short',
                month: 'short',
                day: 'numeric',
              })}
            </h2>

            <div className="mt-4 space-y-3">
              {selectedDayItems.map((it) => (
                <div
                  key={it.id}
                  className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-3.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          KIND_STYLES[it.kind].pill
                        }`}
                      >
                        {KIND_STYLES[it.kind].label}
                      </span>
                      <p className="mt-1.5 text-sm font-semibold text-slate-900">{it.title}</p>
                    </div>
                    {isAdminOrHR && it.deletable && (
                      <button
                        type="button"
                        onClick={() => void handleDeleteEvent(it.id)}
                        className="cursor-pointer rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  {it.description && (
                    <p className="mt-1 text-xs text-slate-500">{it.description}</p>
                  )}
                  {it.location && (
                    <p className="mt-1.5 inline-flex items-center gap-1 text-[11px] text-slate-400">
                      <MapPin className="h-3 w-3" /> {it.location}
                    </p>
                  )}
                </div>
              ))}
              {!loading && selectedDayItems.length === 0 && (
                <p className="rounded-xl border border-dashed border-slate-200 py-6 text-center text-xs text-slate-400">
                  No events scheduled on this date.
                </p>
              )}
            </div>
          </div>

          {/* All Month Highlights */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
            <h2 className="text-sm font-bold text-slate-900">
              This month ({items.length})
            </h2>
            <div className="mt-3 max-h-64 space-y-2 overflow-y-auto pr-1">
              {items.map((it) => (
                <button
                  key={`list-${it.id}`}
                  type="button"
                  onClick={() => setSelectedDay(it.startDate)}
                  className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-slate-50"
                >
                  <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${KIND_STYLES[it.kind].dot}`} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-slate-800">{it.title}</p>
                    <p className="text-[10px] text-slate-400">
                      {it.startDate === it.endDate ? it.startDate : `${it.startDate} → ${it.endDate}`}
                    </p>
                  </div>
                </button>
              ))}
              {!loading && items.length === 0 && (
                <p className="py-4 text-center text-xs text-slate-400">No items this month.</p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Add Event Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Add calendar event"
        subtitle="Schedule a public holiday, company event, meeting, or HR deadline."
      >
        <form onSubmit={handleCreateEvent} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700">Title</label>
            <input
              type="text"
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="Annual Team Retreat"
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#057A55] focus:outline-none"
            />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-slate-700">Event type</label>
              <select
                value={form.eventType}
                onChange={(e) =>
                  setForm({ ...form, eventType: e.target.value as CalendarEventType })
                }
                className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#057A55] focus:outline-none"
              >
                <option value="COMPANY_EVENT">Company Event</option>
                <option value="HOLIDAY">Public Holiday</option>
                <option value="MEETING">Meeting</option>
                <option value="DEADLINE">Deadline</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700">Location</label>
              <input
                type="text"
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
                placeholder="Dhaka HQ / Google Meet"
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#057A55] focus:outline-none"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-slate-700">Start date</label>
              <input
                type="date"
                required
                value={form.startDate}
                onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#057A55] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700">End date</label>
              <input
                type="date"
                required
                value={form.endDate}
                onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#057A55] focus:outline-none"
              />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700">Description</label>
            <textarea
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#057A55] focus:outline-none"
            />
          </div>
          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="cursor-pointer rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="cursor-pointer rounded-lg bg-[#057A55] px-5 py-2 text-sm font-semibold text-white hover:bg-[#046C4E]"
            >
              {saving ? 'Saving...' : 'Add event'}
            </button>
          </div>
        </form>
      </Modal>
    </PageTransition>
  );
}
