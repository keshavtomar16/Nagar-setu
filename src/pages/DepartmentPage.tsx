import { useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, ArrowLeft, ArrowUpDown, ClipboardList, PhoneCall, Radar, RefreshCw, Search, ShieldCheck, TrendingUp } from 'lucide-react';
import { DEPARTMENTS } from '../shared/catalog';
import type { DepartmentId, Incident, UserRole } from '../shared/types';
import { RobotMascot } from '../components/RobotMascot';
import { AgentChatPanel } from '../components/AgentChatPanel';
import { Resource3DScene } from '../components/Resource3DScene';
import { CityMap } from '../components/CityMap';

interface WatchlistRecord {
  id: string;
  caseCode: string;
  aliasName: string;
  offenseCategory: string;
  riskLevel: 'High' | 'Medium' | 'Low';
  status: 'Wanted' | 'Under Watch' | 'Detained';
  lastSeenZone: string;
  lastSeenDate: string;
  assignedUnit: string;
  linkedTicket?: string;
  notes: string;
}

interface DepartmentPageProps {
  departmentId: DepartmentId;
  incidents: Incident[];
  userRole?: UserRole;
  userName?: string;
  token?: string;
  onBack: () => void;
  onRefresh?: () => Promise<void>;
  onNavigateDept: (deptId: DepartmentId) => void;
  onNavigateReport?: (deptId: DepartmentId) => void;
  onNavigateSuggestion: (agentName: string) => void;
}

type SortOrder = 'newest' | 'oldest' | 'desc' | 'asc';

