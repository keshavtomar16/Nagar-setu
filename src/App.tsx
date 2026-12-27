import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, LogOut, Menu, X } from 'lucide-react';
import { CORE_AGENTS, DEPARTMENTS } from './shared/catalog';
import { ROLE_LABELS } from './shared/scoring';
import { signOutFirebase, testFirestoreConnection } from './lib/firebase';
import type {
  AgentProfile,
  DepartmentId,
  Incident,
  SafeUser,
} from './shared/types';
import {
  RobotTransitionOverlay,
  type TransitionPayload,
} from './components/RobotTransitionOverlay';
import { FloatingGuideWidget } from './components/FloatingGuideWidget';
import { AuthView } from './components/AuthModal';
import { LandingView } from './pages/LandingView';
import { CommandDashboard } from './pages/CommandDashboard';
import { DepartmentPage } from './pages/DepartmentPage';
import { ReportIssuePage } from './pages/ReportIssuePage';
import { AgentsHubPage } from './pages/AgentsHubPage';
import { Fleet3DPage } from './pages/Fleet3DPage';
import { EmergencyReportPage } from './pages/EmergencyReportPage';
import { DeveloperConsolePage } from './pages/DeveloperConsolePage';
import { ProfilePage } from './pages/ProfilePage';
import { NagarSetuLogo } from './components/NagarSetuLogo';

type PageRoute =
  | 'home'
  | 'command'
  | 'department'
  | 'report'
  | 'agents'
  | 'fleet3d'
  | 'emergency'
  | 'developer'
  | 'profile';

const VALID_ROUTES = new Set<PageRoute>([
  'home',
  'command',
  'department',
  'report',
  'agents',
  'fleet3d',
  'emergency',
  'developer',
  'profile',
]);

function buildHashUrl(
  route: PageRoute,
  opts?: { deptId?: DepartmentId; agentId?: string },
): string {
  const params = new URLSearchParams();
  if (route === 'department' && opts?.deptId) params.set('dept', opts.deptId);
  if (route === 'report' && opts?.deptId) params.set('dept', opts.deptId);
  if (route === 'agents' && opts?.agentId) params.set('agent', opts.agentId);
  const qs = params.toString();
  return `#/${route}${qs ? `?${qs}` : ''}`;
}

