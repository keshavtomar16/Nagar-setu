import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  Camera,
  CheckCircle2,
  GitMerge,
  Lock,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import { DEPARTMENTS } from '../shared/catalog';
import { ROLE_LABELS, ROLE_PERMISSIONS_SUMMARY } from '../shared/scoring';
import type { Incident, SafeUser } from '../shared/types';
import { CityMap } from '../components/CityMap';

interface CommandDashboardProps {
  incidents: Incident[];
  user: SafeUser | null;
  token: string | null;
  onRefresh: () => Promise<void>;
  onOpenAuth: () => void;
}

export function CommandDashboard({
  incidents,
  user,
  token,
  onRefresh,
  onOpenAuth,
}: CommandDashboardProps) {
  const [scope, setScope] = useState<'all' | 'role'>('all');
  const [deptFilter, setDeptFilter] = useState<string>('all');
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc' | 'newest' | 'oldest'>('desc');
  const [selectedId, setSelectedId] = useState<string>(incidents[0]?.id || '');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const visibleIncidents = useMemo(() => {
    let list = [...incidents];
    if (deptFilter !== 'all') {
      list = list.filter(
        (i) =>
          i.departmentId === deptFilter ||
          (Array.isArray(i.secondaryDepartments) &&
            i.secondaryDepartments.includes(deptFilter as Incident['departmentId'])),
      );
    }
    if (scope === 'role' && user) {
      if (user.role === 'citizen') list = list.filter((i) => i.reporterId === user.id);
      else if (user.role === 'field_crew') list = list.filter((i) => i.departmentId === user.departmentId || i.assignedCrewId === user.id);
      else if (user.role === 'department_officer' || user.role === 'department_head') {
        list = list.filter((i) => i.departmentId === user.departmentId || (Array.isArray(i.secondaryDepartments) && i.secondaryDepartments.includes(user.departmentId!)));
      }
    }
    return list.sort((a, b) => {
      if (sortOrder === 'newest') {
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }
      if (sortOrder === 'oldest') {
        return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      }
      if (sortOrder === 'asc') {
        return a.priorityScore - b.priorityScore;
      }
      if (a.lifeThreatening !== b.lifeThreatening) return a.lifeThreatening ? -1 : 1;
      if (a.status === 'closed' && b.status !== 'closed') return 1;
      if (b.status === 'closed' && a.status !== 'closed') return -1;
      return b.priorityScore - a.priorityScore;
    });
  }, [incidents, deptFilter, scope, user, sortOrder]);

  const topTen = visibleIncidents.slice(0, 10);
  const selected = visibleIncidents.find((i) => i.id === selectedId) || topTen[0] || null;

  const duplicateCandidate = useMemo(() => {
    if (!selected) return null;
    return incidents.find(
      (other) =>
        other.id !== selected.id &&
        other.status !== 'closed' &&
        (other.rootCauseCluster && other.rootCauseCluster === selected.rootCauseCluster),
    ) || null;
  }, [incidents, selected]);

  // Strict UI permission gates matching backend RBAC (Citizens NEVER see Approve Dispatch / Override)
  const isMaster = Boolean(
    user && (user.role === 'developer' || user.role === 'admin' || user.role === 'city_commissioner'),
  );
  const isSameDept = Boolean(
    user && selected && user.departmentId && selected.departmentId === user.departmentId,
  );
  const isOwnTicket = Boolean(user && selected && selected.reporterId === user.id);

  const canApproveDispatch = Boolean(
    user && (isMaster || (user.role === 'department_head' && isSameDept)),
  );
  const canMerge = Boolean(
    user && (isMaster || ((user.role === 'department_officer' || user.role === 'department_head') && isSameDept)),
  );
  const canUploadProof = Boolean(
    user &&
      (isMaster ||
        ((user.role === 'field_crew' ||
          user.role === 'department_officer' ||
          user.role === 'department_head') &&
          isSameDept)),
  );
  const canSensorConfirm = canUploadProof;
  const canCloseTicket = canMerge;
  const canCitizenConfirm = Boolean(user && (isMaster || (user.role === 'citizen' && isOwnTicket)));
  const canReopen = Boolean(user && (isMaster || isSameDept || (user.role === 'citizen' && isOwnTicket)));

  const runAction = async (url: string, body?: object, successMsg?: string) => {
    if (!token) {
      onOpenAuth();
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: body ? JSON.stringify(body) : undefined,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Action failed.');
      await onRefresh();
      setFeedback({ type: 'ok', text: successMsg || 'Updated successfully.' });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Action denied.' });
    } finally {
      setBusy(false);
    }
  };

  const handleProofUpload = (file: File) => {
    if (!selected) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        runAction(
          `/api/incidents/${selected.id}/proof`,
          { proofPhotoUrl: reader.result },
          'Proof photo uploaded — ticket moved to awaiting verification.',
        );
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="space-y-8 pb-16">
      {/* Header & Role Filter */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-amber-400">City Command Center</p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-white mt-1">
            Live map & Top 10 urgent problems
          </h1>
          <p className="text-sm text-slate-400 mt-1 max-w-2xl">
            {user
              ? `${ROLE_LABELS[user.role]} view — ${ROLE_PERMISSIONS_SUMMARY[user.role]}`
              : 'Previewing citywide queue. Sign in to perform role-protected approvals, merges, proof uploads, or closures.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-900 border border-slate-800">
            <button
              type="button"
              onClick={() => setScope('all')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                scope === 'all' ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              Citywide
            </button>
            <button
              type="button"
              onClick={() => {
                if (!user) return onOpenAuth();
                setScope('role');
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                scope === 'role' ? 'bg-amber-500 text-slate-950 font-semibold' : 'text-slate-400 hover:text-white'
              }`}
            >
              My Role Queue
            </button>
          </div>

          <select
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            className="bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-amber-500"
          >
            <option value="all">All Departments</option>
            {DEPARTMENTS.map((d) => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Main Split: Interactive Map + Selected Ticket Inspector */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7">
          <CityMap
            incidents={visibleIncidents}
            selectedIncidentId={selected?.id}
            onSelectIncident={(inc) => setSelectedId(inc.id)}
            heightClass="h-[460px]"
          />
        </div>

        {/* Selected Incident Inspector & Proof-Based Closure Controls */}
        <div className="lg:col-span-5 rounded-2xl border border-slate-800 bg-[#0b1220] p-6 space-y-5">
          {feedback && (
            <div
              className={`rounded-lg px-3 py-2 text-xs border ${
                feedback.type === 'ok'
                  ? 'border-emerald-700/70 bg-emerald-950/60 text-emerald-200'
                  : 'border-red-700/70 bg-red-950/60 text-red-200'
              }`}
            >
              {feedback.text}
            </div>
          )}

          {selected ? (
            <>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs font-mono text-slate-400">
                  <span>{selected.ticketCode} · {selected.departmentId}</span>
                  <span className={selected.lifeThreatening ? 'text-red-400 font-semibold' : 'text-amber-400'}>
                    {selected.lifeThreatening ? 'LIFE-THREAT BYPASS' : selected.priorityLevel}
                  </span>
                </div>
                <h2 className="font-display text-xl font-semibold text-white leading-snug">
                  {selected.title}
                </h2>
                <p className="text-sm text-slate-400 leading-relaxed">
                  {selected.translatedSummary || selected.description}
                </p>
                {selected.originalLanguage !== 'English' && (
                  <p className="text-[11px] text-sky-400">
                    Translated from {selected.originalLanguage} by IntakeBot NLP
                  </p>
                )}
              </div>

              {selected.photoUrl && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <div className="text-[11px] text-slate-400 mb-1">Reported photo</div>
                    <img
                      src={selected.photoUrl}
                      alt={selected.title}
                      referrerPolicy="no-referrer"
                      className="h-28 w-full object-cover rounded-lg border border-slate-800"
                    />
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-400 mb-1">Completion proof</div>
                    {selected.proofPhotoUrl ? (
                      <img
                        src={selected.proofPhotoUrl}
                        alt="Proof of repair"
                        referrerPolicy="no-referrer"
                        className="h-28 w-full object-cover rounded-lg border border-emerald-700/60"
                      />
                    ) : (
                      <div className="h-28 w-full rounded-lg border border-dashed border-slate-700 flex flex-col items-center justify-center text-xs text-slate-500">
                        <Camera className="w-4 h-4 mb-1" />
                        No proof yet
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Priority & Effort Scores side by side */}
              <div className="grid grid-cols-2 gap-3 py-3 border-y border-slate-800/80 tabular-nums">
                <div>
                  <div className="text-[11px] text-slate-400">Priority (Urgency)</div>
                  <div className="font-mono text-2xl font-bold text-amber-400">{selected.priorityScore}</div>
                  <div className="text-[11px] text-slate-500">{selected.slaTargetLabel}</div>
                </div>
                <div className="border-l border-slate-800 pl-3">
                  <div className="text-[11px] text-slate-400">Effort (Difficulty)</div>
                  <div className="font-mono text-2xl font-bold text-sky-400">{selected.effortScore}</div>
                  <div className="text-[11px] text-slate-500">Does not lower priority</div>
                </div>
              </div>

              {/* Human Approval Gate — Approve Dispatch / Override button strictly hidden from Citizens */}
              {selected.requiresHumanApproval && !selected.humanApprovedBy && (
                <div className="rounded-xl border border-red-800/70 bg-red-950/35 p-3.5 space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-red-300">
                    <AlertTriangle className="w-4 h-4" />
                    {canApproveDispatch ? 'Human Approval Required' : 'Awaiting Department Sign-Off'}
                  </div>
                  <p className="text-xs text-red-100/90">
                    {canApproveDispatch
                      ? selected.humanApprovalAction || 'High-impact municipal action requires human sign-off.'
                      : 'This high-priority issue is waiting for an authorized Department Head or Command Officer to approve dispatch.'}
                  </p>
                  {canApproveDispatch && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        runAction(`/api/incidents/${selected.id}/approve`, {}, 'High-impact action approved & dispatched.')
                      }
                      className="px-3 py-1.5 rounded-lg bg-red-500 hover:bg-red-400 text-white text-xs font-semibold transition-colors"
                    >
                      Approve Dispatch / Override
                    </button>
                  )}
                </div>
              )}

              {/* Duplicate merge suggestion — staff & admins only */}
              {canMerge && duplicateCandidate && (
                <div className="rounded-xl border border-indigo-800/60 bg-indigo-950/30 p-3 flex items-center justify-between gap-2">
                  <div className="text-xs text-indigo-200 min-w-0">
                    <div className="font-semibold flex items-center gap-1.5">
                      <GitMerge className="w-3.5 h-3.5 text-indigo-400" /> Duplicate Match Found
                    </div>
                    <p className="text-indigo-300/80 truncate mt-0.5">
                      {duplicateCandidate.ticketCode}: {duplicateCandidate.title}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      runAction(
                        `/api/incidents/${selected.id}/merge`,
                        { duplicateId: duplicateCandidate.id },
                        `Merged ${duplicateCandidate.ticketCode} into ${selected.ticketCode}.`,
                      )
                    }
                    className="px-3 py-1.5 rounded-lg bg-indigo-500 hover:bg-indigo-400 text-white text-xs font-semibold whitespace-nowrap"
                  >
                    Merge
                  </button>
                </div>
              )}

              {/* Verification Checklist for Closure Lock */}
              <div className="space-y-2">
                <div className="text-xs font-medium text-slate-300 flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-slate-400" /> Proof-Based Closure Gates
                </div>
                <div className="grid grid-cols-3 gap-2 text-[11px]">
                  <div className={`rounded-lg border px-2.5 py-2 ${selected.proofPhotoUrl ? 'border-emerald-700/70 bg-emerald-950/40 text-emerald-300' : 'border-slate-800 bg-slate-900/70 text-slate-400'}`}>
                    Photo Proof: {selected.proofPhotoUrl ? 'Ready' : 'Missing'}
                  </div>
                  <div className={`rounded-lg border px-2.5 py-2 ${selected.citizenConfirmed ? 'border-emerald-700/70 bg-emerald-950/40 text-emerald-300' : 'border-slate-800 bg-slate-900/70 text-slate-400'}`}>
                    Citizen: {selected.citizenConfirmed ? 'Confirmed' : 'Pending'}
                  </div>
                  <div className={`rounded-lg border px-2.5 py-2 ${selected.sensorConfirmed ? 'border-emerald-700/70 bg-emerald-950/40 text-emerald-300' : 'border-slate-800 bg-slate-900/70 text-slate-400'}`}>
                    Sensor: {selected.sensorConfirmed ? 'Verified' : 'Pending'}
                  </div>
                </div>

                {/* Role-gated action buttons */}
                {(canUploadProof || canCitizenConfirm || canSensorConfirm || canCloseTicket || canReopen) ? (
                  <div className="flex flex-wrap gap-2 pt-2">
                    {canUploadProof && (
                      <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-900 text-xs text-slate-200 hover:bg-slate-800">
                        <Camera className="w-3.5 h-3.5" /> Upload Proof
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) handleProofUpload(f);
                          }}
                        />
                      </label>
                    )}
                    {canCitizenConfirm && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => runAction(`/api/incidents/${selected.id}/confirm`, { mode: 'citizen' }, 'Citizen confirmation saved.')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-900 text-xs text-slate-200 hover:bg-slate-800"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> Citizen Confirm
                      </button>
                    )}
                    {canSensorConfirm && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => runAction(`/api/incidents/${selected.id}/confirm`, { mode: 'sensor' }, 'Sensor verification saved.')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-900 text-xs text-slate-200 hover:bg-slate-800"
                      >
                        <ShieldCheck className="w-3.5 h-3.5 text-sky-400" /> Sensor Confirm
                      </button>
                    )}
                    {canCloseTicket && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => runAction(`/api/incidents/${selected.id}/close`, {}, 'Ticket closed after verification passed.')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
                      >
                        Close Ticket
                      </button>
                    )}
                    {canReopen && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => runAction(`/api/incidents/${selected.id}/reopen`, {}, 'Ticket reopened for inspection.')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-700 text-xs text-slate-300 hover:text-white"
                      >
                        <RotateCcw className="w-3.5 h-3.5" /> Reopen
                      </button>
                    )}
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-500 pt-1">
                    {user?.role === 'citizen'
                      ? 'Read-only view for other citizens’ complaints. Select one of your own reported tickets to confirm or reopen.'
                      : 'Sign in with your account to track and confirm your own complaints.'}
                  </p>
                )}
              </div>
            </>
          ) : (
            <div className="text-sm text-slate-400 py-12 text-center">
              No incidents match this filter right now.
            </div>
          )}
        </div>
      </div>

      {/* Top 10 Urgent Problems Table */}
      <section className="rounded-2xl border border-slate-800 bg-[#0b1220] overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-lg font-semibold text-white">Top 10 Urgent Problems</h2>
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-400">
              <ArrowUpDown className="w-3.5 h-3.5" />
              <select
                aria-label="Sort reports"
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value as 'desc' | 'asc' | 'newest' | 'oldest')}
                className="bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-amber-500"
              >
                <option value="desc">Descending (Priority High → Low)</option>
                <option value="asc">Ascending (Priority Low → High)</option>
                <option value="newest">Newest to Oldest</option>
                <option value="oldest">Oldest to Newest</option>
              </select>
            </label>
            <span className="text-xs text-slate-400 tabular-nums">Showing {topTen.length} incidents</span>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-xs text-slate-400 bg-[#090f1d] border-b border-slate-800">
              <tr>
                <th className="text-left font-medium px-5 py-3">Ticket</th>
                <th className="text-left font-medium px-5 py-3">Problem</th>
                <th className="text-left font-medium px-5 py-3">Department</th>
                <th className="text-right font-medium px-5 py-3">Priority</th>
                <th className="text-right font-medium px-5 py-3">Effort</th>
                <th className="text-left font-medium px-5 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {topTen.map((inc) => (
                <tr
                  key={inc.id}
                  onClick={() => setSelectedId(inc.id)}
                  className={`cursor-pointer transition-colors ${
                    selected?.id === inc.id ? 'bg-slate-800/60' : 'hover:bg-slate-900/70'
                  }`}
                >
                  <td className="px-5 py-3 font-mono text-xs text-slate-300 whitespace-nowrap tabular-nums">
                    {inc.ticketCode}
                    {inc.mergedFromCodes.length > 0 && (
                      <span className="text-indigo-400 ml-1.5">+{inc.mergedFromCodes.length} merged</span>
                    )}
                  </td>
                  <td className="px-5 py-3 text-slate-100 max-w-[300px] truncate">{inc.title}</td>
                  <td className="px-5 py-3 text-xs text-slate-400 whitespace-nowrap">
                    {inc.departmentId}
                  </td>
                  <td className="px-5 py-3 text-right font-mono font-semibold tabular-nums whitespace-nowrap text-amber-400">
                    {inc.priorityScore.toFixed(1)}
                  </td>
                  <td className="px-5 py-3 text-right font-mono text-sky-400 tabular-nums whitespace-nowrap">
                    {inc.effortScore.toFixed(1)}
                  </td>
                  <td className="px-5 py-3 text-xs text-slate-300 whitespace-nowrap">
                    {inc.lifeThreatening && inc.status !== 'closed'
                      ? 'Emergency Bypass'
                      : inc.status.replace('_', ' ')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
