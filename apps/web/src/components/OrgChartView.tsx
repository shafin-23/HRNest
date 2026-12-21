import { AnimatePresence, motion } from 'framer-motion';
import {
  Building2,
  ChevronDown,
  ChevronUp,
  Crown,
  Maximize2,
  Users,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { api, getApiErrorMessage } from '../lib/api';
import { getInitials } from '../lib/format';
import type { EmployeeStatus, OrgChartResponse } from '../types/hrnest';
import { EASE_SMOOTH } from './MotionPrimitives';

const STATUS_DOT: Record<EmployeeStatus, string> = {
  ACTIVE: 'bg-emerald-500',
  ON_LEAVE: 'bg-amber-400',
  PROBATION: 'bg-slate-400',
  INACTIVE: 'bg-rose-400',
};

export function OrgChartView() {
  const [data, setData] = useState<OrgChartResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [zoom, setZoom] = useState(1);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  const fetchOrgChart = useCallback(async () => {
    setError('');
    try {
      const res = await api.get<OrgChartResponse>('/departments/org-chart');
      setData(res.data);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load org chart'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchOrgChart();
  }, [fetchOrgChart]);

  const toggleDept = (id: string) => {
    setCollapsed((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const setAllCollapsed = (state: boolean) => {
    if (!data) return;
    const next: Record<string, boolean> = {};
    for (const d of data.departments) next[d.id] = state;
    setCollapsed(next);
  };

  if (loading) {
    return (
      <div className="space-y-4 rounded-2xl border border-slate-200/80 bg-white p-8">
        <div className="skeleton-shimmer mx-auto h-20 w-64 rounded-2xl" />
        <div className="grid grid-cols-1 gap-4 pt-6 sm:grid-cols-3">
          <div className="skeleton-shimmer h-44 rounded-2xl" />
          <div className="skeleton-shimmer h-44 rounded-2xl" />
          <div className="skeleton-shimmer h-44 rounded-2xl" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
        {error}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Org Chart Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white px-4 py-3 shadow-xs">
        <div className="flex items-center gap-2 text-xs text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-emerald-500" /> Active
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-amber-400" /> On leave
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-slate-400" /> Probation
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setAllCollapsed(false)}
            className="cursor-pointer rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            Expand all
          </button>
          <button
            type="button"
            onClick={() => setAllCollapsed(true)}
            className="cursor-pointer rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            Collapse all
          </button>
          <div className="ml-1 inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-0.5">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.75, Number((z - 0.1).toFixed(2))))}
              className="cursor-pointer rounded p-1 text-slate-600 hover:bg-white"
              aria-label="Zoom out"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <span className="px-1.5 text-[11px] font-semibold text-slate-700">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(1.2, Number((z + 0.1).toFixed(2))))}
              className="cursor-pointer rounded p-1 text-slate-600 hover:bg-white"
              aria-label="Zoom in"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setZoom(1)}
              className="cursor-pointer rounded p-1 text-slate-600 hover:bg-white"
              aria-label="Reset zoom"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Tree Canvas */}
      <div className="overflow-x-auto rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs sm:p-8">
        <div
          style={{ transform: `scale(${zoom})`, transformOrigin: 'top center' }}
          className="min-w-fit transition-transform duration-200"
        >
          {/* Root Company Node */}
          <div className="flex flex-col items-center">
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, ease: EASE_SMOOTH }}
              className="flex items-center gap-3.5 rounded-2xl border-2 border-[#057A55] bg-[#0F172A] px-6 py-4 text-white shadow-lg shadow-slate-900/15"
            >
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#057A55] text-white">
                <Building2 className="h-5 w-5" />
              </div>
              <div>
                <p className="text-base font-bold text-white">{data?.company?.name || 'Acme Ltd.'}</p>
                <p className="text-xs text-slate-300">
                  {data?.company?.industry || 'Software'} · {data?.totalEmployees ?? 0} total
                  employees
                </p>
              </div>
            </motion.div>

            {/* Vertical Trunk Line */}
            <div className="h-8 w-0.5 bg-emerald-500/40" />
          </div>

          {/* Horizontal Connector Bar + Department Branches */}
          <div className="relative">
            {(data?.departments.length || 0) > 1 && (
              <div className="mx-auto hidden h-0.5 w-[82%] bg-emerald-500/35 lg:block" />
            )}

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {(data?.departments || []).map((dept, idx) => {
                const isCollapsed = Boolean(collapsed[dept.id]);
                return (
                  <motion.div
                    key={dept.id}
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.28, delay: idx * 0.05, ease: EASE_SMOOTH }}
                    className="flex flex-col items-center"
                  >
                    <div className="hidden h-5 w-0.5 bg-emerald-500/35 lg:block" />

                    {/* Department Node Card */}
                    <div className="w-full overflow-hidden rounded-2xl border border-slate-200/90 bg-slate-50/70 shadow-xs">
                      <button
                        type="button"
                        onClick={() => toggleDept(dept.id)}
                        className="flex w-full cursor-pointer items-center justify-between gap-2 border-b border-slate-200/80 bg-white px-4 py-3.5 text-left transition-colors hover:bg-emerald-50/40"
                      >
                        <div className="min-w-0">
                          <h3 className="truncate text-sm font-bold text-slate-900">{dept.name}</h3>
                          <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
                            <Users className="h-3 w-3 text-[#057A55]" />
                            {dept.totalCount} {dept.totalCount === 1 ? 'member' : 'members'}
                          </p>
                        </div>
                        <span className="rounded-lg bg-slate-100 p-1 text-slate-500">
                          {isCollapsed ? (
                            <ChevronDown className="h-4 w-4" />
                          ) : (
                            <ChevronUp className="h-4 w-4" />
                          )}
                        </span>
                      </button>

                      {/* Department Head */}
                      {dept.head && (
                        <div className="border-b border-slate-200/70 bg-emerald-50/60 px-4 py-3">
                          <div className="flex items-center gap-3">
                            <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#057A55] text-xs font-bold text-white">
                              {getInitials(dept.head.fullName)}
                              <span
                                className={`absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-white ${
                                  STATUS_DOT[dept.head.status]
                                }`}
                              />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <p className="truncate text-xs font-bold text-slate-900">
                                  {dept.head.fullName}
                                </p>
                                <Crown className="h-3 w-3 shrink-0 text-amber-500" />
                              </div>
                              <p className="truncate text-[11px] text-slate-500">
                                Head · {dept.head.roleTitle}
                              </p>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Collapsible Team Members */}
                      <AnimatePresence initial={false}>
                        {!isCollapsed && (
                          <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: 'auto', opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={{ duration: 0.22 }}
                            className="overflow-hidden"
                          >
                            <div className="space-y-2 p-3">
                              {dept.members.map((member) => (
                                <div
                                  key={member.id}
                                  className="flex items-center gap-2.5 rounded-xl border border-slate-200/80 bg-white px-3 py-2.5 shadow-2xs"
                                >
                                  <div className="relative flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-[11px] font-semibold text-emerald-700">
                                    {getInitials(member.fullName)}
                                    <span
                                      className={`absolute -right-0.5 -bottom-0.5 h-2 w-2 rounded-full ring-2 ring-white ${
                                        STATUS_DOT[member.status]
                                      }`}
                                    />
                                  </div>
                                  <div className="min-w-0 flex-1">
                                    <p className="truncate text-xs font-semibold text-slate-900">
                                      {member.fullName}
                                    </p>
                                    <p className="truncate text-[11px] text-slate-500">
                                      {member.roleTitle}
                                    </p>
                                  </div>
                                  <span className="text-[10px] font-medium text-slate-400">
                                    {member.employeeCode}
                                  </span>
                                </div>
                              ))}
                              {dept.members.length === 0 && (
                                <p className="py-2 text-center text-[11px] text-slate-400">
                                  {dept.head ? 'No direct reports yet' : 'No team members assigned'}
                                </p>
                              )}
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
