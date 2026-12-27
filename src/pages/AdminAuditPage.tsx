import { useEffect, useState } from 'react';
import { History, Mail, RefreshCw, Shield, Users } from 'lucide-react';
import { ROLE_LABELS } from '../shared/scoring';
import type { AuditEntry, EmailLogEntry, LoginLogEntry, SafeUser, UserRole } from '../shared/types';

interface AdminAuditPageProps {
  user: SafeUser | null;
  token: string | null;
  onOpenAuth: () => void;
}

export function AdminAuditPage({ user, token, onOpenAuth }: AdminAuditPageProps) {
  const [users, setUsers] = useState<SafeUser[]>([]);
  const [entries, setEntries] = useState<AuditEntry[]>([]);
  const [emailLogs, setEmailLogs] = useState<EmailLogEntry[]>([]);
  const [loginLogs, setLoginLogs] = useState<LoginLogEntry[]>([]);
  const [smtpInfo, setSmtpInfo] = useState<{ configured: boolean; provider?: string } | null>(null);
  const [error, setError] = useState('');

  const loadData = async () => {
    if (!token) return;
    setError('');
    try {
      const reqs: Promise<Response>[] = [
        fetch('/api/admin/users', { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' }),
        fetch('/api/audit', { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' }),
        fetch('/api/admin/email-logs', { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' }),
      ];
      if (user?.role === 'developer') {
        reqs.push(fetch('/api/admin/login-logs', { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' }));
      }
      const [uRes, aRes, eRes, lRes] = await Promise.all(reqs);
      if (uRes.ok) {
        const uData = await uRes.json();
        setUsers(uData.users || []);
      }
      if (aRes.ok) {
        const aData = await aRes.json();
        setEntries(aData.entries || []);
      }
      if (eRes.ok) {
        const eData = await eRes.json();
        setEmailLogs(eData.logs || []);
        setSmtpInfo(eData.smtp || null);
      }
      if (lRes && lRes.ok) {
        const lData = await lRes.json();
        setLoginLogs(lData.logs || []);
      }
      if (!uRes.ok && !aRes.ok) {
        setError('Sign in as City Commissioner or System Admin to inspect users and audit logs.');
      }
    } catch {
      setError('Failed to load admin records.');
    }
  };

  useEffect(() => {
    loadData();
  }, [token]);

  const updateRole = async (id: string, role: UserRole) => {
    if (!token) return;
    const res = await fetch(`/api/admin/users/${id}/role`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ role }),
    });
    if (res.ok) {
      await loadData();
    } else {
      const d = await res.json();
      setError(d.error || 'Could not update role.');
    }
  };

  if (!user || !token) {
    return (
      <div className="rounded-2xl border border-slate-800 bg-[#0b1220] p-10 text-center space-y-4">
        <h1 className="font-display text-2xl font-bold text-white">Restricted Governance View</h1>
        <p className="text-sm text-slate-400">Sign in with an Admin or Commissioner account to inspect users and audit logs.</p>
        <button
          type="button"
          onClick={onOpenAuth}
          className="px-5 py-2.5 rounded-xl bg-amber-500 text-slate-950 font-semibold text-sm"
        >
          Sign In
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-8 pb-16">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-cyan-400">Governance & RBAC</p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-white mt-1">
            Users, logins & audit log
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Signed in as {user.fullName} ({ROLE_LABELS[user.role]}).
          </p>
        </div>
        <button
          type="button"
          onClick={loadData}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-700 bg-slate-900 text-xs font-medium text-slate-200 hover:border-cyan-400"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Refresh Logs
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-700/70 bg-red-950/50 px-4 py-3 text-sm text-red-200">
          {error}
        </div>
      )}

      {users.length > 0 && (
        <section className="rounded-2xl border border-slate-800 bg-[#0b1220] overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-800 flex items-center gap-2 text-white font-display font-semibold">
            <Users className="w-4 h-4 text-sky-400" /> Registered Accounts ({users.length})
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-xs text-slate-400 bg-[#090f1d] border-b border-slate-800">
                <tr>
                  <th className="text-left font-medium px-5 py-3">Name</th>
                  <th className="text-left font-medium px-5 py-3">Gmail</th>
                  <th className="text-left font-medium px-5 py-3">Phone / Source</th>
                  <th className="text-left font-medium px-5 py-3">Department</th>
                  <th className="text-left font-medium px-5 py-3">Last Login</th>
                  <th className="text-left font-medium px-5 py-3">Role</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="px-5 py-3 text-slate-100 whitespace-nowrap">{u.fullName}</td>
                    <td className="px-5 py-3 text-xs font-mono text-slate-300">{u.email}</td>
                    <td className="px-5 py-3 text-xs text-slate-400 whitespace-nowrap">
                      {u.phone || '—'} · {u.authProvider === 'google' ? 'Google' : u.authProvider === 'gmail_otp' ? 'Gmail OTP' : 'Seeded'}
                    </td>
                    <td className="px-5 py-3 text-xs text-slate-400 whitespace-nowrap">{u.departmentId || 'All Access'}</td>
                    <td className="px-5 py-3 text-xs text-slate-400 whitespace-nowrap tabular-nums">
                      {u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' }) : '—'}
                    </td>
                    <td className="px-5 py-3">
                      {user.role === 'admin' || user.role === 'developer' ? (
                        <select
                          value={u.role}
                          onChange={(e) => updateRole(u.id, e.target.value as UserRole)}
                          className="bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1 text-xs text-white"
                        >
                          {(Object.keys(ROLE_LABELS) as UserRole[]).map((r) => (
                            <option key={r} value={r}>{ROLE_LABELS[r]}</option>
                          ))}
                        </select>
                      ) : (
                        <span className="text-xs text-slate-200 whitespace-nowrap">{ROLE_LABELS[u.role]}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {user.role === 'developer' && (
        <section className="rounded-2xl border border-cyan-900/60 bg-[#0b1220] overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-white font-display font-semibold">
              <History className="w-4 h-4 text-cyan-400" /> Past Login History ({loginLogs.length})
            </div>
            <span className="text-[11px] text-slate-400">Saved permanently in database (Developer only)</span>
          </div>
          <div className="overflow-x-auto max-h-[380px] overflow-y-auto">
            <table className="w-full text-xs">
              <thead className="text-slate-400 bg-[#090f1d] border-b border-slate-800 sticky top-0">
                <tr>
                  <th className="text-left font-medium px-5 py-2.5">Time</th>
                  <th className="text-left font-medium px-5 py-2.5">User</th>
                  <th className="text-left font-medium px-5 py-2.5">Gmail</th>
                  <th className="text-left font-medium px-5 py-2.5">Role</th>
                  <th className="text-left font-medium px-5 py-2.5">Method</th>
                  <th className="text-left font-medium px-5 py-2.5">Status</th>
                  <th className="text-left font-medium px-5 py-2.5">Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {loginLogs.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-5 py-6 text-center text-slate-500">
                      No login events recorded yet.
                    </td>
                  </tr>
                ) : (
                  loginLogs.map((l) => (
                    <tr key={l.id}>
                      <td className="px-5 py-2.5 text-slate-400 whitespace-nowrap tabular-nums">
                        {new Date(l.timestamp).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' })}
                      </td>
                      <td className="px-5 py-2.5 text-slate-100 whitespace-nowrap">{l.userName}</td>
                      <td className="px-5 py-2.5 font-mono text-slate-300 whitespace-nowrap">{l.email}</td>
                      <td className="px-5 py-2.5 text-slate-300 whitespace-nowrap">
                        {ROLE_LABELS[l.role as UserRole] || l.role}
                      </td>
                      <td className="px-5 py-2.5 text-slate-400 whitespace-nowrap">
                        {l.method === 'google'
                          ? 'Google'
                          : l.method === 'gmail_otp_signup'
                            ? 'Gmail OTP Signup'
                            : 'Password'}
                      </td>
                      <td className="px-5 py-2.5 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${
                            l.outcome === 'Success'
                              ? 'bg-emerald-950/70 text-emerald-300 border border-emerald-700/60'
                              : 'bg-red-950/70 text-red-300 border border-red-700/60'
                          }`}
                        >
                          {l.outcome}
                        </span>
                      </td>
                      <td className="px-5 py-2.5 text-slate-400">{l.note || '—'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="rounded-2xl border border-slate-800 bg-[#0b1220] overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-white font-display font-semibold">
            <Mail className="w-4 h-4 text-emerald-400" /> Gmail SMTP Delivery Logs ({emailLogs.length})
          </div>
          {smtpInfo && (
            <span className={`text-xs font-medium ${smtpInfo.configured ? 'text-emerald-400' : 'text-amber-400'}`}>
              {smtpInfo.configured ? 'Live Gmail SMTP Active' : 'Sandbox mode (add SMTP_USER & SMTP_PASS in .env)'}
            </span>
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="text-slate-400 bg-[#090f1d] border-b border-slate-800">
              <tr>
                <th className="text-left font-medium px-5 py-3">Recipient</th>
                <th className="text-left font-medium px-5 py-3">Type</th>
                <th className="text-left font-medium px-5 py-3">Status</th>
                <th className="text-left font-medium px-5 py-3">Detail</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {emailLogs.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-5 py-6 text-center text-slate-500">
                    No email events recorded yet. Signup OTPs and Forgot Password codes will appear here.
                  </td>
                </tr>
              ) : (
                emailLogs.slice(0, 20).map((log) => (
                  <tr key={log.id}>
                    <td className="px-5 py-2.5 font-mono text-slate-200 whitespace-nowrap">{log.to}</td>
                    <td className="px-5 py-2.5 text-slate-300 whitespace-nowrap">{log.purpose.replace('_', ' ')}</td>
                    <td className="px-5 py-2.5 whitespace-nowrap">
                      <span
                        className={
                          log.status === 'Sent'
                            ? 'text-emerald-400 font-medium'
                            : log.status === 'Failed'
                              ? 'text-red-400 font-medium'
                              : 'text-amber-400 font-medium'
                        }
                      >
                        {log.status}
                      </span>
                    </td>
                    <td className="px-5 py-2.5 text-slate-400">{log.detail}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-800 bg-[#0b1220] overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-800 flex items-center gap-2 text-white font-display font-semibold">
          <Shield className="w-4 h-4 text-amber-400" /> Orchestrator & Human Audit Trail
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="text-slate-400 bg-[#090f1d] border-b border-slate-800">
              <tr>
                <th className="text-left font-medium px-5 py-3">Actor</th>
                <th className="text-left font-medium px-5 py-3">Action</th>
                <th className="text-left font-medium px-5 py-3">Target</th>
                <th className="text-left font-medium px-5 py-3">Outcome</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {entries.map((entry) => (
                <tr key={entry.id}>
                  <td className="px-5 py-3 text-slate-200 whitespace-nowrap">{entry.actor}</td>
                  <td className="px-5 py-3 text-slate-300">{entry.action}</td>
                  <td className="px-5 py-3 font-mono text-amber-400 whitespace-nowrap">{entry.target}</td>
                  <td className="px-5 py-3 text-slate-300 whitespace-nowrap">{entry.outcome}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
