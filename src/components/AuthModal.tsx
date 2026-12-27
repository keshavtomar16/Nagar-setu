import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Eye, EyeOff, Mail, ShieldCheck, X } from 'lucide-react';
import { DEPARTMENTS } from '../shared/catalog';
import { ROLE_LABELS, isValidGmail } from '../shared/scoring';
import { signInWithGoogleFirebase } from '../lib/firebase';
import type { DepartmentId, SafeUser, UserRole } from '../shared/types';
import { RobotMascot } from './RobotMascot';

interface AuthViewProps {
  onSuccess: (token: string, user: SafeUser) => void;
  onClose?: () => void;
  standalone?: boolean;
}

const CORE_SAMPLE_ACCOUNTS: { label: string; email: string; role: UserRole }[] = [
  { label: 'Citizen', email: 'citizen.demo@gmail.com', role: 'citizen' },
  { label: 'Field Crew', email: 'crew.demo@gmail.com', role: 'field_crew' },
  { label: 'Commissioner', email: 'commissioner.demo@gmail.com', role: 'city_commissioner' },
];

const DEPT_SAMPLE_ACCOUNTS: { label: string; email: string; deptId: DepartmentId; accentHex: string }[] = [
  { label: 'Water', email: 'water.dept@gmail.com', deptId: 'water', accentHex: '#0EA5E9' },
  { label: 'Roads', email: 'roads.dept@gmail.com', deptId: 'roads', accentHex: '#F59E0B' },
  { label: 'Power', email: 'electricity.dept@gmail.com', deptId: 'electricity', accentHex: '#EAB308' },
  { label: 'Sanitation', email: 'sanitation.dept@gmail.com', deptId: 'sanitation', accentHex: '#10B981' },
  { label: 'Fire', email: 'fire.dept@gmail.com', deptId: 'fire', accentHex: '#EF4444' },
  { label: 'Health', email: 'health.dept@gmail.com', deptId: 'health', accentHex: '#14B8A6' },
  { label: 'Police', email: 'police.dept@gmail.com', deptId: 'police', accentHex: '#6366F1' },
  { label: 'Air & Eco', email: 'environment.dept@gmail.com', deptId: 'environment', accentHex: '#22C55E' },
  { label: 'Animals', email: 'animals.dept@gmail.com', deptId: 'animal_welfare', accentHex: '#F97316' },
];

