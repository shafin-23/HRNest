import { motion } from 'framer-motion';
import {
  AlertTriangle,
  Download,
  FileText,
  Lock,
  Trash2,
  Unlock,
  Upload,
} from 'lucide-react';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Modal } from '../components/Modal';
import {
  AnimatedNumber,
  PageTransition,
  SkeletonCard,
  SkeletonTable,
} from '../components/MotionPrimitives';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api, getApiErrorMessage } from '../lib/api';
import type { DocumentCategory, EmployeeDocumentItem, EmployeeItem } from '../types/hrnest';

interface DocumentsResponse {
  summary: {
    total: number;
    hrOnlyCount: number;
    expiringSoonCount: number;
    expiredCount: number;
  };
  documents: EmployeeDocumentItem[];
}

const CAT_LABELS: Record<DocumentCategory, string> = {
  CV_RESUME: 'CV / Resume',
  NID_PASSPORT: 'NID / Passport',
  CONTRACT: 'Employment Contract',
  CERTIFICATE: 'Certificate',
  OTHER: 'Other',
};

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function DocumentsPage() {
  const { user, isAdminOrHR } = useAuth();
  const { showToast } = useToast();
  const fileRef = useRef<HTMLInputElement>(null);

  const [category, setCategory] = useState<'ALL' | DocumentCategory>('ALL');
  const [employeeId, setEmployeeId] = useState('all');
  const [data, setData] = useState<DocumentsResponse | null>(null);
  const [employees, setEmployees] = useState<EmployeeItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [uploadOpen, setUploadOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    employeeId: '',
    title: '',
    category: 'CV_RESUME' as DocumentCategory,
    expiresAt: '',
    hrOnly: true,
    notes: '',
    fileName: '',
    mimeType: '',
    fileSize: 0,
    fileData: '',
  });

  const fetchDocuments = useCallback(async () => {
    try {
      const [docRes, empRes] = await Promise.all([
        api.get<DocumentsResponse>('/documents', {
          params: {
            ...(category !== 'ALL' ? { category } : {}),
            ...(employeeId !== 'all' ? { employeeId } : {}),
          },
        }),
        isAdminOrHR
          ? api.get<{ employees: EmployeeItem[] }>('/employees')
          : Promise.resolve({ data: { employees: [] } }),
      ]);
      setData(docRes.data);
      setEmployees(empRes.data.employees);
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to load documents'), 'error');
    } finally {
      setLoading(false);
    }
  }, [category, employeeId, isAdminOrHR, showToast]);

  useEffect(() => {
    void fetchDocuments();
  }, [fetchDocuments]);

  const handleFileSelect = (file?: File | null) => {
    if (!file) return;
    if (file.size > 6 * 1024 * 1024) {
      showToast('Please upload files smaller than 6 MB', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setForm((prev) => ({
          ...prev,
          title: prev.title || file.name.replace(/\.[^.]+$/, ''),
          fileName: file.name,
          mimeType: file.type || 'application/octet-stream',
          fileSize: file.size,
          fileData: reader.result as string,
        }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.fileData) {
      showToast('Please select a file to upload', 'error');
      return;
    }
    setSaving(true);
    try {
      await api.post('/documents', {
        ...(isAdminOrHR ? { employeeId: form.employeeId } : {}),
        title: form.title,
        category: form.category,
        fileName: form.fileName,
        mimeType: form.mimeType,
        fileSize: form.fileSize,
        fileData: form.fileData,
        expiresAt: form.expiresAt || null,
        hrOnly: isAdminOrHR ? form.hrOnly : false,
        notes: form.notes || null,
      });
      showToast(`Uploaded "${form.title}" to Document Vault`, 'success');
      setUploadOpen(false);
      setForm({
        employeeId: employees[0]?.id || '',
        title: '',
        category: 'CV_RESUME',
        expiresAt: '',
        hrOnly: true,
        notes: '',
        fileName: '',
        mimeType: '',
        fileSize: 0,
        fileData: '',
      });
      if (fileRef.current) fileRef.current.value = '';
      await fetchDocuments();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to upload document'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDownload = async (doc: EmployeeDocumentItem) => {
    try {
      const res = await api.get<{ fileName: string; fileData: string }>(
        `/documents/${doc.id}/download`
      );
      const a = document.createElement('a');
      a.href = res.data.fileData;
      a.download = res.data.fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      showToast(`Downloaded ${res.data.fileName}`, 'info');
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Unable to download document'), 'error');
    }
  };

  const handleToggleLock = async (doc: EmployeeDocumentItem) => {
    try {
      await api.patch(`/documents/${doc.id}`, { hrOnly: !doc.hrOnly });
      showToast(
        !doc.hrOnly ? 'Restricted to Admin/HR only' : 'Unlocked for employee self-view',
        'info'
      );
      await fetchDocuments();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to update access'), 'error');
    }
  };

  const handleDelete = async (doc: EmployeeDocumentItem) => {
    try {
      await api.delete(`/documents/${doc.id}`);
      showToast(`Deleted "${doc.title}"`, 'info');
      await fetchDocuments();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to delete document'), 'error');
    }
  };

  const alertCount = (data?.summary.expiringSoonCount ?? 0) + (data?.summary.expiredCount ?? 0);

  return (
    <PageTransition>
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Employee Documents
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Secure vault for CVs, NID/Passports, contracts, certificates & expiry tracking
          </p>
        </div>

        <motion.button
          whileTap={{ scale: 0.97 }}
          type="button"
          onClick={() => {
            setForm((prev) => ({
              ...prev,
              employeeId: isAdminOrHR
                ? prev.employeeId || employees[0]?.id || ''
                : user?.employeeId || '',
              hrOnly: isAdminOrHR ? prev.hrOnly : false,
            }));
            setUploadOpen(true);
          }}
          className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#057A55] px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#046C4E] sm:w-auto"
        >
          <Upload className="h-4 w-4" />
          Upload document
        </motion.button>
      </div>

      {/* Expiry Reminder Banner */}
      {alertCount > 0 && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-300/80 bg-amber-50 px-4 py-3.5 text-sm text-amber-800 dark:bg-amber-900/20 dark:text-amber-300">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <div>
            <p className="font-semibold">Document Expiry Reminder</p>
            <p className="mt-0.5 text-xs">
              {data?.summary.expiringSoonCount ?? 0} document(s) expiring within 30 days
              {(data?.summary.expiredCount ?? 0) > 0
                ? ` and ${data?.summary.expiredCount} already expired`
                : ''}
              . Review and request renewals promptly.
            </p>
          </div>
        </div>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {loading ? (
          Array.from({ length: 4 }).map((_, i) => <SkeletonCard key={i} lines={2} />)
        ) : (
          <>
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
              <p className="text-sm font-medium text-slate-500">Total documents</p>
              <p className="mt-2 text-3xl font-bold text-slate-900">
                <AnimatedNumber value={data?.summary.total ?? 0} />
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
              <p className="text-sm font-medium text-slate-500">Admin / HR restricted</p>
              <p className="mt-2 text-3xl font-bold text-[#057A55]">
                <AnimatedNumber value={data?.summary.hrOnlyCount ?? 0} />
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
              <p className="text-sm font-medium text-slate-500">Expiring in 30 days</p>
              <p className="mt-2 text-3xl font-bold text-amber-600">
                <AnimatedNumber value={data?.summary.expiringSoonCount ?? 0} />
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
              <p className="text-sm font-medium text-slate-500">Expired</p>
              <p className="mt-2 text-3xl font-bold text-rose-600">
                <AnimatedNumber value={data?.summary.expiredCount ?? 0} />
              </p>
            </div>
          </>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2">
          {(
            [
              { key: 'ALL', label: 'All' },
              { key: 'CV_RESUME', label: 'CV / Resume' },
              { key: 'NID_PASSPORT', label: 'NID / Passport' },
              { key: 'CONTRACT', label: 'Contracts' },
              { key: 'CERTIFICATE', label: 'Certificates' },
            ] as const
          ).map((c) => (
            <button
              key={c.key}
              type="button"
              onClick={() => setCategory(c.key)}
              className={`cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                category === c.key
                  ? 'border-[#057A55] bg-[#057A55] text-white'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>

        {isAdminOrHR && (
          <select
            value={employeeId}
            onChange={(e) => setEmployeeId(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 focus:border-[#057A55] focus:outline-none sm:w-52"
          >
            <option value="all">All employees</option>
            {employees.map((e) => (
              <option key={e.id} value={e.id}>
                {e.fullName}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Documents Vault Table */}
      {loading ? (
        <SkeletonTable rows={5} cols={6} />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200/80 text-left">
              <thead>
                <tr className="bg-slate-50/60 text-xs font-semibold text-slate-500">
                  <th className="px-6 py-3.5">Document</th>
                  <th className="px-6 py-3.5">Employee</th>
                  <th className="px-6 py-3.5">Category</th>
                  <th className="px-6 py-3.5">Expiry</th>
                  <th className="px-6 py-3.5">Access</th>
                  <th className="px-6 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {(data?.documents || []).map((doc) => (
                  <tr key={doc.id} className="hover:bg-slate-50/70">
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-[#057A55]">
                          <FileText className="h-4.5 w-4.5" />
                        </div>
                        <div>
                          <p className="font-semibold text-slate-900">{doc.title}</p>
                          <p className="text-xs text-slate-400">
                            {doc.fileName} · {formatFileSize(doc.fileSize)}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <p className="font-medium text-slate-800">{doc.employee.fullName}</p>
                      <p className="text-xs text-slate-400">
                        {doc.employee.department?.name || 'General'}
                      </p>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-xs font-medium text-slate-600">
                      {CAT_LABELS[doc.category]}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      {doc.expiryState === 'EXPIRED' ? (
                        <StatusBadge label="Expired" variant="red" />
                      ) : doc.expiryState === 'EXPIRING_SOON' ? (
                        <StatusBadge
                          label={`Expires in ${doc.daysUntilExpiry}d`}
                          variant="amber"
                        />
                      ) : doc.expiryState === 'VALID' && doc.expiresAt ? (
                        <span className="text-xs text-slate-500">
                          {new Date(doc.expiresAt).toLocaleDateString()}
                        </span>
                      ) : (
                        <span className="text-xs text-slate-400">No expiry</span>
                      )}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      {doc.hrOnly ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-slate-200/80 px-2.5 py-1 text-xs font-semibold text-slate-700">
                          <Lock className="h-3 w-3" /> Admin/HR Only
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                          <Unlock className="h-3 w-3" /> Shared
                        </span>
                      )}
                    </td>
                    <td className="px-6 py-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleDownload(doc)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-emerald-300 hover:text-[#057A55]"
                        >
                          <Download className="h-3.5 w-3.5" />
                          Download
                        </button>
                        {isAdminOrHR && (
                          <>
                            <button
                              type="button"
                              onClick={() => void handleToggleLock(doc)}
                              title={doc.hrOnly ? 'Unlock for employee' : 'Restrict to Admin/HR only'}
                              className="cursor-pointer rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 hover:bg-slate-50"
                            >
                              {doc.hrOnly ? (
                                <Unlock className="h-3.5 w-3.5" />
                              ) : (
                                <Lock className="h-3.5 w-3.5" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDelete(doc)}
                              title="Delete document"
                              className="cursor-pointer rounded-lg border border-slate-200 bg-white p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}

                {(!data || data.documents.length === 0) && (
                  <tr>
                    <td colSpan={6} className="px-6 py-12 text-center text-sm text-slate-400">
                      No documents found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Upload Document Modal */}
      <Modal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        title={isAdminOrHR ? 'Upload employee document' : 'Upload my document'}
        subtitle={
          isAdminOrHR
            ? 'Store CVs, NID/Passport copies, contracts, or certificates securely.'
            : 'Upload your CV / Resume, NID / Passport, or certificates for HR verification.'
        }
      >
        <form onSubmit={handleUpload} className="space-y-4">
          <div className={`grid grid-cols-1 gap-4 ${isAdminOrHR ? 'sm:grid-cols-2' : ''}`}>
            {isAdminOrHR && (
              <div>
                <label className="block text-sm font-medium text-slate-700">Employee</label>
                <select
                  required
                  value={form.employeeId}
                  onChange={(e) => setForm({ ...form, employeeId: e.target.value })}
                  className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#057A55] focus:outline-none"
                >
                  <option value="">Select employee</option>
                  {employees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.fullName}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div>
              <label className="block text-sm font-medium text-slate-700">Category</label>
              <select
                value={form.category}
                onChange={(e) =>
                  setForm({ ...form, category: e.target.value as DocumentCategory })
                }
                className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#057A55] focus:outline-none"
              >
                <option value="CV_RESUME">CV / Resume</option>
                <option value="NID_PASSPORT">NID / Passport</option>
                <option value="CONTRACT">Employment Contract</option>
                <option value="CERTIFICATE">Certificate</option>
                <option value="OTHER">Other</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700">Document title</label>
            <input
              type="text"
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="Signed Employment Agreement 2026"
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#057A55] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700">File (PDF, Image, DOC, TXT · max 6 MB)</label>
            <div className="mt-1 flex items-center justify-between rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-3">
              <span className="truncate text-xs text-slate-600">
                {form.fileName
                  ? `${form.fileName} (${formatFileSize(form.fileSize)})`
                  : 'No file selected'}
              </span>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="cursor-pointer rounded-lg bg-[#057A55] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#046C4E]"
              >
                Choose file
              </button>
              <input
                ref={fileRef}
                type="file"
                className="hidden"
                onChange={(e) => handleFileSelect(e.target.files?.[0])}
              />
            </div>
          </div>

          <div className={`grid grid-cols-1 gap-4 ${isAdminOrHR ? 'sm:grid-cols-2' : ''}`}>
            <div>
              <label className="block text-sm font-medium text-slate-700">
                Expiry date (optional)
              </label>
              <input
                type="date"
                value={form.expiresAt}
                onChange={(e) => setForm({ ...form, expiresAt: e.target.value })}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#057A55] focus:outline-none"
              />
            </div>
            {isAdminOrHR && (
              <div className="flex items-end pb-2">
                <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={form.hrOnly}
                    onChange={(e) => setForm({ ...form, hrOnly: e.target.checked })}
                    className="h-4 w-4 accent-[#057A55]"
                  />
                  Admin / HR-only access
                </label>
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setUploadOpen(false)}
              className="cursor-pointer rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="cursor-pointer rounded-lg bg-[#057A55] px-5 py-2 text-sm font-semibold text-white hover:bg-[#046C4E] disabled:opacity-60"
            >
              {saving ? 'Uploading...' : 'Upload document'}
            </button>
          </div>
        </form>
      </Modal>
    </PageTransition>
  );
}
