import { useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { CORE_AGENTS, DEPARTMENTS } from '../shared/catalog';
import type { AgentProfile, DepartmentId } from '../shared/types';
import { RobotMascot } from '../components/RobotMascot';
import { AgentChatPanel } from '../components/AgentChatPanel';

interface AgentsHubPageProps {
  initialAgentId?: string;
  onNavigateSuggestion: (agentName: string) => void;
  onOpenDepartment?: (deptId: DepartmentId) => void;
  isAuthenticated?: boolean;
  userName?: string;
  token?: string;
}

/**
 * Streamlined AI Agents Hub:
 * - SetuGuide (Website Guide)
 * - IntakeBot (Report Guide)
 * - 1 small unique cartoon robot for each of the 9 departments
 */
export function AgentsHubPage({
  initialAgentId = 'site_guide',
  onNavigateSuggestion,
  onOpenDepartment,
  isAuthenticated = false,
  userName,
  token,
}: AgentsHubPageProps) {
  const allRobots: {
    id: string;
    name: string;
    roleTitle: string;
    accentHex: string;
    secondaryHex: string;
    variant: AgentProfile['robotVariant'];
    scopeNote: string;
    predefinedQuestions: string[];
    isDept: boolean;
    deptId?: DepartmentId;
  }[] = [
    ...CORE_AGENTS.map((a) => ({
      id: a.id,
      name: a.name,
      roleTitle: a.roleTitle,
      accentHex: a.accentHex,
      secondaryHex: a.secondaryHex,
      variant: a.robotVariant,
      scopeNote: a.scopeBoundary,
      predefinedQuestions: a.predefinedQuestions,
      isDept: false,
    })),
    ...DEPARTMENTS.map((d) => ({
      id: d.id,
      name: d.robotName,
      roleTitle: `${d.shortName} Dept Robot`,
      accentHex: d.accentHex,
      secondaryHex: d.secondaryHex,
      variant: d.id,
      scopeNote: d.scopeTopics.join(', '),
      predefinedQuestions: d.predefinedQuestions,
      isDept: true,
      deptId: d.id,
    })),
  ];

  const [selectedId, setSelectedId] = useState<string>(initialAgentId);

  useEffect(() => {
    setSelectedId(initialAgentId);
  }, [initialAgentId]);

  const active = allRobots.find((r) => r.id === selectedId) || allRobots[0];

  return (
    <div className="space-y-8 pb-16">
      <div>
        <p className="text-xs font-medium text-amber-400">Fast Cartoon AI Assistants</p>
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-white mt-1">
          Website Guide, Report Guide & 9 Department Robots
        </h1>
        <p className="text-sm text-slate-400 mt-1 max-w-2xl">
          Every robot has its own unique cartoon character and can chat naturally about any question in English, Hindi, or Hinglish. When you need live tickets or specialist data from another department, it politely connects you right to the best robot.
        </p>
      </div>

      {/* Main Guides */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 space-y-5">
          <div>
            <p className="text-xs font-medium text-slate-400 mb-2.5">Platform Guides</p>
            <div className="grid sm:grid-cols-2 gap-3">
              {allRobots
                .filter((r) => !r.isDept)
                .map((r) => {
                  const isActive = r.id === active.id;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setSelectedId(r.id)}
                      className={`text-left rounded-2xl border p-4 transition-colors flex flex-col items-center text-center gap-2 ${
                        isActive
                          ? 'border-amber-400 bg-slate-800/80'
                          : 'border-slate-800 bg-[#0b1220] hover:border-slate-600'
                      }`}
                    >
                      <RobotMascot
                        variant={r.variant}
                        accentHex={r.accentHex}
                        secondaryHex={r.secondaryHex}
                        size={68}
                        mode={isActive ? 'wave' : 'idle'}
                      />
                      <div>
                        <div className="font-display text-sm font-bold text-white">{r.name}</div>
                        <div className="text-[11px] text-slate-400">{r.roleTitle}</div>
                      </div>
                    </button>
                  );
                })}
            </div>
          </div>

          <div>
            <p className="text-xs font-medium text-slate-400 mb-2.5">Department Mini-Robots</p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {allRobots
                .filter((r) => r.isDept)
                .map((r) => {
                  const isActive = r.id === active.id;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setSelectedId(r.id)}
                      className={`rounded-xl border p-2.5 flex flex-col items-center text-center gap-1 transition-colors ${
                        isActive
                          ? 'bg-slate-800/90'
                          : 'border-slate-800 bg-[#0b1220] hover:border-slate-600'
                      }`}
                      style={isActive ? { borderColor: r.accentHex } : undefined}
                    >
                      <RobotMascot
                        variant={r.variant}
                        accentHex={r.accentHex}
                        secondaryHex={r.secondaryHex}
                        size={52}
                        mode={isActive ? 'jump' : 'idle'}
                      />
                      <span className="text-[11px] font-semibold text-white truncate w-full">{r.name}</span>
                      <span className="text-[10px] text-slate-400 truncate w-full">{r.roleTitle.replace(' Dept Robot', '')}</span>
                    </button>
                  );
                })}
            </div>
          </div>
        </div>

        {/* Active Chat Panel */}
        <div className="lg:col-span-7 space-y-3">
          <AgentChatPanel
            key={active.id}
            agentId={active.id}
            agentName={active.name}
            roleTitle={active.roleTitle}
            accentHex={active.accentHex}
            secondaryHex={active.secondaryHex}
            variant={active.variant}
            scopeNote={active.scopeNote}
            predefinedQuestions={active.predefinedQuestions}
            userName={userName}
            token={token}
            onNavigateSuggestion={onNavigateSuggestion}
          />
          {active.isDept && active.deptId && isAuthenticated && onOpenDepartment && (
            <button
              type="button"
              onClick={() => onOpenDepartment(active.deptId!)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-400 hover:text-sky-300"
            >
              Open full {active.roleTitle.replace(' Robot', '')} page & analytics <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
