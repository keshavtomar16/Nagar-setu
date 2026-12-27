import { motion } from 'framer-motion';
import { ArrowRight, Bot, Box, Flame, LogIn } from 'lucide-react';
import { IMG_HERO_CITY } from '../shared/catalog';
import { RobotMascot } from '../components/RobotMascot';
import { NagarSetuLogo } from '../components/NagarSetuLogo';
import { AuthView } from '../components/AuthModal';
import { GovtHelplinesSection } from '../components/GovtHelplinesSection';
import type { SafeUser } from '../shared/types';

interface LandingViewProps {
  onAuthSuccess: (token: string, user: SafeUser) => void;
  onNavigate: (page: string) => void;
}

/**
 * Focused pre-login landing screen (NO city map before login):
 * 1. Sign In / Sign Up
 * 2. 3D Fleet
 * 3. Emergency Report (Fire or Accident — no sign-in required)
 * 4. AI Agents (SetuGuide, IntakeBot, and 9 unique department robots)
 */
export function LandingView({ onAuthSuccess, onNavigate }: LandingViewProps) {
  return (
    <div className="space-y-12 pb-16">
      {/* Compact Hero + Sign In / Sign Up Gateway */}
      <section className="relative overflow-hidden rounded-3xl border border-slate-800 min-h-[340px] flex items-center">
        <img
          src={IMG_HERO_CITY}
          alt="Twilight aerial panorama of NagarSetu smart city"
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#070b14]/95 via-[#070b14]/82 to-[#070b14]/65" />

        <div className="relative z-10 w-full px-6 md:px-10 py-10 flex flex-col lg:flex-row items-center justify-between gap-8">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="max-w-2xl space-y-3"
          >
            <div className="flex items-center gap-3 mb-1">
              <NagarSetuLogo size={46} />
              <p className="text-xs sm:text-sm font-semibold text-amber-400">
                NagarSetu · One city, one platform, every problem
              </p>
            </div>
            <h1 className="font-display text-4xl sm:text-5xl font-bold text-white leading-[1.08] tracking-tight">
              Sign in to enter your NagarSetu workspace.
            </h1>
            <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
              Citizens, department teams, and the city developer each open their dedicated dashboard after signing in. City maps and internal tickets remain hidden until you authenticate.
            </p>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, scale: 0.92 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.5, delay: 0.08 }}
            className="flex items-center gap-3 shrink-0"
          >
            <RobotMascot variant="guide" accentHex="#38bdf8" secondaryHex="#7dd3fc" size={96} mode="wave" />
            <RobotMascot variant="intake" accentHex="#f59e0b" secondaryHex="#fde68a" size={84} mode="idle" />
          </motion.div>
        </div>
      </section>

      {/* Primary 3 Public Actions (3D Fleet, Emergency Fire/Accident, AI Agents) */}
      <section className="grid md:grid-cols-3 gap-5">
        {/* Emergency Report (Fire / Accident ONLY — No Login!) */}
        <motion.button
          type="button"
          whileHover={{ y: -5 }}
          onClick={() => onNavigate('emergency')}
          className="text-left rounded-2xl border border-red-700/70 bg-gradient-to-br from-[#1f0d12] to-[#0b1220] p-6 hover:border-red-400 transition-colors flex flex-col justify-between gap-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-400">
                <Flame className="w-4 h-4" /> No Login Needed
              </span>
              <h2 className="font-display text-2xl font-bold text-white mt-1.5">
                Emergency Report
              </h2>
              <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">
                Strictly for active <strong>Fire</strong> or <strong>Serious Accidents</strong> when there is no time to sign in. Routes straight to human responders.
              </p>
            </div>
            <RobotMascot variant="fire" accentHex="#ef4444" secondaryHex="#fde047" size={66} mode="jump" />
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-300">
            Open Emergency Dispatch <ArrowRight className="w-3.5 h-3.5" />
          </span>
        </motion.button>

        {/* Full-View 3D Fleet */}
        <motion.button
          type="button"
          whileHover={{ y: -5 }}
          onClick={() => onNavigate('fleet3d')}
          className="text-left rounded-2xl border border-slate-800 bg-[#0b1220] p-6 hover:border-sky-400/70 transition-colors flex flex-col justify-between gap-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-400">
                <Box className="w-4 h-4" /> Full-View WebGL
              </span>
              <h2 className="font-display text-2xl font-bold text-white mt-1.5">
                3D Fleet Depot
              </h2>
              <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">
                Explore crew members and emergency vehicles across all nine departments in full interactive 3D with clear shortage views.
              </p>
            </div>
            <RobotMascot variant="roads" accentHex="#f59e0b" secondaryHex="#fde047" size={66} mode="idle" />
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-300">
            Launch 3D Fleet <ArrowRight className="w-3.5 h-3.5" />
          </span>
        </motion.button>

        {/* AI Agents Hub */}
        <motion.button
          type="button"
          whileHover={{ y: -5 }}
          onClick={() => onNavigate('agents')}
          className="text-left rounded-2xl border border-slate-800 bg-[#0b1220] p-6 hover:border-amber-400/70 transition-colors flex flex-col justify-between gap-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-400">
                <Bot className="w-4 h-4" /> Cute 3D AI Robots
              </span>
              <h2 className="font-display text-2xl font-bold text-white mt-1.5">
                AI Agents
              </h2>
              <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">
                Chat with <strong>SetuGuide</strong> (website guide), <strong>IntakeBot</strong> (report guide), or any of the 9 unique department robots.
              </p>
            </div>
            <RobotMascot variant="animal_welfare" accentHex="#f97316" secondaryHex="#fed7aa" size={66} mode="wave" />
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300">
            Meet the Robots <ArrowRight className="w-3.5 h-3.5" />
          </span>
        </motion.button>
      </section>

      {/* Sign In / Sign Up Common Portal Embedded Right on First Screen */}
      <section id="signin-panel" className="pt-2 space-y-3">
        <div className="flex items-center gap-2 text-sm font-medium text-slate-300 justify-center">
          <LogIn className="w-4 h-4 text-amber-400" />
          <span>Sign In or Register with your Gmail to unlock maps & role dashboards</span>
        </div>
        <AuthView standalone onSuccess={onAuthSuccess} />
      </section>

      {/* Complete 24x7 Government Emergency Helplines Directory */}
      <GovtHelplinesSection compact />
    </div>
  );
}
