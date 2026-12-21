import { AnimatePresence, motion } from 'framer-motion';
import { Megaphone, Pin, Plus, Trash2 } from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api, getApiErrorMessage } from '../lib/api';
import type { AnnouncementItem, AnnouncementPriority } from '../types/hrnest';
import { Modal } from './Modal';
import { EASE_SMOOTH } from './MotionPrimitives';

const PRIORITY_STYLES: Record<AnnouncementPriority, { label: string; badge: string }> = {
  URGENT: { label: 'Urgent', badge: 'bg-rose-100 text-rose-700' },
  EVENT: { label: 'Event', badge: 'bg-emerald-100 text-emerald-700' },
  INFO: { label: 'Policy / Info', badge: 'bg-slate-200/80 text-slate-700' },
};

export function AnnouncementsWidget() {
  const { isAdminOrHR } = useAuth();
  const { showToast } = useToast();

  const [items, setItems] = useState<AnnouncementItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    title: '',
    content: '',
    priority: 'INFO' as AnnouncementPriority,
    pinned: false,
  });

  const fetchAnnouncements = useCallback(async () => {
    try {
      const res = await api.get<{ announcements: AnnouncementItem[] }>('/announcements');
      setItems(res.data.announcements);
    } catch {
      // keep silent if endpoint is temporarily unavailable
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchAnnouncements();
  }, [fetchAnnouncements]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post('/announcements', form);
      showToast('Announcement published to workspace!', 'success');
      setModalOpen(false);
      setForm({ title: '', content: '', priority: 'INFO', pinned: false });
      await fetchAnnouncements();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to post announcement'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePin = async (item: AnnouncementItem) => {
    try {
      await api.patch(`/announcements/${item.id}`, { pinned: !item.pinned });
      showToast(item.pinned ? 'Unpinned announcement' : 'Pinned announcement to top', 'info');
      await fetchAnnouncements();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to update announcement'), 'error');
    }
  };

  const handleDelete = async (item: AnnouncementItem) => {
    try {
      await api.delete(`/announcements/${item.id}`);
      showToast('Announcement removed', 'info');
      await fetchAnnouncements();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to delete announcement'), 'error');
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay: 0.24, ease: EASE_SMOOTH }}
      className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-[#057A55]">
            <Megaphone className="h-4.5 w-4.5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900">Company notice board</h2>
            <p className="text-xs text-slate-500">Pinned updates, events, and HR policies</p>
          </div>
        </div>
        {isAdminOrHR && (
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#057A55] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#046C4E]"
          >
            <Plus className="h-3.5 w-3.5" />
            Post notice
          </button>
        )}
      </div>

      <div className="mt-5 space-y-3">
        {loading ? (
          <div className="space-y-3">
            <div className="skeleton-shimmer h-20 rounded-xl" />
            <div className="skeleton-shimmer h-20 rounded-xl" />
          </div>
        ) : (
          <AnimatePresence mode="popLayout">
            {items.slice(0, 5).map((item) => {
              const style = PRIORITY_STYLES[item.priority] || PRIORITY_STYLES.INFO;
              return (
                <motion.div
                  key={item.id}
                  layout
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, x: 24, scale: 0.98 }}
                  transition={{ duration: 0.22, ease: EASE_SMOOTH }}
                  className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-4 transition-colors hover:border-emerald-200"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {item.pinned && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-[#057A55]">
                            <Pin className="h-2.5 w-2.5 fill-current" /> Pinned
                          </span>
                        )}
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${style.badge}`}
                        >
                          {style.label}
                        </span>
                        <span className="text-[11px] text-slate-400">
                          {new Date(item.createdAt).toLocaleDateString('en-US', {
                            month: 'short',
                            day: 'numeric',
                          })}
                          {item.author?.fullName ? ` · ${item.author.fullName}` : ''}
                        </span>
                      </div>
                      <h3 className="mt-2 text-sm font-semibold text-slate-900">{item.title}</h3>
                      <p className="mt-1 text-xs leading-relaxed text-slate-600">{item.content}</p>
                    </div>

                    {isAdminOrHR && (
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => void handleTogglePin(item)}
                          title={item.pinned ? 'Unpin notice' : 'Pin notice'}
                          className={`cursor-pointer rounded-lg p-1.5 transition-colors hover:bg-slate-200/70 ${
                            item.pinned ? 'text-[#057A55]' : 'text-slate-400'
                          }`}
                        >
                          <Pin className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(item)}
                          title="Delete notice"
                          className="cursor-pointer rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>
        )}

        {!loading && items.length === 0 && (
          <div className="rounded-xl border border-dashed border-slate-300 py-8 text-center text-xs text-slate-400">
            No announcements posted yet.
          </div>
        )}
      </div>

      {/* Post Announcement Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Post company announcement"
        subtitle="Share important updates, events, or HR policies with everyone."
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700">Title</label>
            <input
              type="text"
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="Q4 All-Hands Townhall — Thursday 4 PM"
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#057A55] focus:ring-2 focus:ring-[#057A55]/20 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-slate-700">Priority / Category</label>
              <select
                value={form.priority}
                onChange={(e) =>
                  setForm({ ...form, priority: e.target.value as AnnouncementPriority })
                }
                className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#057A55] focus:outline-none"
              >
                <option value="INFO">Policy / Info</option>
                <option value="EVENT">Event</option>
                <option value="URGENT">Urgent</option>
              </select>
            </div>
            <div className="flex items-end pb-2">
              <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={form.pinned}
                  onChange={(e) => setForm({ ...form, pinned: e.target.checked })}
                  className="h-4 w-4 rounded border-slate-300 accent-[#057A55]"
                />
                Pin to top of notice board
              </label>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700">Message</label>
            <textarea
              rows={4}
              required
              value={form.content}
              onChange={(e) => setForm({ ...form, content: e.target.value })}
              placeholder="Write the full announcement details..."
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
              {saving ? 'Publishing...' : 'Publish notice'}
            </button>
          </div>
        </form>
      </Modal>
    </motion.div>
  );
}
