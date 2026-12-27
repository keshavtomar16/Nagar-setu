import { useCallback, useEffect, useMemo, useState } from 'react';
import { Bot, MessageSquare, RefreshCw, Search, User } from 'lucide-react';
import { CORE_AGENTS, DEPARTMENTS } from '../shared/catalog';
import { ROLE_LABELS } from '../shared/scoring';
import type { AgentChatLogEntry, AgentProfile, UserRole } from '../shared/types';
import { RobotMascot } from './RobotMascot';

interface DeveloperChatLogsPanelProps {
  token: string;
}

interface ChatThread {
  threadKey: string;
  userId: string;
  userName: string;
  userEmail: string;
  userRole: string;
  agentId: string;
  agentName: string;
  messages: AgentChatLogEntry[];
  lastTimestamp: string;
  lastMessagePreview: string;
}

function getAgentVisual(agentId: string): {
  accentHex: string;
  secondaryHex: string;
  variant: AgentProfile['robotVariant'];
} {
  const dept = DEPARTMENTS.find((d) => d.id === agentId);
  if (dept) {
    return {
      accentHex: dept.accentHex,
      secondaryHex: dept.secondaryHex,
      variant: dept.id,
    };
  }
  const core = CORE_AGENTS.find((a) => a.id === agentId);
  if (core) {
    return {
      accentHex: core.accentHex,
      secondaryHex: core.secondaryHex,
      variant: core.robotVariant,
    };
  }
  return {
    accentHex: '#38bdf8',
    secondaryHex: '#bae6fd',
    variant: 'guide',
  };
}

function formatRole(role: string): string {
  if (role === 'guest') return 'Guest';
  return ROLE_LABELS[role as UserRole] || role;
}

function formatTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function DeveloperChatLogsPanel({ token }: DeveloperChatLogsPanelProps) {
  const [logs, setLogs] = useState<AgentChatLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const [userFilter, setUserFilter] = useState('all');
  const [botFilter, setBotFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [selectedKey, setSelectedKey] = useState<string>('');

  const loadLogs = useCallback(
    async (isManual = false) => {
      if (isManual) setRefreshing(true);
      else setLoading(true);
      setError('');
      try {
        const res = await fetch('/api/admin/chat-logs', {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        });
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || 'Could not load chatbot logs.');
          return;
        }
        setLogs(Array.isArray(data.logs) ? data.logs : []);
      } catch {
        setError('Network error while loading chatbot transcripts.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [token],
  );

  useEffect(() => {
    loadLogs(false);
  }, [loadLogs]);

  // Unique users & bots for filter dropdowns
  const uniqueUsers = useMemo(() => {
    const map = new Map<string, { key: string; label: string }>();
    for (const l of logs) {
      const key = `${l.userId}::${l.userEmail}`;
      if (!map.has(key)) {
        map.set(key, {
          key,
          label:
            l.userId === 'guest'
              ? `${l.userName} (Guest)`
              : `${l.userName} (${l.userEmail})`,
        });
      }
    }
    return Array.from(map.values());
  }, [logs]);

  const uniqueBots = useMemo(() => {
    const map = new Map<string, { id: string; name: string }>();
    for (const l of logs) {
      if (!map.has(l.agentId)) {
        map.set(l.agentId, { id: l.agentId, name: l.agentName });
      }
    }
    return Array.from(map.values());
  }, [logs]);

  // Filtered & grouped conversation threads: one thread per (User × Chatbot)
  const threads = useMemo<ChatThread[]>(() => {
    const q = search.trim().toLowerCase();
    const filtered = logs.filter((l) => {
      const uKey = `${l.userId}::${l.userEmail}`;
      if (userFilter !== 'all' && uKey !== userFilter) return false;
      if (botFilter !== 'all' && l.agentId !== botFilter) return false;
      if (q) {
        const hay = `${l.userName} ${l.userEmail} ${l.agentName} ${l.userMessage} ${l.agentReply}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const grouped = new Map<string, ChatThread>();
    for (const entry of filtered) {
      const key = `${entry.userId}::${entry.userEmail}::${entry.agentId}`;
      let t = grouped.get(key);
      if (!t) {
        t = {
          threadKey: key,
          userId: entry.userId,
          userName: entry.userName,
          userEmail: entry.userEmail,
          userRole: entry.userRole,
          agentId: entry.agentId,
          agentName: entry.agentName,
          messages: [],
          lastTimestamp: entry.timestamp,
          lastMessagePreview: entry.userMessage,
        };
        grouped.set(key, t);
      }
      t.messages.push(entry);
      if (new Date(entry.timestamp).getTime() > new Date(t.lastTimestamp).getTime()) {
        t.lastTimestamp = entry.timestamp;
        t.lastMessagePreview = entry.userMessage;
      }
    }

    const list = Array.from(grouped.values());
    for (const t of list) {
      // Chronological inside each conversation transcript
      t.messages.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
    }
    list.sort((a, b) => new Date(b.lastTimestamp).getTime() - new Date(a.lastTimestamp).getTime());
    return list;
  }, [logs, userFilter, botFilter, search]);

  const activeThread = useMemo(
    () => threads.find((t) => t.threadKey === selectedKey) || threads[0] || null,
    [threads, selectedKey],
  );

  return (
    <div className="space-y-5">
      {/* Summary Header & Metrics */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-cyan-400">Developer-Only Visibility</p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-white mt-0.5">
            All User ↔ Chatbot Conversations
          </h2>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">
            Inspect separately who chatted with which AI robot and read the complete back-and-forth transcript.
          </p>
        </div>
        <button
          type="button"
          onClick={() => loadLogs(true)}
          disabled={refreshing}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-700 bg-slate-900 text-xs font-medium text-slate-200 hover:border-cyan-400 disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          Refresh Chats
        </button>
      </div>

      {/* Quick Counters */}
      <div className="grid grid-cols-3 gap-3 tabular-nums">
        <div className="rounded-xl border border-slate-800 bg-[#0b1220] px-4 py-3">
          <div className="text-[11px] text-slate-400">Total Exchanges</div>
          <div className="font-mono text-xl font-bold text-white mt-0.5">{logs.length}</div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#0b1220] px-4 py-3">
          <div className="text-[11px] text-slate-400">Unique People</div>
          <div className="font-mono text-xl font-bold text-sky-400 mt-0.5">{uniqueUsers.length}</div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#0b1220] px-4 py-3">
          <div className="text-[11px] text-slate-400">Separate Threads</div>
          <div className="font-mono text-xl font-bold text-amber-400 mt-0.5">{threads.length}</div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="grid sm:grid-cols-3 gap-3 rounded-2xl border border-slate-800 bg-[#0b1220] p-4">
        <label className="relative flex items-center">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search user, bot, or message..."
            className="w-full rounded-xl border border-slate-700 bg-[#070b14] pl-9 pr-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
          />
        </label>

        <select
          value={userFilter}
          onChange={(e) => setUserFilter(e.target.value)}
          aria-label="Filter by user"
          className="rounded-xl border border-slate-700 bg-[#070b14] px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500"
        >
          <option value="all">All People ({uniqueUsers.length})</option>
          {uniqueUsers.map((u) => (
            <option key={u.key} value={u.key}>
              {u.label}
            </option>
          ))}
        </select>

        <select
          value={botFilter}
          onChange={(e) => setBotFilter(e.target.value)}
          aria-label="Filter by chatbot"
          className="rounded-xl border border-slate-700 bg-[#070b14] px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500"
        >
          <option value="all">All Chatbots ({uniqueBots.length})</option>
          {uniqueBots.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
      </div>

      {error && (
        <div className="rounded-xl border border-red-700/70 bg-red-950/50 px-4 py-3 text-xs text-red-200">
          {error}
        </div>
      )}

      {/* Split 2-Pane Conversations Viewer */}
      {loading ? (
        <div className="rounded-2xl border border-slate-800 bg-[#0b1220] p-10 text-center text-sm text-slate-400">
          Loading chatbot conversations...
        </div>
      ) : threads.length === 0 ? (
        <div className="rounded-2xl border border-slate-800 bg-[#0b1220] p-10 text-center space-y-2">
          <MessageSquare className="w-8 h-8 text-slate-600 mx-auto" />
          <p className="text-sm font-medium text-slate-300">No chatbot conversations recorded yet.</p>
          <p className="text-xs text-slate-500">
            As soon as any user chats with SetuGuide, IntakeBot, or any department robot, the full thread appears here automatically.
          </p>
        </div>
      ) : (
        <div className="grid lg:grid-cols-12 gap-4 items-start">
          {/* Left: Thread List */}
          <div className="lg:col-span-5 rounded-2xl border border-slate-800 bg-[#0b1220] overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-800 text-xs font-semibold text-slate-300 flex items-center justify-between">
              <span>Conversations ({threads.length})</span>
              <span className="text-[11px] font-normal text-slate-500">Grouped by Person × Bot</span>
            </div>
            <div className="divide-y divide-slate-800/70 max-h-[540px] overflow-y-auto">
              {threads.map((t) => {
                const isSelected = activeThread?.threadKey === t.threadKey;
                const vis = getAgentVisual(t.agentId);
                return (
                  <button
                    key={t.threadKey}
                    type="button"
                    onClick={() => setSelectedKey(t.threadKey)}
                    className={`w-full text-left px-4 py-3.5 flex items-start gap-3 transition-colors ${
                      isSelected
                        ? 'bg-slate-800/80 border-l-2 border-cyan-400'
                        : 'hover:bg-slate-900/70 border-l-2 border-transparent'
                    }`}
                  >
                    <div className="shrink-0 mt-0.5">
                      <RobotMascot
                        variant={vis.variant}
                        accentHex={vis.accentHex}
                        secondaryHex={vis.secondaryHex}
                        size={40}
                        mode="idle"
                      />
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-white truncate">
                          {t.userName}
                        </span>
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-300 shrink-0 tabular-nums">
                          {t.messages.length} msg
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span className="text-slate-400 truncate max-w-[160px]">{t.userEmail}</span>
                        <span className="text-slate-600">↔</span>
                        <span className="font-medium" style={{ color: vis.accentHex }}>
                          {t.agentName}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 truncate">{t.lastMessagePreview}</p>
                      <div className="text-[10px] text-slate-500 tabular-nums">{formatTime(t.lastTimestamp)}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Full Transcript */}
          <div className="lg:col-span-7 rounded-2xl border border-slate-800 bg-[#0b1220] overflow-hidden">
            {activeThread && (() => {
              const vis = getAgentVisual(activeThread.agentId);
              return (
                <>
                  <div className="px-5 py-4 border-b border-slate-800 bg-[#0e1628] flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <RobotMascot
                        variant={vis.variant}
                        accentHex={vis.accentHex}
                        secondaryHex={vis.secondaryHex}
                        size={46}
                        mode="wave"
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 text-sm font-bold text-white">
                          <span className="truncate">{activeThread.userName}</span>
                          <span className="text-slate-500 font-normal">↔</span>
                          <span style={{ color: vis.accentHex }}>{activeThread.agentName}</span>
                        </div>
                        <div className="text-xs text-slate-400 truncate">
                          {activeThread.userEmail} · {formatRole(activeThread.userRole)}
                        </div>
                      </div>
                    </div>
                    <span className="text-xs font-mono text-slate-300 px-2.5 py-1 rounded-lg border border-slate-700 bg-slate-900 tabular-nums">
                      {activeThread.messages.length} exchanges
                    </span>
                  </div>

                  <div className="p-5 space-y-4 max-h-[500px] overflow-y-auto bg-[#070b14]">
                    {activeThread.messages.map((m) => (
                      <div key={m.id} className="space-y-2.5">
                        {/* User message */}
                        <div className="flex flex-col items-end">
                          <div className="inline-flex items-center gap-1 text-[10px] text-slate-400 mb-1 px-1">
                            <User className="w-3 h-3" />
                            <span>{m.userName}</span>
                            <span className="text-slate-600">·</span>
                            <span className="tabular-nums">{formatTime(m.timestamp)}</span>
                          </div>
                          <div className="max-w-[85%] rounded-2xl rounded-tr-sm border border-slate-700 bg-slate-800/90 px-4 py-2.5 text-xs sm:text-sm text-white whitespace-pre-wrap leading-relaxed">
                            {m.userMessage}
                          </div>
                        </div>

                        {/* Bot reply */}
                        <div className="flex flex-col items-start">
                          <div className="inline-flex items-center gap-1 text-[10px] mb-1 px-1" style={{ color: vis.accentHex }}>
                            <Bot className="w-3 h-3" />
                            <span>{m.agentName}</span>
                            <span className="text-slate-600">·</span>
                            <span className="text-slate-500 tabular-nums">{formatTime(m.timestamp)}</span>
                          </div>
                          <div className="max-w-[85%] rounded-2xl rounded-tl-sm border border-slate-800 bg-[#0e1628] px-4 py-2.5 text-xs sm:text-sm text-slate-200 whitespace-pre-wrap leading-relaxed">
                            {m.agentReply}
                            {m.suggestedAgent && (
                              <div className="mt-1.5 pt-1.5 border-t border-slate-800 text-[11px] text-sky-400">
                                Referred user to: <strong>{m.suggestedAgent}</strong>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
}
