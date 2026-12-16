import React, { useState } from 'react';
import { Lock, User as UserIcon, Eye, EyeOff, ArrowRight, X, CheckCircle2 } from 'lucide-react';
import { apiFetch, setToken, User } from '../api';

interface LoginPageProps {
  onLogin: (user: User) => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({ onLogin }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const [forgotOpen, setForgotOpen] = useState(false);
  const [resetUsername, setResetUsername] = useState('');
  const [resetMessage, setResetMessage] = useState('');
  const [resetError, setResetError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await apiFetch<{ token: string; user: User }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      });
      setToken(data.token);
      onLogin(data.user);
    } catch (err: any) {
      setError(err.message || 'Invalid credentials');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetError('');
    setResetMessage('');
    try {
      const res = await apiFetch<{ message: string }>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ username: resetUsername }),
      });
      setResetMessage(res.message);
    } catch (err: any) {
      setResetError(err.message || 'Unable to process request');
    }
  };

  return (
    <div
      className="relative min-h-screen w-full overflow-hidden bg-cover bg-center bg-no-repeat flex items-center justify-end px-6 sm:px-12 lg:px-20"
      style={{ backgroundImage: "url('/images/login-bg.jpg')" }}
    >
      {/* Subtle right-side atmospheric readability gradient */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-l from-slate-950/30 via-transparent to-transparent" />

      {/* Right-side Glassmorphism Login Tile matching WhatsApp Image 2026-12-16 at 6.46.28 PM.jpeg */}
      <div className="relative z-10 w-full max-w-[400px] tga-glass-card rounded-[26px] p-8 sm:p-9 text-slate-900">
        <div className="mb-7">
          <div className="inline-flex items-center gap-2 rounded-full bg-white/25 border border-white/40 px-3 py-1 text-[11px] font-semibold tracking-wider uppercase text-slate-900 mb-3">
            TGA • Dubai HQ
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-950">
            The Global Axis CRM
          </h1>
          <p className="text-xs text-slate-800/80 mt-1 font-medium">
            247 Immigration Services Portal
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div>
            <label htmlFor="tga-username" className="block text-xs font-semibold text-slate-900 mb-1.5">
              Username
            </label>
            <div className="relative">
              <UserIcon className="w-4 h-4 text-slate-700 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="tga-username"
                name="username"
                type="text"
                autoComplete="username"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="e.g. sales.exec1"
                className="tga-glass-input w-full rounded-xl pl-10 pr-4 py-2.5 text-sm font-medium transition"
              />
            </div>
          </div>

          <div>
            <label htmlFor="tga-password" className="block text-xs font-semibold text-slate-900 mb-1.5">
              Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-700 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="tga-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="tga-glass-input w-full rounded-xl pl-10 pr-10 py-2.5 text-sm font-medium transition"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-700 hover:text-slate-950"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {error && (
            <div role="alert" className="rounded-xl bg-red-500/20 border border-red-400/50 px-3 py-2 text-xs font-semibold text-red-950">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end">
            <button
              type="button"
              onClick={() => {
                setResetUsername(username);
                setResetMessage('');
                setResetError('');
                setForgotOpen(true);
              }}
              className="text-xs font-semibold text-slate-900 hover:text-slate-950 underline underline-offset-2"
            >
              Forgot Password?
            </button>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#0f2247] hover:bg-[#163063] text-white font-semibold py-2.5 px-4 text-sm shadow-lg shadow-slate-950/25 transition disabled:opacity-60 cursor-pointer"
          >
            <span>{loading ? 'Signing in...' : 'Login'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>
      </div>

      {/* Forgot Password Modal */}
      {forgotOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="forgot-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-sm p-4"
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between mb-4">
              <h2 id="forgot-title" className="text-lg font-bold text-slate-900">
                Forgot Password
              </h2>
              <button
                type="button"
                onClick={() => setForgotOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-slate-600 mb-4">
              Enter your role username to log a password reset request with the System Administrator.
            </p>
            <form onSubmit={handleForgotSubmit} className="space-y-3">
              <input
                type="text"
                required
                value={resetUsername}
                onChange={(e) => setResetUsername(e.target.value)}
                placeholder="Role username (e.g. sales.exec1)"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              {resetError && <p className="text-xs text-red-600 font-medium">{resetError}</p>}
              {resetMessage && (
                <div className="flex items-start gap-2 rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-800">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{resetMessage}</span>
                </div>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setForgotOpen(false)}
                  className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                >
                  Close
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-[#0f2247] px-4 py-2 text-xs font-semibold text-white hover:bg-[#163063]"
                >
                  Request Reset
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
