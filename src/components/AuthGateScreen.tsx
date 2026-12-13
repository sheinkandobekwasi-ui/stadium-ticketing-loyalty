import React, { useState } from 'react';
import {
  ArrowRight,
  Moon,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { USE_FIREBASE } from '../firebase/config';

export const AuthGateScreen: React.FC = () => {
  const {
    signInWithEmail,
    signInDemoAdmin,
    authError,
    authLoading,
    clearAuthError,
  } = useAuth();
  const { theme, toggleTheme } = useTheme();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearAuthError();

    if (!USE_FIREBASE) {
      if (email.trim()) {
        await signInWithEmail(email.trim(), password, 'Super Admin');
      } else {
        signInDemoAdmin('Super Admin');
      }
      return;
    }

    if (!email.trim() || !password) return;
    setSubmitting(true);
    try {
      await signInWithEmail(email, password, 'Super Admin');
    } catch {
      // Handled by AuthContext.authError when Firebase mode is enabled
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative min-h-screen overflow-hidden bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col items-center justify-center p-4 sm:p-8 transition-colors duration-200">
      {/* Ambient Backdrop */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-28 -left-24 h-80 w-80 rounded-full bg-emerald-400/20 dark:bg-emerald-500/15 blur-3xl" />
        <div className="absolute top-1/3 -right-24 h-96 w-96 rounded-full bg-amber-400/15 dark:bg-amber-500/10 blur-3xl" />
        <div className="absolute -bottom-24 left-1/3 h-80 w-80 rounded-full bg-indigo-400/15 dark:bg-indigo-500/10 blur-3xl" />
      </div>

      <div className="relative z-10 w-full max-w-md space-y-5">
        {/* Top Bar: Title + Light/Dark Mode Toggle */}
        <header className="rounded-3xl border border-white/75 dark:border-slate-800/80 bg-white/75 dark:bg-slate-900/75 backdrop-blur-xl px-5 py-4 shadow-bento dark:shadow-bento-dark flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-10 w-10 rounded-2xl bg-emerald-600/10 dark:bg-emerald-500/15 border border-emerald-200/80 dark:border-emerald-800/60 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            </div>
            <h1 className="text-sm sm:text-base font-bold leading-snug tracking-tight text-slate-900 dark:text-white">
              Stadium Ticketing &amp; Accountability System
            </h1>
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle Light or Dark mode"
            className="shrink-0 rounded-2xl border border-slate-200/90 dark:border-slate-700/80 bg-white/90 dark:bg-slate-800/90 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 hover:bg-slate-100 dark:hover:bg-slate-700/80 transition shadow-sm"
          >
            {theme === 'dark' ? (
              <>
                <Sun className="w-4 h-4 text-amber-400" />
                <span className="hidden sm:inline">Light</span>
              </>
            ) : (
              <>
                <Moon className="w-4 h-4 text-indigo-600" />
                <span className="hidden sm:inline">Dark</span>
              </>
            )}
          </button>
        </header>

        {/* Minimal Login Card */}
        <section className="rounded-3xl border border-white/75 dark:border-slate-800/90 bg-white/85 dark:bg-slate-900/80 backdrop-blur-xl p-6 sm:p-7 shadow-bento dark:shadow-bento-dark space-y-5">
          {USE_FIREBASE && authError && (
            <div
              role="alert"
              className="rounded-2xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/60 px-3.5 py-2.5 text-xs font-medium text-rose-800 dark:text-rose-200"
            >
              {authError}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="admin-email-input"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Email
              </label>
              <input
                id="admin-email-input"
                type="email"
                required={USE_FIREBASE}
                autoComplete="email"
                placeholder="admin@stadium.local"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (authError) clearAuthError();
                }}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/90 dark:bg-slate-800/90 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label
                htmlFor="admin-password-input"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Password
              </label>
              <input
                id="admin-password-input"
                type="password"
                required={USE_FIREBASE}
                autoComplete="current-password"
                placeholder="Enter password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (authError) clearAuthError();
                }}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/90 dark:bg-slate-800/90 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <button
              type="submit"
              disabled={submitting || authLoading}
              className="w-full rounded-2xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold py-3 px-4 text-sm inline-flex items-center justify-center gap-2 transition shadow-sm"
            >
              {submitting || authLoading ? (
                'Signing In...'
              ) : (
                <>
                  <span>Enter Dashboard</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>
        </section>
      </div>
    </div>
  );
};