export function AuthView({ onSuccess, onClose, standalone = false }: AuthViewProps) {
  const [tab, setTab] = useState<'login' | 'signup' | 'forgot'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<UserRole>('citizen');
  const [departmentId, setDepartmentId] = useState<DepartmentId>('water');
  const [otpCode, setOtpCode] = useState('');
  const [otpSentMsg, setOtpSentMsg] = useState('');
  const [otpIsSandbox, setOtpIsSandbox] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [smtpLive, setSmtpLive] = useState<boolean | null>(null);
  const [resetCodeSent, setResetCodeSent] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch('/api/auth/smtp-status')
      .then((r) => r.json())
      .then((d) => setSmtpLive(Boolean(d.configured)))
      .catch(() => setSmtpLive(false));
  }, []);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((c) => (c <= 1 ? 0 : c - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  const switchTab = (next: 'login' | 'signup' | 'forgot') => {
    setTab(next);
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setOtpCode('');
    setOtpSentMsg('');
    setOtpIsSandbox(false);
    setResetCodeSent(false);
    setError('');
    setInfo('');
  };

  const handleRequestOtp = async (purpose: 'signup' | 'reset') => {
    setError('');
    setInfo('');
    setOtpSentMsg('');
    if (!isValidGmail(email)) {
      setError('Please enter a valid @gmail.com address for verification.');
      return;
    }
    setBusy(true);
    try {
      const res = await fetch('/api/auth/request-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, purpose }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.retryAfterSeconds) setCooldown(Number(data.retryAfterSeconds));
        throw new Error(data.error || 'Could not send code.');
      }
      setSmtpLive(Boolean(data.smtpConfigured));
      setOtpIsSandbox(!data.smtpConfigured);
      setOtpSentMsg(data.message);
      setCooldown(Number(data.cooldownSeconds || 30));
      if (purpose === 'reset') {
        setResetCodeSent(true);
      }
      if (data.sandboxCode) {
        setOtpCode(data.sandboxCode);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to request code.');
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError('');
    setInfo('');
    setBusy(true);
    try {
      const { idToken } = await signInWithGoogleFirebase();
      const res = await fetch('/api/auth/google', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Google sign-in failed.');
      onSuccess(data.token, data.user);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google sign-in failed.';
      if (!msg.includes('popup-closed-by-user')) {
        setError(msg);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Login failed.');
      onSuccess(data.token, data.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const res = await fetch('/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fullName, email, phone, password, otpCode, role, departmentId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Signup failed.');
      onSuccess(data.token, data.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Signup failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    if (!resetCodeSent) {
      await handleRequestOtp('reset');
      return;
    }
    if (password.length < 8) {
      setError('New password must be at least 8 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setError('New password and confirm password do not match.');
      return;
    }
    setBusy(true);
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, otpCode, newPassword: password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Password reset failed.');
      setInfo(data.message);
      setTab('login');
      setPassword('');
      setConfirmPassword('');
      setShowPassword(false);
      setOtpCode('');
      setOtpSentMsg('');
      setResetCodeSent(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Password reset failed.');
    } finally {
      setBusy(false);
    }
  };

  const content = (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="relative w-full max-w-4xl max-h-[92dvh] overflow-y-auto grid md:grid-cols-5 rounded-3xl border border-cyan-500/25 bg-[#070d1d]/90 backdrop-blur-xl shadow-[0_0_60px_-15px_rgba(34,211,238,0.28)]"
    >
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label="Close sign in"
          className="absolute top-4 right-4 z-10 p-1.5 rounded-lg border border-slate-700 bg-slate-900 text-slate-300 hover:text-white"
        >
          <X className="w-4 h-4" />
        </button>
      )}

      {/* Left futuristic Command Center brand column */}
      <div className="md:col-span-2 bg-gradient-to-b from-[#0b1530]/95 via-[#091224]/95 to-[#0b1024]/95 border-b md:border-b-0 md:border-r border-cyan-500/20 p-4 sm:p-7 flex flex-col justify-between gap-5">
        <div>
          <div className="flex items-center gap-3 mb-5">
            <img
              src="/nagarsetu-logo.jpg"
              alt="NagarSetu logo"
              className="w-12 h-12 rounded-2xl border border-cyan-400/50 shadow-[0_0_20px_rgba(34,211,238,0.32)] object-cover shrink-0"
            />
            <div>
              <h2 className="font-display text-xl font-bold text-white tracking-tight">NagarSetu AI Access</h2>
              <p className="text-xs text-cyan-300/90">Unified Command Portal</p>
            </div>
          </div>
          <p className="text-sm text-slate-300 leading-relaxed">
            Secured by Firebase Google Auth and strict department isolation. Every login opens only the complaints and controls its role is allowed to access.
          </p>
          <div className="mt-4 flex flex-wrap gap-2 text-[10px] font-mono text-slate-300">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-cyan-500/30 bg-cyan-950/30">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" /> Firestore Live
            </span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-amber-500/30 bg-amber-950/30">
              <span className={`w-1.5 h-1.5 rounded-full ${smtpLive ? 'bg-emerald-400' : 'bg-amber-400'}`} />
              {smtpLive ? 'Gmail SMTP Live' : 'SMTP Sandbox'}
            </span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-purple-500/30 bg-purple-950/30">
              <span className="w-1.5 h-1.5 rounded-full bg-cyan-400" /> RAG + Granite
            </span>
          </div>
        </div>

        <div className="space-y-3">
          <div className="text-[11px] font-medium text-slate-400 flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-slate-400" />
            Quick-fill sample logins (password: Nagar@2026)
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {CORE_SAMPLE_ACCOUNTS.map((acc) => {
              const isSelected = email === acc.email;
              return (
                <button
                  key={acc.email}
                  type="button"
                  onClick={() => {
                    setTab('login');
                    setEmail(acc.email);
                    setPassword('Nagar@2026');
                    setError('');
                  }}
                  className={`text-left px-2.5 py-2 rounded-lg border transition-colors ${
                    isSelected
                      ? 'border-amber-400 bg-slate-800 text-white'
                      : 'border-slate-800 bg-slate-900/80 hover:border-amber-500/60 hover:bg-slate-800/80'
                  }`}
                >
                  <div className="text-xs font-medium truncate text-white">
                    {acc.label}
                  </div>
                  <div className="text-[10px] text-slate-400 truncate">{ROLE_LABELS[acc.role]}</div>
                </button>
              );
            })}
          </div>

          <div className="pt-1 space-y-1.5">
            <div className="text-[10px] font-medium text-slate-400 uppercase tracking-wide">
              All 9 Department Logins
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {DEPT_SAMPLE_ACCOUNTS.map((dept) => {
                const active = email === dept.email;
                return (
                  <button
                    key={dept.email}
                    type="button"
                    onClick={() => {
                      setTab('login');
                      setEmail(dept.email);
                      setPassword('Nagar@2026');
                      setError('');
                    }}
                    className={`px-2 py-1.5 rounded-lg border text-left transition-colors ${
                      active
                        ? 'border-amber-400 bg-slate-800 text-white'
                        : 'border-slate-800 bg-slate-900/75 text-slate-200 hover:border-slate-600 hover:bg-slate-800/80'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: dept.accentHex }}
                      />
                      <span className="text-[11px] font-medium truncate">{dept.label}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <p className="text-[10px] text-slate-500">
            Developer login unlocks the entire city overview, all 9 departments, users, audit log & Guardian shield.
          </p>
        </div>
      </div>

      {/* Right form column */}
      <div className="md:col-span-3 p-4 sm:p-7 flex flex-col justify-center">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-900 border border-slate-800 rounded-lg mb-5 w-fit max-w-full">
          {([
            ['login', 'Sign In'],
            ['signup', 'Sign Up (Gmail)'],
            ['forgot', 'Forgot Password'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => switchTab(key)}
              className={`px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap transition-colors ${
                tab === key ? 'bg-amber-500 text-slate-950 font-semibold' : 'text-slate-400 hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {error && (
          <div className="mb-4 rounded-lg border border-red-700/70 bg-red-950/60 px-3.5 py-2.5 text-xs text-red-200">
            {error}
          </div>
        )}
        {info && (
          <div className="mb-4 rounded-lg border border-emerald-700/70 bg-emerald-950/60 px-3.5 py-2.5 text-xs text-emerald-200">
            {info}
          </div>
        )}
        {otpSentMsg && (
          <div
            className={`mb-4 rounded-lg border px-3.5 py-2.5 text-xs ${
              otpIsSandbox
                ? 'border-amber-700/70 bg-amber-950/60 text-amber-200'
                : 'border-sky-700/70 bg-sky-950/60 text-sky-200'
            }`}
          >
            {otpSentMsg}
          </div>
        )}

        {tab === 'login' && (
          <div className="space-y-4">
            <button
              type="button"
              disabled={busy}
              onClick={handleGoogleSignIn}
              className="w-full flex items-center justify-center gap-2.5 py-2.5 px-4 rounded-xl border border-cyan-500/40 bg-white hover:bg-slate-100 text-slate-900 font-semibold text-sm transition-colors shadow-lg disabled:opacity-50"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" />
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                <path fill="#FBBC05" d="M5.84 14.09a6.97 6.97 0 0 1 0-4.18V7.07H2.18A11 11 0 0 0 1 12c0 1.78.43 3.45 1.18 4.93l3.66-2.84z" />
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
              </svg>
              Continue with Google
            </button>

            <div className="flex items-center gap-3 text-[11px] text-slate-500">
              <span className="h-px flex-1 bg-slate-800" />
              OR SIGN IN WITH GMAIL &amp; PASSWORD
              <span className="h-px flex-1 bg-slate-800" />
            </div>

            <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Gmail Address</label>
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@gmail.com"
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3.5 py-2.5 text-base sm:text-sm text-white focus:outline-none focus:border-amber-500"
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-medium text-slate-300">Password</label>
                <button
                  type="button"
                  onClick={() => switchTab('forgot')}
                  className="text-[11px] font-medium text-amber-400 hover:text-amber-300"
                >
                  Forgot password?
                </button>
              </div>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg pl-3.5 pr-10 py-2.5 text-base sm:text-sm text-white focus:outline-none focus:border-amber-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute inset-y-0 right-0 px-3 flex items-center text-slate-400 hover:text-white"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-400 hover:from-amber-400 hover:to-yellow-300 text-slate-950 font-semibold text-sm transition-colors disabled:opacity-50"
            >
              {busy ? 'Signing in...' : 'Sign In to NagarSetu'}
            </button>
          </form>
          </div>
        )}

        {tab === 'signup' && (
          <form onSubmit={handleSignup} className="space-y-3">
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Your full name"
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-base sm:text-sm text-white focus:outline-none focus:border-amber-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Phone (optional)</label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98XXXXXXXX"
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-base sm:text-sm text-white focus:outline-none focus:border-amber-500"
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Role</label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as UserRole)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-base sm:text-sm text-white focus:outline-none focus:border-amber-500"
                >
                  <option value="citizen">Citizen</option>
                  <option value="field_crew">Field Crew</option>
                  <option value="department_head">Department</option>
                </select>
              </div>
              {role !== 'citizen' && (
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Department</label>
                  <select
                    value={departmentId}
                    onChange={(e) => setDepartmentId(e.target.value as DepartmentId)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-base sm:text-sm text-white focus:outline-none focus:border-amber-500"
                  >
                    {DEPARTMENTS.map((d) => (
                      <option key={d.id} value={d.id}>{d.name}</option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Real Gmail Address (@gmail.com required)</label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="yourname@gmail.com"
                  className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-base sm:text-sm text-white focus:outline-none focus:border-amber-500"
                />
                <button
                  type="button"
                  disabled={busy || cooldown > 0}
                  onClick={() => handleRequestOtp('signup')}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-600 bg-slate-800 text-xs font-medium text-white hover:bg-slate-700 whitespace-nowrap disabled:opacity-50"
                >
                  <Mail className="w-3.5 h-3.5" />
                  {cooldown > 0 ? `Resend (${cooldown}s)` : 'Send OTP'}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">6-Digit Verification Code (sent to your Gmail)</label>
              <input
                type="text"
                required
                inputMode="numeric"
                maxLength={6}
                autoComplete="one-time-code"
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                placeholder="Enter 6-digit code"
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-base sm:text-sm font-mono tabular-nums tracking-widest text-white"
              />
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Password (8+ chars)</label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Min 8 characters"
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg pl-3 pr-10 py-2 text-base sm:text-sm text-white"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute inset-y-0 right-0 px-2.5 flex items-center text-slate-400 hover:text-white"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Confirm Password</label>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-base sm:text-sm text-white"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm transition-colors disabled:opacity-50"
            >
              {busy ? 'Creating Account...' : 'Verify Gmail & Save Account'}
            </button>
          </form>
        )}

        {tab === 'forgot' && (
          <form onSubmit={handleReset} className="space-y-4">
            <p className="text-xs text-slate-400">
              Step {resetCodeSent ? '2 of 2' : '1 of 2'}: Enter your registered{' '}
              <strong className="text-slate-200">@gmail.com</strong> address. Unregistered emails are rejected immediately.
            </p>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Registered Gmail</label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (resetCodeSent) setResetCodeSent(false);
                  }}
                  placeholder="yourname@gmail.com"
                  className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-base sm:text-sm text-white"
                />
                <button
                  type="button"
                  disabled={busy || cooldown > 0}
                  onClick={() => handleRequestOtp('reset')}
                  className="px-3 py-2 rounded-lg border border-slate-600 bg-slate-800 text-xs font-medium text-white hover:bg-slate-700 whitespace-nowrap disabled:opacity-50"
                >
                  {cooldown > 0 ? `Resend (${cooldown}s)` : resetCodeSent ? 'Resend Code' : 'Send Reset Code'}
                </button>
              </div>
            </div>

            {resetCodeSent && (
              <>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">6-Digit Reset Code</label>
                  <input
                    type="text"
                    required
                    inputMode="numeric"
                    maxLength={6}
                    autoComplete="one-time-code"
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                    placeholder="Enter 6-digit code"
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-base sm:text-sm font-mono tabular-nums tracking-widest text-white"
                  />
                </div>
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">New Password</label>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={8}
                        autoComplete="new-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Min 8 characters"
                        className="w-full bg-slate-900 border border-slate-700 rounded-lg pl-3 pr-10 py-2 text-base sm:text-sm text-white"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute inset-y-0 right-0 px-2.5 flex items-center text-slate-400 hover:text-white"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">Confirm New Password</label>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter new password"
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-base sm:text-sm text-white"
                    />
                  </div>
                </div>
              </>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm transition-colors disabled:opacity-50"
            >
              {busy
                ? resetCodeSent
                  ? 'Updating Password...'
                  : 'Checking Email & Sending...'
                : resetCodeSent
                  ? 'Update Password'
                  : 'Check Gmail & Send Reset Code'}
            </button>
          </form>
        )}
      </div>
    </motion.div>
  );

  if (standalone) {
    return <div className="max-w-4xl mx-auto py-8 px-4">{content}</div>;
  }

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/75 p-4 overflow-y-auto">
      {content}
    </div>
  );
}