function parseHashUrl(hash: string): {
  route: PageRoute;
  deptId?: DepartmentId;
  agentId?: string;
} {
  const cleaned = hash.replace(/^#\/?/, '');
  const [rawRoute, rawQuery] = cleaned.split('?');
  const candidate = (rawRoute || 'home') as PageRoute;
  const route: PageRoute = VALID_ROUTES.has(candidate) ? candidate : 'home';
  const params = new URLSearchParams(rawQuery || '');
  const deptParam = params.get('dept');
  const deptId = DEPARTMENTS.some((d) => d.id === deptParam)
    ? (deptParam as DepartmentId)
    : undefined;
  const agentId = params.get('agent') || undefined;
  return { route, deptId, agentId };
}

export default function App() {
  const [route, setRoute] = useState<PageRoute>('home');
  const [activeDeptId, setActiveDeptId] = useState<DepartmentId>('fire');
  const [activeAgentId, setActiveAgentId] = useState<string>('site_guide');
  const [reportDeptHint, setReportDeptHint] = useState<DepartmentId | undefined>(undefined);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<SafeUser | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [transition, setTransition] = useState<TransitionPayload>({
    active: true,
    label: 'NagarSetu',
    subtitle: 'SetuGuide is warming up your smart-city workspace...',
    accentHex: '#f59e0b',
    secondaryHex: '#fde68a',
    variant: 'guide',
  });

  useEffect(() => {
    const t = window.setTimeout(() => {
      setTransition((prev) => ({ ...prev, active: false }));
    }, 2000);
    // Probe Firestore connectivity once at app boot
    testFirestoreConnection().catch(() => {});
    return () => window.clearTimeout(t);
  }, []);

  // Initialize URL hash history so browser Back button stays inside NagarSetu
  useEffect(() => {
    const initial = parseHashUrl(window.location.hash);
    const requiresAuth =
      initial.route === 'command' ||
      initial.route === 'department' ||
      initial.route === 'developer' ||
      initial.route === 'report';
    if (!requiresAuth && initial.route !== 'home') {
      if (initial.agentId) setActiveAgentId(initial.agentId);
      setRoute(initial.route);
    } else if (!window.location.hash) {
      window.history.replaceState({ route: 'home' }, '', '#/home');
    }
  }, []);

  // Handle browser/mobile Back & Forward buttons smoothly without closing the site
  useEffect(() => {
    const handlePopState = () => {
      const parsed = parseHashUrl(window.location.hash);
      const requiresAuth =
        parsed.route === 'command' ||
        parsed.route === 'department' ||
        parsed.route === 'developer' ||
        parsed.route === 'report' ||
        parsed.route === 'profile';

      if (requiresAuth && !user) {
        setRoute('home');
        setAuthOpen(true);
        window.history.replaceState({ route: 'home' }, '', '#/home');
        return;
      }

      if (parsed.route === 'department' && parsed.deptId) {
        setActiveDeptId(parsed.deptId);
      }
      if (parsed.route === 'agents' && parsed.agentId) {
        setActiveAgentId(parsed.agentId);
      }
      if (parsed.route === 'report') {
        setReportDeptHint(parsed.deptId);
      }
      setMobileMenuOpen(false);
      setAuthOpen(false);
      setRoute(parsed.route);
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [user]);

  const isMasterRole =
    user && (user.role === 'developer' || user.role === 'admin' || user.role === 'city_commissioner');

  const fetchIncidents = useCallback(async () => {
    try {
      const headers: Record<string, string> = {};
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch('/api/incidents', { headers, cache: 'no-store' });
      if (res.status === 401 && token) {
        setToken(null);
        setUser(null);
        setAuthOpen(true);
        return;
      }
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.incidents)) setIncidents(data.incidents);
    } catch {
      // Keep existing state if server is briefly restarting
    }
  }, [token]);

  const handleIncidentCreated = useCallback((created: Incident) => {
    setIncidents((prev) => [created, ...prev.filter((i) => i.id !== created.id)]);
  }, []);

  useEffect(() => {
    fetchIncidents();
  }, [fetchIncidents]);

  // Refresh incidents immediately on queue route changes and poll every 15s for live cross-tab updates
  useEffect(() => {
    if (route === 'department' || route === 'command' || route === 'developer') {
      fetchIncidents();
      const interval = window.setInterval(() => {
        fetchIncidents();
      }, 15000);
      return () => window.clearInterval(interval);
    }
  }, [route, activeDeptId, fetchIncidents]);

  const navigateWithRobot = useCallback(
    (
      nextPage: string,
      opts?: { deptId?: DepartmentId; agentId?: string },
    ) => {
      const target = nextPage as PageRoute;
      setMobileMenuOpen(false);

      // Prevent accessing maps / command / department / profile pages before sign-in
      const requiresAuth =
        target === 'command' ||
        target === 'department' ||
        target === 'developer' ||
        target === 'report' ||
        target === 'profile';
      if (requiresAuth && !user) {
        setAuthOpen(true);
        return;
      }

      let label = 'NagarSetu';
      let subtitle = 'Loading your workspace...';
      let accentHex = '#38bdf8';
      let secondaryHex = '#bae6fd';
      let variant: AgentProfile['robotVariant'] = 'guide';

      if (target === 'department' && opts?.deptId) {
        const d = DEPARTMENTS.find((item) => item.id === opts.deptId) || DEPARTMENTS[0];
        label = d.name;
        subtitle = `${d.robotName} is opening department analytics & 3D fleet...`;
        accentHex = d.accentHex;
        secondaryHex = d.secondaryHex;
        variant = d.id;
      } else if (target === 'emergency') {
        label = 'Emergency Dispatch';
        subtitle = 'FireBot is opening rapid Fire & Accident reporting...';
        accentHex = '#ef4444';
        secondaryHex = '#fde047';
        variant = 'fire';
      } else if (target === 'fleet3d') {
        label = '3D Fleet Depot';
        subtitle = 'Roady is loading full-view 3D crew & vehicle shortages...';
        accentHex = '#f59e0b';
        secondaryHex = '#fde047';
        variant = 'roads';
      } else if (target === 'report') {
        label = 'Report a Problem';
        subtitle = 'IntakeBot is ready for fast NLP intake...';
        accentHex = '#f59e0b';
        secondaryHex = '#fde68a';
        variant = 'intake';
      } else if (target === 'agents') {
        label = 'AI Robots';
        subtitle = 'Meet SetuGuide, IntakeBot & the 9 department robots...';
        accentHex = '#f97316';
        secondaryHex = '#fed7aa';
        variant = 'animal_welfare';
      } else if (target === 'developer') {
        label = 'Developer Master Console';
        subtitle = 'Unlocking full city map, all 9 departments & Guardian shield...';
        accentHex = '#22d3ee';
        secondaryHex = '#a5f3fc';
        variant = 'police';
      } else if (target === 'command') {
        label = 'Citizen City Map';
        subtitle = 'SetuGuide is loading live incidents & Top 10 priority list...';
        accentHex = '#38bdf8';
        secondaryHex = '#bae6fd';
        variant = 'guide';
      } else if (target === 'profile') {
        label = 'My Profile';
        subtitle = 'Opening your personal NagarSetu profile & preferences...';
        accentHex = '#3b82f6';
        secondaryHex = '#bfdbfe';
        variant = 'guide';
      }

      setTransition({ active: true, label, subtitle, accentHex, secondaryHex, variant });

      window.setTimeout(() => {
        if (target === 'department' && opts?.deptId) setActiveDeptId(opts.deptId);
        if (target === 'agents' && opts?.agentId) setActiveAgentId(opts.agentId);
        if (target === 'report') setReportDeptHint(opts?.deptId);
        const nextHash = buildHashUrl(target, opts);
        if (window.location.hash !== nextHash) {
          window.history.pushState({ route: target, ...opts }, '', nextHash);
        }
        setRoute(target);
        window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
      }, 1000);

      window.setTimeout(() => {
        setTransition((prev) => ({ ...prev, active: false }));
      }, 2000);
    },
    [user],
  );

  const handleGoBack = useCallback(() => {
    setMobileMenuOpen(false);
    if (window.history.length > 1 && window.location.hash && window.location.hash !== '#/home') {
      window.history.back();
    } else {
      const fallback: PageRoute = user
        ? isMasterRole
          ? 'developer'
          : user.role === 'citizen'
            ? 'command'
            : 'department'
        : 'home';
      navigateWithRobot(fallback, user?.departmentId ? { deptId: user.departmentId } : undefined);
    }
  }, [user, isMasterRole, navigateWithRobot]);

  const handleAuthSuccess = useCallback(
    (newToken: string, loggedInUser: SafeUser) => {
      setToken(newToken);
      setUser(loggedInUser);
      setAuthOpen(false);

      // Direct automatic routing based on exact role
      if (
        loggedInUser.role === 'developer' ||
        loggedInUser.role === 'admin' ||
        loggedInUser.role === 'city_commissioner'
      ) {
        setTransition({
          active: true,
          label: 'Developer Master Console',
          subtitle: `Welcome ${loggedInUser.fullName} — opening full city access...`,
          accentHex: '#22d3ee',
          secondaryHex: '#a5f3fc',
          variant: 'police',
        });
        window.setTimeout(() => {
          window.history.pushState({ route: 'developer' }, '', '#/developer');
          setRoute('developer');
        }, 1000);
        window.setTimeout(() => setTransition((p) => ({ ...p, active: false })), 2000);
      } else if (
        loggedInUser.departmentId &&
        (loggedInUser.role === 'department_officer' ||
          loggedInUser.role === 'department_head' ||
          loggedInUser.role === 'field_crew')
      ) {
        const d = DEPARTMENTS.find((item) => item.id === loggedInUser.departmentId) || DEPARTMENTS[0];
        setTransition({
          active: true,
          label: d.name,
          subtitle: `${d.robotName} is opening your department workspace...`,
          accentHex: d.accentHex,
          secondaryHex: d.secondaryHex,
          variant: d.id,
        });
        window.setTimeout(() => {
          setActiveDeptId(d.id);
          window.history.pushState({ route: 'department', deptId: d.id }, '', buildHashUrl('department', { deptId: d.id }));
          setRoute('department');
        }, 1000);
        window.setTimeout(() => setTransition((p) => ({ ...p, active: false })), 2000);
      } else {
        setTransition({
          active: true,
          label: 'Citizen Workspace',
          subtitle: `Welcome ${loggedInUser.fullName} — opening map & reporting...`,
          accentHex: '#38bdf8',
          secondaryHex: '#bae6fd',
          variant: 'guide',
        });
        window.setTimeout(() => {
          window.history.pushState({ route: 'command' }, '', '#/command');
          setRoute('command');
        }, 1000);
        window.setTimeout(() => setTransition((p) => ({ ...p, active: false })), 2000);
      }
    },
    [],
  );

  const handleSuggestionNavigate = useCallback(
    (suggestedName: string) => {
      const lower = suggestedName.toLowerCase();
      const dept = DEPARTMENTS.find(
        (d) =>
          lower.includes(d.robotName.toLowerCase()) ||
          lower.includes(d.id) ||
          lower.includes(d.shortName.toLowerCase()),
      );
      if (dept) {
        navigateWithRobot('agents', { agentId: dept.id });
        return;
      }
      const core = CORE_AGENTS.find(
        (a) => lower.includes(a.name.toLowerCase()) || lower.includes(a.id.toLowerCase()),
      );
      if (core) {
        navigateWithRobot('agents', { agentId: core.id });
        return;
      }
      navigateWithRobot('agents', { agentId: 'site_guide' });
    },
    [navigateWithRobot],
  );

  // Strict Pre-login vs Post-login Top Bar links (NO Map before login!)
  const navItems: { label: string; route: PageRoute; deptId?: DepartmentId }[] = !user
    ? [
        { label: '3D Fleet', route: 'fleet3d' },
        { label: 'Emergency', route: 'emergency' },
        { label: 'AI Agents', route: 'agents' },
      ]
    : isMasterRole
      ? [
          { label: 'Master Console', route: 'developer' },
          { label: 'Fire Map', route: 'department', deptId: 'fire' },
          { label: 'Report', route: 'report' },
          { label: 'AI Agents', route: 'agents' },
          { label: '3D Fleet', route: 'fleet3d' },
        ]
      : user.role === 'citizen'
        ? [
            { label: 'City Map', route: 'command' },
            { label: 'Report', route: 'report' },
            { label: 'AI Agents', route: 'agents' },
            { label: '3D Fleet', route: 'fleet3d' },
            { label: 'Emergency', route: 'emergency' },
          ]
        : [
            { label: 'View Issues', route: 'department', deptId: user.departmentId || 'water' },
            { label: 'AI Agents', route: 'agents' },
            { label: '3D Fleet', route: 'fleet3d' },
            { label: 'Emergency', route: 'emergency' },
          ];

  return (
    <div className="min-h-screen bg-[#070b14] text-slate-100 civic-grid-bg flex flex-col">
      {/* Clean 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#070b14]/95">
        <div className="max-w-7xl mx-auto px-4 sm:px-5 h-16 flex items-center justify-between gap-3 sm:gap-8">
          <div className="flex items-center gap-2 shrink-0">
            {route !== 'home' && (
              <button
                type="button"
                onClick={handleGoBack}
                aria-label="Go back to previous page"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-800 bg-slate-900/80 text-xs font-medium text-slate-300 hover:text-white hover:border-slate-600 transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Back</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => navigateWithRobot(user ? (isMasterRole ? 'developer' : user.role === 'citizen' ? 'command' : 'department') : 'home', user?.departmentId ? { deptId: user.departmentId } : undefined)}
              className="inline-flex items-center gap-2.5 font-display text-lg sm:text-xl font-bold tracking-tight text-white whitespace-nowrap shrink-0 hover:text-amber-400 transition-colors"
            >
              <NagarSetuLogo size={34} />
              <span>NagarSetu</span>
            </button>
          </div>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-400">
            {navItems.map((item) => {
              const active =
                item.route === 'department'
                  ? route === 'department' && activeDeptId === item.deptId
                  : route === item.route;
              return (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => navigateWithRobot(item.route, item.deptId ? { deptId: item.deptId } : undefined)}
                  className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                    active
                      ? 'text-white border-amber-500'
                      : item.route === 'emergency'
                        ? 'text-red-400 border-transparent hover:text-red-300'
                        : 'border-transparent hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            {user ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    navigateWithRobot(
                      isMasterRole ? 'developer' : user.role === 'citizen' ? 'command' : 'department',
                      user.departmentId ? { deptId: user.departmentId } : undefined,
                    )
                  }
                  className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-white whitespace-nowrap shrink-0 transition-colors"
                >
                  {ROLE_LABELS[user.role]}
                </button>
                <button
                  type="button"
                  onClick={() => navigateWithRobot('profile')}
                  aria-label="Open your profile"
                  title={`${user.displayName || user.fullName} — View Profile`}
                  className="w-9 h-9 rounded-full bg-gradient-to-br from-sky-500 to-blue-600 ring-2 ring-sky-400/50 hover:ring-sky-300 flex items-center justify-center overflow-hidden text-xs font-bold text-white shrink-0 transition-all"
                >
                  {user.avatarUrl ? (
                    <img
                      src={user.avatarUrl}
                      alt={user.displayName || user.fullName}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span>
                      {(user.displayName || user.fullName || 'NS')
                        .trim()
                        .split(/\s+/)
                        .filter(Boolean)
                        .slice(0, 2)
                        .map((p) => p[0]?.toUpperCase() || '')
                        .join('') || 'NS'}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  aria-label="Sign out"
                  onClick={() => {
                    signOutFirebase().catch(() => {});
                    setToken(null);
                    setUser(null);
                    window.history.replaceState({ route: 'home' }, '', '#/home');
                    setRoute('home');
                  }}
                  className="p-2 rounded-lg border border-slate-800 text-slate-400 hover:text-white transition-colors"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  if (route === 'home') {
                    document.getElementById('signin-panel')?.scrollIntoView({ behavior: 'smooth' });
                  } else {
                    setAuthOpen(true);
                  }
                }}
                className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
              >
                Sign In
              </button>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              className="md:hidden p-2 rounded-lg border border-slate-800 text-slate-300"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="md:hidden border-t border-slate-800 bg-[#0b1220] px-5 py-3 flex flex-col gap-1">
            {navItems.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => navigateWithRobot(item.route, item.deptId ? { deptId: item.deptId } : undefined)}
                className="text-left py-2.5 text-sm font-medium text-slate-200 hover:text-amber-400"
              >
                {item.label}
              </button>
            ))}
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-5 pt-8">
        {route === 'home' && !user && (
          <LandingView onAuthSuccess={handleAuthSuccess} onNavigate={navigateWithRobot} />
        )}
        {route === 'home' && user && (
          <LandingView onAuthSuccess={handleAuthSuccess} onNavigate={navigateWithRobot} />
        )}
        {route === 'emergency' && (
          <EmergencyReportPage
            onBack={() => navigateWithRobot(user ? (isMasterRole ? 'developer' : 'command') : 'home')}
            onSubmitted={fetchIncidents}
            onCreated={handleIncidentCreated}
          />
        )}
        {route === 'fleet3d' && <Fleet3DPage />}
        {route === 'agents' && (
          <AgentsHubPage
            initialAgentId={activeAgentId}
            isAuthenticated={Boolean(user)}
            userName={user ? (user.displayName || user.fullName) : undefined}
            token={token ?? undefined}
            onOpenDepartment={(deptId) => navigateWithRobot('department', { deptId })}
            onNavigateSuggestion={handleSuggestionNavigate}
          />
        )}
        {route === 'command' && user && (
          <CommandDashboard
            incidents={incidents}
            user={user}
            token={token}
            onRefresh={fetchIncidents}
            onOpenAuth={() => setAuthOpen(true)}
          />
        )}
        {route === 'department' && user && (
          <DepartmentPage
            departmentId={activeDeptId}
            incidents={incidents}
            userRole={user.role}
            userName={user.displayName || user.fullName}
            token={token ?? undefined}
            onBack={() => navigateWithRobot(isMasterRole ? 'developer' : 'command')}
            onRefresh={fetchIncidents}
            onNavigateDept={(deptId) => {
              if (isMasterRole || user.role === 'citizen') {
                navigateWithRobot('department', { deptId });
              }
            }}
            onNavigateReport={
              isMasterRole || user.role === 'citizen'
                ? (deptId) => navigateWithRobot('report', { deptId })
                : undefined
            }
            onNavigateSuggestion={handleSuggestionNavigate}
          />
        )}
        {route === 'report' && user && (
          <ReportIssuePage
            initialDeptId={reportDeptHint}
            user={user}
            token={token}
            onOpenAuth={() => setAuthOpen(true)}
            onSubmitted={fetchIncidents}
            onCreated={handleIncidentCreated}
            onOpenDepartment={(deptId) => navigateWithRobot('department', { deptId })}
          />
        )}
        {route === 'developer' && user && token && isMasterRole && (
          <DeveloperConsolePage
            incidents={incidents}
            user={user}
            token={token}
            onRefresh={fetchIncidents}
            onOpenAuth={() => setAuthOpen(true)}
            onOpenDepartment={(deptId) => navigateWithRobot('department', { deptId })}
            onOpenFleet3D={() => navigateWithRobot('fleet3d')}
            onOpenReport={() => navigateWithRobot('report')}
          />
        )}
        {route === 'profile' && user && token && (
          <ProfilePage
            user={user}
            token={token}
            onUserUpdated={(updated) => setUser(updated)}
            onTokenUpdated={(newToken) => setToken(newToken)}
            onSignOut={() => {
              signOutFirebase().catch(() => {});
              setToken(null);
              setUser(null);
              window.history.replaceState({ route: 'home' }, '', '#/home');
              setRoute('home');
            }}
            onOpenReport={() => navigateWithRobot('report')}
            onOpenDepartment={(deptId) => navigateWithRobot('department', { deptId })}
            onSessionExpired={() => {
              setToken(null);
              setUser(null);
              setAuthOpen(true);
            }}
          />
        )}
      </main>

      {/* Clean Minimal Footer on Every Page */}
      <footer className="border-t border-slate-800/80 bg-[#070b14] pb-[env(safe-area-inset-bottom)]">
        <div className="max-w-7xl mx-auto px-5 py-6 flex flex-col sm:flex-row flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
          <button
            type="button"
            onClick={() => {
              if (route === 'home') {
                const target = document.getElementById('signin-panel');
                if (target) {
                  target.scrollIntoView({ behavior: 'smooth' });
                } else {
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }
              } else {
                navigateWithRobot('home');
                if (!user) {
                  window.setTimeout(() => {
                    document.getElementById('signin-panel')?.scrollIntoView({ behavior: 'smooth' });
                  }, 1150);
                }
              }
            }}
            className="inline-flex items-center gap-2.5 text-left text-slate-400 hover:text-amber-400 transition-colors cursor-pointer"
          >
            <NagarSetuLogo size={26} glow={false} />
            <span>
              <span className="font-semibold text-slate-200 hover:text-amber-400">NagarSetu</span> · One City, One Platform, Every Problem
            </span>
          </button>
          <div className="flex items-center gap-5">
            <button type="button" onClick={() => navigateWithRobot('emergency')} className="hover:text-red-300">Emergency Fire/Accident</button>
            <button type="button" onClick={() => navigateWithRobot('fleet3d')} className="hover:text-slate-300">3D Fleet</button>
            <button type="button" onClick={() => navigateWithRobot('agents')} className="hover:text-slate-300">AI Robots</button>
          </div>
          <span className="font-medium text-slate-300 tracking-wide">
            developed by <strong className="text-amber-400">KESHAV SINGH TOMAR</strong>
          </span>
        </div>
      </footer>

      {/* Animated cartoon robot transition overlay */}
      <RobotTransitionOverlay state={transition} />

      {/* Floating SetuGuide Website Guide Robot on every page */}
      <FloatingGuideWidget
        userName={user ? (user.displayName || user.fullName) : undefined}
        token={token ?? undefined}
        onNavigateSuggestion={handleSuggestionNavigate}
      />

      {/* Sign In / Sign Up Modal when needed */}
      {authOpen && (
        <AuthView onSuccess={handleAuthSuccess} onClose={() => setAuthOpen(false)} />
      )}
    </div>
  );
}
