import { useEffect, useState } from 'react';
import { ArrowRight, Send, ShieldAlert } from 'lucide-react';
import { RobotMascot } from './RobotMascot';
import { saveAiConversationToFirestore } from '../lib/firebase';
import type { AgentProfile, ChatMessage } from '../shared/types';

interface AgentChatPanelProps {
  agentId: string;
  agentName: string;
  roleTitle: string;
  accentHex: string;
  secondaryHex: string;
  variant: AgentProfile['robotVariant'];
  scopeNote: string;
  predefinedQuestions: string[];
  compact?: boolean;
  userName?: string;
  token?: string;
  onNavigateSuggestion?: (agentName: string) => void;
}

function getFirstName(fullName?: string): string {
  const cleaned = (fullName || '').trim();
  if (!cleaned) return '';
  return cleaned.split(/\s+/)[0].slice(0, 32);
}

export function AgentChatPanel({
  agentId,
  agentName,
  roleTitle,
  accentHex,
  secondaryHex,
  variant,
  scopeNote,
  predefinedQuestions,
  compact = false,
  userName,
  token,
  onNavigateSuggestion,
}: AgentChatPanelProps) {
  const firstName = getFirstName(userName);
  const welcomeText = firstName
    ? `Hi ${firstName}! Ask me anything below or pick a quick prompt.`
    : `Ask a question below or pick a quick prompt.`;

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      sender: 'agent',
      text: welcomeText,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    },
  ]);

  useEffect(() => {
    setMessages((prev) =>
      prev.map((m) => (m.id === 'welcome' ? { ...m, text: welcomeText } : m)),
    );
  }, [welcomeText]);

  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || loading) return;

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      sender: 'user',
      text: trimmed,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    const recentHistory = messages
      .filter((m) => m.id !== 'welcome' && !m.id.startsWith('err_'))
      .slice(-8)
      .map((m) => ({ sender: m.sender, text: m.text.slice(0, 400) }));

    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          agentId,
          message: trimmed,
          userName: userName || undefined,
          history: recentHistory,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Agent could not respond.');
      }
      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          sender: 'agent',
          text: data.reply,
          outOfScope: Boolean(data.outOfScope),
          suggestedAgent: data.suggestedAgent,
          engine: typeof data.engine === 'string' ? data.engine : undefined,
          sources: Array.isArray(data.sources) ? data.sources : [],
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
      // Best-effort Firestore conversation persistence when signed in with Firebase Auth
      saveAiConversationToFirestore({
        agentId,
        userMessage: trimmed,
        agentReply: String(data.reply || ''),
        engine: String(data.engine || 'Gemini 3.5 Flash Lite + RAG'),
        outOfScope: Boolean(data.outOfScope),
      }).catch(() => {});
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to reach AI agent.';
      setMessages((prev) => [
        ...prev,
        {
          id: `err_${Date.now()}`,
          sender: 'agent',
          text: message,
          outOfScope: false,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col rounded-2xl border border-slate-800 bg-[#0b1220] overflow-hidden">
      {/* Header with cute robot */}
      <div className="flex items-center gap-4 px-5 py-4 border-b border-slate-800/80 bg-[#0e1628]">
        <RobotMascot
          variant={variant}
          accentHex={accentHex}
          secondaryHex={secondaryHex}
          size={compact ? 56 : 70}
          mode={loading ? 'jump' : 'wave'}
        />
        <div className="min-w-0 flex-1">
          <h3 className="font-display text-lg font-semibold text-white truncate">{agentName}</h3>
          <p className="text-xs text-slate-400 truncate">{roleTitle}</p>
          <p className="text-[11px] text-slate-500 mt-1 line-clamp-2">
            Scope: {scopeNote}
          </p>
        </div>
      </div>

      {/* Predefined quick questions */}
      <div className="px-4 py-3 border-b border-slate-800/70 bg-[#090f1d]">
        <p className="text-[11px] text-slate-400 mb-2">Quick questions</p>
        <div className="flex flex-wrap gap-1.5">
          {predefinedQuestions.map((q) => (
            <button
              key={q}
              type="button"
              disabled={loading}
              onClick={() => sendMessage(q)}
              className="text-left text-xs px-2.5 py-1.5 rounded-lg border border-slate-700/80 bg-slate-900/90 text-slate-200 hover:border-slate-500 hover:bg-slate-800 transition-colors disabled:opacity-50"
            >
              {q}
            </button>
          ))}
        </div>
      </div>

      {/* Conversation messages */}
      <div
        className={`flex-1 overflow-y-auto px-4 py-4 space-y-3 ${
          compact ? 'max-h-[260px] min-h-[190px]' : 'max-h-[340px] min-h-[220px]'
        }`}
      >
        {messages.map((m) => (
          <div
            key={m.id}
            className={`flex flex-col ${m.sender === 'user' ? 'items-end' : 'items-start'}`}
          >
            <div
              className={`max-w-[88%] rounded-xl px-3.5 py-2.5 text-sm leading-relaxed ${
                m.sender === 'user'
                  ? 'bg-slate-800 text-slate-100 border border-slate-700'
                  : m.outOfScope
                    ? 'bg-amber-950/60 text-amber-100 border border-amber-700/70'
                    : 'bg-[#10192d] text-slate-200 border border-slate-800'
              }`}
            >
              {m.outOfScope && (
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-amber-400 mb-1">
                  <ShieldAlert className="w-3.5 h-3.5" />
                  Outside {agentName}&apos;s scope
                </div>
              )}
              <p className="whitespace-pre-wrap">{m.text}</p>
              {m.suggestedAgent && onNavigateSuggestion && (
                <button
                  type="button"
                  onClick={() => onNavigateSuggestion(m.suggestedAgent!)}
                  className={`mt-2 inline-flex items-center gap-1 text-xs font-medium ${
                    m.outOfScope ? 'text-amber-300 hover:text-amber-200' : 'text-sky-400 hover:text-sky-300'
                  }`}
                >
                  {m.outOfScope ? `Open ${m.suggestedAgent}` : `Connect directly with ${m.suggestedAgent}`} <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <span className="text-[10px] text-slate-500 mt-1 px-1 tabular-nums">{m.timestamp}</span>
          </div>
        ))}
        {loading && (
          <div className="text-xs text-slate-400 px-2">
            {agentName} is checking domain rules and city data...
          </div>
        )}
      </div>

      {/* Input form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage(input);
        }}
        className="flex items-center gap-2 px-4 py-3 border-t border-slate-800 bg-[#090f1d]"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={`Ask ${agentName}...`}
          className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-base sm:text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-500"
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          aria-label="Send message"
          className="inline-flex items-center justify-center px-3.5 py-2 rounded-lg text-slate-950 font-semibold text-sm disabled:opacity-40 transition-colors"
          style={{ backgroundColor: accentHex }}
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
}
