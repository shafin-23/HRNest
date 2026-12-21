import { CheckCircle2, Download, FileSpreadsheet, Upload, XCircle } from 'lucide-react';
import { useRef, useState } from 'react';
import { useToast } from '../context/ToastContext';
import { api, getApiErrorMessage } from '../lib/api';
import { exportToCsv } from '../lib/csv';
import { formatBDT } from '../lib/format';
import type { EmployeeStatus } from '../types/hrnest';
import { Modal } from './Modal';

interface CsvImportModalProps {
  open: boolean;
  onClose: () => void;
  onImported: () => void;
}

interface ParsedRow {
  fullName: string;
  email: string;
  phone?: string;
  department?: string;
  roleTitle: string;
  status: EmployeeStatus;
  baseSalary: number;
  allowances: number;
  deductions: number;
  error?: string;
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function normalizeStatus(raw: string): EmployeeStatus {
  const val = raw.trim().toUpperCase().replace(/\s+/g, '_');
  if (val === 'ON_LEAVE' || val === 'PROBATION' || val === 'INACTIVE') return val;
  return 'ACTIVE';
}

export function CsvImportModal({ open, onClose, onImported }: CsvImportModalProps) {
  const { showToast } = useToast();
  const fileRef = useRef<HTMLInputElement>(null);

  const [fileName, setFileName] = useState('');
  const [rows, setRows] = useState<ParsedRow[]>([]);
  const [importing, setImporting] = useState(false);
  const [dragActive, setDragActive] = useState(false);

  const reset = () => {
    setFileName('');
    setRows([]);
    if (fileRef.current) fileRef.current.value = '';
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  const processCsvText = (text: string, name: string) => {
    const clean = text.replace(/^\uFEFF/, '').trim();
    const lines = clean.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length < 2) {
      showToast('CSV must contain a header row and at least 1 employee row', 'error');
      return;
    }

    const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ''));
    const findIdx = (...keys: string[]) => headers.findIndex((h) => keys.includes(h));

    const nameIdx = findIdx('fullname', 'name', 'employeename');
    const emailIdx = findIdx('email', 'workemail');
    const phoneIdx = findIdx('phone', 'mobile');
    const deptIdx = findIdx('department', 'dept');
    const roleIdx = findIdx('roletitle', 'role', 'title', 'designation');
    const statusIdx = findIdx('status');
    const salaryIdx = findIdx('basesalary', 'basic', 'salary', 'basicsalary');
    const allowIdx = findIdx('allowances', 'allowance');
    const dedIdx = findIdx('deductions', 'deduction');

    if (nameIdx === -1 || emailIdx === -1 || roleIdx === -1) {
      showToast('CSV must include Full Name, Email, and Role columns', 'error');
      return;
    }

