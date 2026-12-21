import { motion } from 'framer-motion';
import { CheckCircle2, ShieldCheck, TrendingUp, Users } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BrandLogo } from '../components/BrandLogo';
import { EASE_SMOOTH } from '../components/MotionPrimitives';
import { OfficeHeroBackdrop } from '../components/OfficeHeroBackdrop';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api, getApiErrorMessage } from '../lib/api';

const DEMO_ACCOUNTS = [
  { label: 'Admin', email: 'sara@acme.com', password: 'password123' },
  { label: 'HR Manager', email: 'mim@acme.com', password: 'password123' },
  { label: 'Employee', email: 'anika@acme.com', password: 'password123' },
];

export function LoginPage() {
  const { login } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [email, setEmail] = useState('sara@acme.com');
  const [password, setPassword] = useState('password123');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [slowWakeup, setSlowWakeup] = useState(false);

  // Silently wake up Render free-tier backend as soon as Login page opens
  useEffect(() => {
    api.get('/health').catch(() => {});
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    setSlowWakeup(false);
    const slowTimer = setTimeout(() => setSlowWakeup(true), 3500);
    try {
      await login(email, password);
      showToast('Welcome back to HRNest!', 'success');
      navigate('/', { replace: true });
    } catch (err) {
      setError(getApiErrorMessage(err, 'Unable to sign in'));
    } finally {
      clearTimeout(slowTimer);
      setSubmitting(false);
      setSlowWakeup(false);
    }
  };

  return (
    <div className="grid min-h-screen grid-cols-1 lg:grid-cols-2">
      {/* Left Brand Hero */}
      <div className="relative flex flex-col justify-center overflow-hidden bg-[#0F172A] px-6 py-12 text-white sm:px-12 lg:px-16 xl:px-24">
        <OfficeHeroBackdrop />

        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: EASE_SMOOTH }}
          className="relative z-10 mx-auto w-full max-w-md lg:mx-0"
        >
          <BrandLogo theme="dark" size="lg" />

          <h1 className="mt-7 text-3xl leading-tight font-bold tracking-tight text-white sm:text-4xl lg:text-5xl">
            People Management, Simplified.
          </h1>
          <p className="mt-4 text-sm text-slate-300 sm:text-base">
            Manage your people. Empower your workplace.
          </p>

          {/* Floating Workforce Preview Cards */}
          <div className="mt-10 hidden grid-cols-2 gap-3.5 sm:grid">
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.18, ease: EASE_SMOOTH }}
              className="rounded-2xl border border-white/10 bg-white/[0.06] p-4 backdrop-blur-md"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-300">Attendance today</span>
                <span className="relative flex h-2.5 w-2.5">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-400" />
                </span>
              </div>
              <p className="mt-2 text-2xl font-bold text-white">88%</p>
              <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-[#34D399]">
                <TrendingUp className="h-3 w-3" /> Live shift tracking
              </p>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.28, ease: EASE_SMOOTH }}
              className="rounded-2xl border border-white/10 bg-white/[0.06] p-4 backdrop-blur-md"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-300">Payroll cycle</span>
                <CheckCircle2 className="h-4 w-4 text-[#34D399]" />
              </div>
              <p className="mt-2 text-2xl font-bold text-white">৳ BDT</p>
              <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-slate-300">
                <ShieldCheck className="h-3 w-3 text-[#34D399]" /> One-click payslips
              </p>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.38, ease: EASE_SMOOTH }}
              className="col-span-2 flex items-center justify-between rounded-2xl border border-white/10 bg-white/[0.05] px-4 py-3 backdrop-blur-md"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#057A55]/30 text-[#34D399]">
                  <Users className="h-4.5 w-4.5" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-white">All-in-one HR Workspace</p>
                  <p className="text-[11px] text-slate-400">
                    Employees · Attendance · Leave · Payroll · Recruitment
                  </p>
                </div>
              </div>
            </motion.div>
          </div>
        </motion.div>
      </div>

      {/* Right Sign In Form Panel */}
      <div className="flex flex-col justify-center bg-white px-6 py-12 sm:px-12 lg:px-16 xl:px-24">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.08, ease: EASE_SMOOTH }}
          className="mx-auto w-full max-w-md"
        >
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Sign in</h2>
          <p className="mt-2 text-sm text-slate-500">Use your organization account.</p>

          {error && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              className="mt-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
            >
              {error}
            </motion.div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-5">
            <div>
              <label htmlFor="email" className="block text-sm font-semibold text-slate-800">
                Work email
              </label>
              <input
                id="email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="sara@acme.com"
                className="mt-1.5 block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition-shadow focus:border-[#057A55] focus:ring-3 focus:ring-[#057A55]/15 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="password" className="block text-sm font-semibold text-slate-800">
                Password
              </label>
              <input
                id="password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="mt-1.5 block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition-shadow focus:border-[#057A55] focus:ring-3 focus:ring-[#057A55]/15 focus:outline-none"
              />
            </div>

            <motion.button
              whileTap={{ scale: 0.985 }}
              type="submit"
              disabled={submitting}
              className="w-full cursor-pointer rounded-xl bg-[#057A55] px-4 py-3 text-sm font-semibold text-white shadow-sm shadow-emerald-900/15 transition-colors hover:bg-[#046C4E] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting
                ? slowWakeup
                  ? 'Waking up server (first load)...'
                  : 'Signing in...'
                : 'Sign in'}
            </motion.button>
          </form>

          <p className="mt-6 text-sm text-slate-500">
            New organization?{' '}
            <Link
              to="/register"
              className="font-semibold text-[#057A55] underline underline-offset-2 hover:text-[#046C4E]"
            >
              Create workspace
            </Link>
          </p>

          {/* One-click Demo Account Switcher */}
          <div className="mt-8 rounded-2xl border border-slate-200 bg-slate-50/80 p-4">
            <p className="text-xs font-semibold text-slate-800">Quick-fill demo accounts</p>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Click any role below to test role-based permissions:
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {DEMO_ACCOUNTS.map((acc) => {
                const selected = email === acc.email;
                return (
                  <button
                    key={acc.email}
                    type="button"
                    onClick={() => {
                      setEmail(acc.email);
                      setPassword(acc.password);
                    }}
                    className={`cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                      selected
                        ? 'border-[#057A55] bg-[#057A55] text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    {acc.label}
                  </button>
                );
              })}
            </div>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