export function DepartmentPage({
  departmentId,
  incidents,
  userRole,
  userName,
  token,
  onBack,
  onRefresh,
  onNavigateDept,
  onNavigateReport,
  onNavigateSuggestion,
}: DepartmentPageProps) {
  const [priorityFilter, setPriorityFilter] = useState<'all' | 'urgent' | 'standard'>('all');
  const [sortOrder, setSortOrder] = useState<SortOrder>('newest');
  const [refreshing, setRefreshing] = useState(false);
  const [watchlist, setWatchlist] = useState<WatchlistRecord[]>([]);
  const [watchlistNotice, setWatchlistNotice] = useState('');
  const [watchlistError, setWatchlistError] = useState('');
  const [watchlistSearch, setWatchlistSearch] = useState('');
  const [watchlistStatus, setWatchlistStatus] = useState<'All' | 'Wanted' | 'Under Watch' | 'Detained'>('All');
  const isDeptStaff =
    userRole === 'department_officer' || userRole === 'department_head' || userRole === 'field_crew';

  useEffect(() => {
    if (departmentId !== 'police' || !token) {
      setWatchlist([]);
      setWatchlistError('');
      setWatchlistNotice('');
      return;
    }
    let cancelled = false;
    fetch('/api/police/records', {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Restricted record access.');
        return data;
      })
      .then((data) => {
        if (!cancelled) {
          setWatchlist(Array.isArray(data.records) ? data.records : []);
          setWatchlistNotice(data.demoNotice || '');
          setWatchlistError('');
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setWatchlist([]);
          setWatchlistError(err instanceof Error ? err.message : 'Unable to load watchlist.');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [departmentId, token]);

  const filteredWatchlist = useMemo(() => {
    const q = watchlistSearch.trim().toLowerCase();
    return watchlist.filter((r) => {
      if (watchlistStatus !== 'All' && r.status !== watchlistStatus) return false;
      if (!q) return true;
      return (
        r.aliasName.toLowerCase().includes(q) ||
        r.caseCode.toLowerCase().includes(q) ||
        r.lastSeenZone.toLowerCase().includes(q) ||
        r.offenseCategory.toLowerCase().includes(q) ||
        (r.linkedTicket || '').toLowerCase().includes(q)
      );
    });
  }, [watchlist, watchlistSearch, watchlistStatus]);

  const dept = DEPARTMENTS.find((d) => d.id === departmentId) || DEPARTMENTS[0];
  const deptIncidents = useMemo(
    () =>
      incidents.filter(
        (i) =>
          i.departmentId === dept.id ||
          (Array.isArray(i.secondaryDepartments) && i.secondaryDepartments.includes(dept.id)),
      ),
    [incidents, dept.id],
  );

  const urgentCount = deptIncidents.filter((i) => i.lifeThreatening || i.priorityScore >= 50).length;
  const standardCount = deptIncidents.length - urgentCount;
  const freshCount = deptIncidents.filter(
    (i) => Date.now() - new Date(i.createdAt).getTime() < 24 * 60 * 60 * 1000,
  ).length;

  const filteredIssues = useMemo(() => {
    let list = deptIncidents;
    if (priorityFilter === 'urgent') {
      list = list.filter((i) => i.lifeThreatening || i.priorityScore >= 50);
    } else if (priorityFilter === 'standard') {
      list = list.filter((i) => !i.lifeThreatening && i.priorityScore < 50);
    }
    return [...list].sort((a, b) => {
      if (sortOrder === 'newest') {
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }
      if (sortOrder === 'oldest') {
        return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      }
      if (sortOrder === 'asc') {
        return a.priorityScore - b.priorityScore;
      }
      // 'desc': highest priority first
      if (a.lifeThreatening !== b.lifeThreatening) return a.lifeThreatening ? -1 : 1;
      return b.priorityScore - a.priorityScore;
    });
  }, [deptIncidents, priorityFilter, sortOrder]);

  const handleManualRefresh = async () => {
    if (!onRefresh || refreshing) return;
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  };

  const crewShort = Math.max(0, dept.fleet.crewRequired - dept.fleet.crewAvailable);
  const vehShort = Math.max(0, dept.fleet.vehiclesRequired - dept.fleet.vehiclesAvailable);

  const scrollToIssues = () => {
    document.getElementById('dept-issues-queue')?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="space-y-10 pb-16">
      {/* Top Department Navigation Strip (only shown for Developer/Master/Citizen, hidden for single-dept staff) */}
      {!isDeptStaff && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-sm text-slate-400 hover:text-white transition-colors"
          >
            <ArrowLeft className="w-4 h-4" /> Back
          </button>

          <div className="flex items-center gap-1 overflow-x-auto max-w-full pb-1">
            {DEPARTMENTS.map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => onNavigateDept(d.id)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap transition-colors ${
                  d.id === dept.id
                    ? 'text-slate-950 font-semibold'
                    : 'text-slate-400 hover:text-white bg-slate-900/70'
                }`}
                style={d.id === dept.id ? { backgroundColor: d.accentHex } : undefined}
              >
                {d.shortName}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Department Hero with Cute Robot Mascot */}
      <section className="rounded-3xl border border-slate-800 bg-[#0b1220] p-7 md:p-10 grid lg:grid-cols-12 gap-8 items-center">
        <div className="lg:col-span-8 space-y-4">
          <div className="text-xs font-medium flex flex-wrap items-center gap-3" style={{ color: dept.accentHex }}>
            <span>{dept.robotName} · {dept.robotTitle}</span>
            <span className="text-slate-600">|</span>
            <span className="inline-flex items-center gap-1 text-slate-300 tabular-nums">
              <PhoneCall className="w-3.5 h-3.5" /> Helpline {dept.emergencyPhone}
            </span>
          </div>
          <h1 className="font-display text-3xl sm:text-5xl font-bold text-white tracking-tight">
            {dept.name}
          </h1>
          <p className="text-base text-slate-300 max-w-2xl leading-relaxed">
            {dept.tagline}
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            {/* Department staff see View Issues (NEVER Report Issue) */}
            <button
              type="button"
              onClick={scrollToIssues}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-slate-950 font-semibold text-sm transition-colors"
              style={{ backgroundColor: dept.accentHex }}
            >
              <ClipboardList className="w-4 h-4" />
              View Issues ({deptIncidents.length})
              {freshCount > 0 && (
                <span className="ml-1 px-1.5 py-0.5 rounded bg-slate-950/25 text-[10px] font-bold">
                  +{freshCount} new
                </span>
              )}
            </button>
            {!isDeptStaff && onNavigateReport && (
              <button
                type="button"
                onClick={() => onNavigateReport(dept.id)}
                className="px-4 py-2.5 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 text-xs font-medium text-white transition-colors"
              >
                Report {dept.shortName} Issue
              </button>
            )}
            <span className="px-4 py-2.5 rounded-xl border border-slate-800 bg-slate-900/80 text-xs text-slate-300 tabular-nums">
              Priority: <strong className="text-amber-400">{urgentCount}</strong> · Non-Priority:{' '}
              <strong className="text-slate-200">{standardCount}</strong> · Crew short:{' '}
              <strong className="text-red-400">{crewShort}</strong>
            </span>
          </div>
        </div>

        <div className="lg:col-span-4 flex justify-center">
          <div className="rounded-2xl border border-slate-800 bg-[#0e1628] px-8 py-6 flex flex-col items-center text-center">
            <RobotMascot
              variant={dept.id}
              accentHex={dept.accentHex}
              secondaryHex={dept.secondaryHex}
              size={132}
              mode="wave"
            />
            <p className="font-display text-lg font-semibold text-white mt-2">{dept.robotName}</p>
            <p className="text-xs text-slate-400 mt-0.5 max-w-[210px]">{dept.robotSpecialty}</p>
          </div>
        </div>
      </section>

      {/* Citizen Reported Issues & Priority/Sort Filter + Cute Robot AI Chat — right below Hero for instant visibility */}
      <section id="dept-issues-queue" className="grid lg:grid-cols-12 gap-6 items-start scroll-mt-24">
        <div className="lg:col-span-6 rounded-2xl border border-slate-800 bg-[#0b1220] overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-800 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-semibold text-white">
                  Citizen Reported Issues
                </h2>
                <p className="text-xs text-slate-400 tabular-nums">
                  {urgentCount} high/critical priority · {standardCount} medium/low non-priority
                </p>
              </div>
              <span className="text-xs font-mono text-slate-400 tabular-nums">
                {filteredIssues.length} shown
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-900 border border-slate-800 w-fit">
                {([
                  ['all', `All (${deptIncidents.length})`],
                  ['urgent', `Priority (${urgentCount})`],
                  ['standard', `Non-Priority (${standardCount})`],
                ] as const).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setPriorityFilter(key)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap transition-colors ${
                      priorityFilter === key
                        ? key === 'urgent'
                          ? 'bg-red-600 text-white'
                          : 'bg-slate-700 text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <label className="inline-flex items-center gap-1.5 text-xs text-slate-400">
                  <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
                  <select
                    aria-label="Sort department reports"
                    value={sortOrder}
                    onChange={(e) => setSortOrder(e.target.value as SortOrder)}
                    className="bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-amber-500"
                  >
                    <option value="newest">Newest to Oldest</option>
                    <option value="oldest">Oldest to Newest</option>
                    <option value="desc">Descending (Priority High → Low)</option>
                    <option value="asc">Ascending (Priority Low → High)</option>
                  </select>
                </label>
                {onRefresh && (
                  <button
                    type="button"
                    onClick={handleManualRefresh}
                    disabled={refreshing}
                    title="Refresh reports"
                    aria-label="Refresh reports"
                    className="p-1.5 rounded-lg border border-slate-700 bg-slate-900 text-slate-300 hover:text-white hover:border-slate-500 disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="divide-y divide-slate-800/80 max-h-[460px] overflow-y-auto">
            {filteredIssues.length > 0 ? (
              filteredIssues.map((inc) => {
                const isPriority = inc.lifeThreatening || inc.priorityScore >= 50;
                const isFresh = Date.now() - new Date(inc.createdAt).getTime() < 24 * 60 * 60 * 1000;
                const isCoAssigned = inc.departmentId !== dept.id;
                return (
                  <div
                    key={inc.id}
                    className={`px-5 py-4 hover:bg-slate-900/60 transition-colors space-y-2 ${
                      isFresh ? 'bg-emerald-950/15' : ''
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
                      <span className="text-slate-400 inline-flex items-center gap-1.5 flex-wrap">
                        <span>{inc.ticketCode} · By {inc.reporterName}</span>
                        {isFresh && (
                          <span className="text-[10px] font-sans font-bold text-emerald-400">NEW</span>
                        )}
                        {isCoAssigned && (
                          <span className="text-[10px] font-sans font-semibold text-sky-400">
                            CO-ASSIGNED
                          </span>
                        )}
                      </span>
                      <span className={isPriority ? (inc.lifeThreatening ? 'text-red-400 font-semibold' : 'text-amber-400 font-semibold') : 'text-slate-400'}>
                        {inc.lifeThreatening
                          ? 'EMERGENCY BYPASS'
                          : isPriority
                            ? `PRIORITY (${inc.priorityLevel})`
                            : `NON-PRIORITY (${inc.priorityLevel})`}
                      </span>
                    </div>
                    <div className="flex items-start gap-3">
                      {inc.photoUrl && (
                        <img
                          src={inc.photoUrl}
                          alt={inc.title}
                          referrerPolicy="no-referrer"
                          className="w-16 h-14 object-cover rounded-lg border border-slate-800 shrink-0"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-white leading-snug">{inc.title}</p>
                        <p className="text-xs text-slate-400 mt-1 line-clamp-2">
                          {inc.translatedSummary || inc.description}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-slate-400 pt-1">
                      <span>
                        Priority <strong className={isPriority ? 'text-amber-400' : 'text-slate-200'}>{inc.priorityScore.toFixed(1)}</strong> · Effort <strong className="text-sky-400">{inc.effortScore.toFixed(1)}</strong>
                      </span>
                      <span className="text-slate-400">
                        {new Date(inc.createdAt).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' })} ·{' '}
                        <span className="text-slate-200">{inc.status.replace('_', ' ')}</span>
                      </span>
                    </div>
                  </div>
                );
              })
            ) : (
              <p className="px-5 py-10 text-sm text-slate-500 text-center">
                No issues in this priority category for {dept.name}.
              </p>
            )}
          </div>
        </div>

        <div className="lg:col-span-6">
          <AgentChatPanel
            agentId={dept.id}
            agentName={dept.robotName}
            roleTitle={dept.robotTitle}
            accentHex={dept.accentHex}
            secondaryHex={dept.secondaryHex}
            variant={dept.id}
            scopeNote={dept.scopeTopics.join(', ')}
            predefinedQuestions={dept.predefinedQuestions}
            userName={userName}
            token={token}
            onNavigateSuggestion={onNavigateSuggestion}
          />
        </div>
      </section>

      {/* Special Live GPS Location Map for Fire Department */}
      {dept.id === 'fire' && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-red-400">Live emergency response</p>
              <h2 className="font-display text-2xl font-bold text-white mt-0.5">
                Your location, nearest fire station & hydrant pressure map
              </h2>
            </div>
            {!isDeptStaff && onNavigateReport && (
              <button
                type="button"
                onClick={() => onNavigateReport('fire')}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-semibold transition-colors"
              >
                Trigger Life-Threatening Fire Alert
              </button>
            )}
          </div>
          <CityMap incidents={deptIncidents} fireMode heightClass="h-[460px]" />
        </section>
      )}

      {/* Restricted Police Watchlist (Fictional Sample Data) */}
      {dept.id === 'police' && (
        <section className="rounded-2xl border border-indigo-500/35 bg-[#0b1220] overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-800 bg-[#0e1628] flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-300">
                <ShieldCheck className="w-4 h-4" />
                Authorized Police & Command View
              </div>
              <h2 className="font-display text-xl font-bold text-white">
                Sample Watchlist & Suspect Records (Demo Data)
              </h2>
              <p className="text-xs text-slate-400">
                {watchlistNotice || 'Fictional records strictly for Police & Public Safety dashboard demonstration.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
              <span className="px-2.5 py-1 rounded-lg bg-red-950/60 border border-red-700/60 text-red-200">
                Wanted: <strong>{watchlist.filter((r) => r.status === 'Wanted').length}</strong>
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-amber-950/60 border border-amber-700/60 text-amber-200">
                Under Watch: <strong>{watchlist.filter((r) => r.status === 'Under Watch').length}</strong>
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-emerald-950/60 border border-emerald-700/60 text-emerald-200">
                Detained: <strong>{watchlist.filter((r) => r.status === 'Detained').length}</strong>
              </span>
            </div>
          </div>

          {watchlistError ? (
            <div className="px-5 py-8 text-sm text-amber-200/90 text-center">
              {watchlistError}
            </div>
          ) : (
            <>
              <div className="px-5 py-3 border-b border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="relative flex-1 max-w-sm">
                  <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={watchlistSearch}
                    onChange={(e) => setWatchlistSearch(e.target.value)}
                    placeholder="Search case ID, name, zone, or ticket..."
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg pl-9 pr-3 py-2 text-base sm:text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-400"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-900 border border-slate-800 w-fit">
                  {(['All', 'Wanted', 'Under Watch', 'Detained'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setWatchlistStatus(st)}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap transition-colors ${
                        watchlistStatus === st
                          ? 'bg-indigo-500 text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[780px] text-left text-xs">
                  <thead className="bg-slate-900/70 text-slate-400 border-b border-slate-800">
                    <tr>
                      <th className="px-4 py-3 font-medium">Case ID</th>
                      <th className="px-4 py-3 font-medium">Subject (Fictional)</th>
                      <th className="px-4 py-3 font-medium">Offense Category</th>
                      <th className="px-4 py-3 font-medium">Last Seen Zone</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                      <th className="px-4 py-3 font-medium">Risk</th>
                      <th className="px-4 py-3 font-medium">Linked Ticket</th>
                      <th className="px-4 py-3 font-medium">Assigned Unit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70 text-slate-200">
                    {filteredWatchlist.map((rec) => (
                      <tr key={rec.id} className="hover:bg-slate-900/50 transition-colors">
                        <td className="px-4 py-3 font-mono text-indigo-300 whitespace-nowrap">{rec.caseCode}</td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-white">{rec.aliasName}</div>
                          <div className="text-[11px] text-slate-400">Last seen: {rec.lastSeenDate}</div>
                        </td>
                        <td className="px-4 py-3 max-w-[210px]">
                          <div className="font-medium text-slate-100">{rec.offenseCategory}</div>
                          <div className="text-[11px] text-slate-400 line-clamp-2 mt-0.5">{rec.notes}</div>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-slate-300">{rec.lastSeenZone}</td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span
                            className={
                              rec.status === 'Wanted'
                                ? 'text-red-400 font-semibold'
                                : rec.status === 'Under Watch'
                                  ? 'text-amber-400 font-semibold'
                                  : 'text-emerald-400 font-semibold'
                            }
                          >
                            {rec.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span
                            className={
                              rec.riskLevel === 'High'
                                ? 'text-red-300 font-medium'
                                : rec.riskLevel === 'Medium'
                                  ? 'text-amber-300 font-medium'
                                  : 'text-slate-300'
                            }
                          >
                            {rec.riskLevel}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-mono text-sky-300 whitespace-nowrap">{rec.linkedTicket || '—'}</td>
                        <td className="px-4 py-3 whitespace-nowrap text-slate-300">{rec.assignedUnit}</td>
                      </tr>
                    ))}
                    {filteredWatchlist.length === 0 && (
                      <tr>
                        <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                          No demo watchlist records match your search.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      )}

      {/* Analytics + 7-Day Predictions Grid */}
      <section className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-2xl border border-slate-800 bg-[#0b1220] p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-1.5 text-xs text-slate-400">
                <TrendingUp className="w-3.5 h-3.5" style={{ color: dept.accentHex }} />
                7-day predictive demand vs baseline
              </div>
              <h2 className="font-display text-xl font-semibold text-white mt-1">
                Citywide forecast for {dept.shortName}
              </h2>
            </div>
            <div className="text-right text-xs tabular-nums">
              <div className="text-slate-400">SLA Compliance</div>
              <div className="font-mono text-xl font-bold text-white">{dept.analytics.slaCompliancePct}%</div>
            </div>
          </div>

          <div className="h-[250px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={dept.analytics.series}>
                <defs>
                  <linearGradient id={`grad-${dept.id}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={dept.accentHex} stopOpacity={0.45} />
                    <stop offset="95%" stopColor={dept.accentHex} stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.1)" />
                <XAxis dataKey="day" stroke="#94a3b8" fontSize={12} />
                <YAxis stroke="#94a3b8" fontSize={12} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0b1220',
                    border: '1px solid #334155',
                    borderRadius: '10px',
                    fontSize: '12px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="predicted"
                  name="Predicted Cases"
                  stroke={dept.accentHex}
                  fill={`url(#grad-${dept.id})`}
                  strokeWidth={2.5}
                />
                <Area
                  type="monotone"
                  dataKey="baseline"
                  name="Normal Baseline"
                  stroke="#64748b"
                  fill="transparent"
                  strokeDasharray="4 4"
                  strokeWidth={1.8}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <p className="text-xs text-slate-400">{dept.analytics.forecastSummary}</p>
        </div>

        <div className="lg:col-span-5 rounded-2xl border border-slate-800 bg-[#0b1220] p-6 space-y-5">
          <div>
            <h2 className="font-display text-lg font-semibold text-white">Issue Mix</h2>
            <p className="text-xs text-slate-400">Avg resolution {dept.analytics.avgResolutionHours}h · Reopened {dept.analytics.reopenedRatePct}%</p>
          </div>
          <div className="h-[190px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dept.analytics.categoryBreakdown}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.08)" />
                <XAxis dataKey="name" stroke="#94a3b8" fontSize={11} />
                <YAxis stroke="#94a3b8" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0b1220',
                    border: '1px solid #334155',
                    borderRadius: '10px',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="count" fill={dept.accentHex} radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="space-y-2.5 pt-2 border-t border-slate-800/80 text-xs">
            <div className="flex items-start gap-2 text-amber-200/90">
              <Radar className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <span><strong>Silent-area alert:</strong> {dept.analytics.silentAreaAlert}</span>
            </div>
            <div className="flex items-start gap-2 text-slate-300">
              <AlertTriangle className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
              <span><strong>Recurring hotspot:</strong> {dept.analytics.recurringHotspot}</span>
            </div>
          </div>
        </div>
      </section>

      {/* 3D Fleet & Crew Shortage Depot for this Department */}
      <section className="space-y-4">
        <div>
          <p className="text-xs font-medium text-sky-400">Interactive 3D resource visualization</p>
          <h2 className="font-display text-2xl font-bold text-white mt-0.5">
            {dept.fleet.vehicleLabel} & Crew Shortage View
          </h2>
          <p className="text-sm text-slate-400 mt-1">
            Solid models represent active inventory. Translucent red wireframe slots show exact shortages ({crewShort} crews and {vehShort} vehicles needed).
          </p>
        </div>
        <Resource3DScene
          departments={DEPARTMENTS}
          initialDepartmentId={dept.id}
          heightClass="h-[480px]"
          compact
        />
      </section>
    </div>
  );
}
