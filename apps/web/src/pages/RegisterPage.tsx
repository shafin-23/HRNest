import { motion } from 'framer-motion';
import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BrandLogo } from '../components/BrandLogo';
import { EASE_SMOOTH } from '../components/MotionPrimitives';
import { OfficeHeroBackdrop } from '../components/OfficeHeroBackdrop';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { getApiErrorMessage } from '../lib/api';

export function RegisterPage() {
  const { register } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    companyName: '',
    industry: '',
    workWeek: '',
    fullName: '',
    email: '',
    password: '',
  });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await register(form);
      showToast(`Workspace "${form.companyName}" created!`, 'success');
      navigate('/', { replace: true });
    } catch (err) {
      setError(getApiErrorMessage(err, 'Unable to create workspace'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid min-h-screen grid-cols-1 lg:grid-cols-2">
      {/* Left Brand Panel */}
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
            Launch your company workspace in seconds — employees, attendance, leave, payroll, and
            recruitment in one unified platform.
          </p>
        </motion.div>
      </div>

      {/* Right Form Panel */}
      <div className="flex flex-col justify-center bg-white px-6 py-12 sm:px-12 lg:px-16 xl:px-24">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.08, ease: EASE_SMOOTH }}
          className="mx-auto w-full max-w-md"
        >
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Create workspace
          </h2>
          <p className="mt-2 text-sm text-slate-500">Set up your organization and admin account.</p>

          {error && (
            <div className="mt-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label className="block text-sm font-semibold text-slate-800">Company name</label>
              <input
                type="text"
                required
                value={form.companyName}
                onChange={(e) => setForm({ ...form, companyName: e.target.value })}
                placeholder="Example: Acme Ltd."
                className="mt-1.5 block w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#057A55] focus:ring-3 focus:ring-[#057A55]/15 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-sm font-semibold text-slate-800">Industry</label>
                <input
                  type="text"
                  required
                  value={form.industry}
                  onChange={(e) => setForm({ ...form, industry: e.target.value })}
                  placeholder="Example: Software"
                  className="mt-1.5 block w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#057A55] focus:ring-3 focus:ring-[#057A55]/15 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-800">Work week</label>
                <input
                  type="text"
                  required
                  value={form.workWeek}
                  onChange={(e) => setForm({ ...form, workWeek: e.target.value })}
                  placeholder="Example: Sun – Thu"
                  className="mt-1.5 block w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#057A55] focus:ring-3 focus:ring-[#057A55]/15 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-800">Full name</label>
              <input
                type="text"
                required
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                placeholder="Example: Sara Rahman"
                className="mt-1.5 block w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#057A55] focus:ring-3 focus:ring-[#057A55]/15 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-800">Work email</label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="Example: sara@acme.com"
                className="mt-1.5 block w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#057A55] focus:ring-3 focus:ring-[#057A55]/15 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-800">Password</label>
              <input
                type="password"
                required
                minLength={6}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                placeholder="Enter your password (min 6 chars)"
                className="mt-1.5 block w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#057A55] focus:ring-3 focus:ring-[#057A55]/15 focus:outline-none"
              />
            </div>

            <motion.button
              whileTap={{ scale: 0.985 }}
              type="submit"
              disabled={submitting}
              className="mt-2 w-full cursor-pointer rounded-xl bg-[#057A55] px-4 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#046C4E] disabled:opacity-60"
            >
              {submitting ? 'Creating workspace...' : 'Create workspace'}
            </motion.button>
          </form>

          <p className="mt-6 text-sm text-slate-500">
            Already have a workspace?{' '}
            <Link
              to="/login"
              className="font-semibold text-[#057A55] underline underline-offset-2 hover:text-[#046C4E]"
            >
              Sign in
            </Link>
          </p>
        </motion.div>
      </div>
    </div>
  );
}