    const parsed: ParsedRow[] = lines.slice(1).map((line) => {
      const cols = parseCsvLine(line);
      const fullName = cols[nameIdx] || '';
      const email = (cols[emailIdx] || '').toLowerCase();
      const roleTitle = cols[roleIdx] || '';
      const baseSalary = Number((cols[salaryIdx] || '50000').replace(/[^0-9.]/g, '')) || 50000;
      const allowances = Number((cols[allowIdx] || '5000').replace(/[^0-9.]/g, '')) || 0;
      const deductions = Number((cols[dedIdx] || '3000').replace(/[^0-9.]/g, '')) || 0;

      let error: string | undefined;
      if (fullName.length < 2) error = 'Name missing';
      else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) error = 'Invalid email';
      else if (roleTitle.length < 2) error = 'Role missing';

      return {
        fullName,
        email,
        phone: phoneIdx >= 0 ? cols[phoneIdx] : undefined,
        department: deptIdx >= 0 ? cols[deptIdx] : undefined,
        roleTitle,
        status: statusIdx >= 0 ? normalizeStatus(cols[statusIdx] || '') : 'ACTIVE',
        baseSalary,
        allowances,
        deductions,
        error,
      };
    });

    setFileName(name);
    setRows(parsed);
  };

  const handleFile = (file?: File | null) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        processCsvText(reader.result, file.name);
      }
    };
    reader.readAsText(file);
  };

  const handleDownloadSample = () => {
    exportToCsv(
      'hrnest-employee-template.csv',
      ['Full Name', 'Email', 'Department', 'Role', 'Status', 'Basic Salary', 'Allowances', 'Deductions', 'Phone'],
      [
        ['Mahmudul Hasan', 'mahmud@acme.com', 'Engineering', 'Full Stack Engineer', 'ACTIVE', 82000, 12000, 7000, '+880 1711-223344'],
        ['Tasnim Chowdhury', 'tasnim@acme.com', 'Design', 'UX Researcher', 'PROBATION', 62000, 8000, 5000, '+880 1711-334455'],
        ['Ashraf Uddin', 'ashraf@acme.com', 'Finance', 'Accounts Executive', 'ACTIVE', 58000, 7500, 4800, '+880 1711-445566'],
      ]
    );
    showToast('Downloaded sample CSV template', 'info');
  };

  const validRows = rows.filter((r) => !r.error);

  const handleImport = async () => {
    if (validRows.length === 0) return;
    setImporting(true);
    try {
      const res = await api.post<{ imported: number; skippedCount: number }>('/employees/bulk', {
        employees: validRows.map(({ error: _e, ...rest }) => rest),
      });
      const msg =
        res.data.skippedCount > 0
          ? `Imported ${res.data.imported} employees (${res.data.skippedCount} duplicate emails skipped)`
          : `Imported ${res.data.imported} employees successfully!`;
      showToast(msg, 'success');
      onImported();
      handleClose();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Bulk CSV import failed'), 'error');
    } finally {
      setImporting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="Bulk import employees (CSV)"
      subtitle="Upload a CSV spreadsheet to preview, validate, and import multiple employees at once."
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-4">
        {/* Drop Zone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragActive(false);
            handleFile(e.dataTransfer.files?.[0]);
          }}
          className={`flex flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-8 text-center transition-colors ${
            dragActive
              ? 'border-[#057A55] bg-emerald-50/70'
              : 'border-slate-300 bg-slate-50/60 hover:border-emerald-400'
          }`}
        >
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-100 text-[#057A55]">
            <Upload className="h-5 w-5" />
          </div>
          <p className="mt-3 text-sm font-semibold text-slate-900">
            {fileName ? `Loaded: ${fileName}` : 'Drop your CSV file here, or browse'}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Columns: Full Name, Email, Department, Role, Status, Basic Salary, Allowances, Deductions
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#057A55] px-4 py-2 text-xs font-semibold text-white hover:bg-[#046C4E]"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Choose CSV file
            </button>
            <button
              type="button"
              onClick={handleDownloadSample}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" />
              Download template
            </button>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(e) => handleFile(e.target.files?.[0])}
          />
        </div>

        {/* Validation Preview */}
        {rows.length > 0 && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-700">
                Preview ({validRows.length} valid / {rows.length} total rows)
              </span>
              <button
                type="button"
                onClick={reset}
                className="cursor-pointer font-medium text-rose-600 hover:underline"
              >
                Clear file
              </button>
            </div>
            <div className="max-h-56 overflow-auto rounded-xl border border-slate-200">
              <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                <thead className="bg-slate-50 text-slate-500">
                  <tr>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2">Name</th>
                    <th className="px-3 py-2">Email</th>
                    <th className="px-3 py-2">Dept</th>
                    <th className="px-3 py-2">Role</th>
                    <th className="px-3 py-2">Basic</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.map((r, idx) => (
                    <tr key={`${r.email}-${idx}`}>
                      <td className="px-3 py-2 whitespace-nowrap">
                        {r.error ? (
                          <span className="inline-flex items-center gap-1 text-rose-600">
                            <XCircle className="h-3.5 w-3.5" /> {r.error}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[#057A55]">
                            <CheckCircle2 className="h-3.5 w-3.5" /> Ready
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2 font-medium text-slate-900">{r.fullName}</td>
                      <td className="px-3 py-2 text-slate-600">{r.email}</td>
                      <td className="px-3 py-2 text-slate-600">{r.department || '—'}</td>
                      <td className="px-3 py-2 text-slate-600">{r.roleTitle}</td>
                      <td className="px-3 py-2 text-slate-600">{formatBDT(r.baseSalary)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="flex flex-col-reverse gap-2.5 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={handleClose}
            className="cursor-pointer rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={importing || validRows.length === 0}
            onClick={() => void handleImport()}
            className="cursor-pointer rounded-xl bg-[#057A55] px-5 py-2 text-sm font-semibold text-white hover:bg-[#046C4E] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {importing ? 'Importing...' : `Import ${validRows.length} employee${validRows.length === 1 ? '' : 's'}`}
          </button>
        </div>
      </div>
    </Modal>
  );
}
