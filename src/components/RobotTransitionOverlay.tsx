import { AnimatePresence, motion } from 'framer-motion';
import { Music2, Sparkles } from 'lucide-react';
import { RobotMascot } from './RobotMascot';
import type { AgentProfile } from '../shared/types';

export interface TransitionPayload {
  active: boolean;
  label: string;
  subtitle: string;
  accentHex: string;
  secondaryHex: string;
  variant: AgentProfile['robotVariant'];
}

export function RobotTransitionOverlay({ state }: { state: TransitionPayload }) {
  return (
    <AnimatePresence>
      {state.active && (
        <motion.div
          key="robot-transition"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#060a14]/96 overflow-hidden px-6"
          role="status"
          aria-live="polite"
        >
          {/* Centered glowing disco/spotlight halo */}
          <motion.div
            animate={{ scale: [0.92, 1.12, 0.92], opacity: [0.22, 0.36, 0.22] }}
            transition={{ duration: 1.0, repeat: Infinity, ease: 'easeInOut' }}
            className="pointer-events-none absolute w-[420px] h-[420px] rounded-full blur-3xl"
            style={{ backgroundColor: state.accentHex }}
          />

          {/* Center-stage dancing robot spotlight */}
          <div className="relative flex flex-col items-center justify-center">
            {/* Floating musical notes & sparkles dancing around the robot */}
            <motion.div
              animate={{ y: [0, -22, 0], x: [-6, -18, -6], rotate: [-14, 10, -14], opacity: [0.4, 1, 0.4] }}
              transition={{ duration: 1.0, repeat: Infinity, ease: 'easeInOut' }}
              className="absolute -left-14 top-4"
              style={{ color: state.secondaryHex }}
            >
              <Music2 className="w-7 h-7" />
            </motion.div>

            <motion.div
              animate={{ y: [0, -26, 0], x: [6, 18, 6], rotate: [16, -12, 16], opacity: [0.5, 1, 0.5] }}
              transition={{ duration: 0.9, repeat: Infinity, ease: 'easeInOut', delay: 0.15 }}
              className="absolute -right-14 top-2"
              style={{ color: state.accentHex }}
            >
              <Sparkles className="w-7 h-7" />
            </motion.div>

            <motion.div
              animate={{ y: [0, -14, 0], scale: [0.85, 1.25, 0.85], opacity: [0.35, 0.95, 0.35] }}
              transition={{ duration: 0.8, repeat: Infinity, ease: 'easeInOut', delay: 0.25 }}
              className="absolute -left-10 bottom-12 w-3.5 h-3.5 rounded-full"
              style={{ backgroundColor: state.accentHex }}
            />
            <motion.div
              animate={{ y: [0, -16, 0], scale: [0.8, 1.3, 0.8], opacity: [0.35, 0.95, 0.35] }}
              transition={{ duration: 0.85, repeat: Infinity, ease: 'easeInOut', delay: 0.1 }}
              className="absolute -right-9 bottom-16 w-3 h-3 rounded-full"
              style={{ backgroundColor: state.secondaryHex }}
            />

            {/* The cute 3D robot dancing dead-center */}
            <div className="relative z-10">
              <RobotMascot
                variant={state.variant}
                accentHex={state.accentHex}
                secondaryHex={state.secondaryHex}
                size={196}
                mode="dance"
              />
            </div>

            {/* Pulsing dance-floor shadow pad directly beneath the robot */}
            <motion.div
              animate={{ scaleX: [1.15, 0.72, 1.15], opacity: [0.55, 0.25, 0.55] }}
              transition={{ duration: 0.5, repeat: Infinity, ease: 'easeInOut' }}
              className="mt-2 h-4 w-36 rounded-full blur-sm"
              style={{
                background: `radial-gradient(circle, ${state.accentHex} 0%, rgba(0,0,0,0.4) 75%, transparent 100%)`,
              }}
            />
          </div>

          {/* Label + smooth 2-second progress bar */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, delay: 0.05 }}
            className="relative z-10 text-center mt-6 w-full max-w-sm"
          >
            <p className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
              {state.label}
            </p>
            <p className="text-sm text-slate-400 mt-1">{state.subtitle}</p>

            <div className="mt-5 h-1.5 w-full rounded-full bg-slate-800/90 overflow-hidden">
              <motion.div
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{ duration: 1.95, ease: 'linear' }}
                style={{ transformOrigin: 'left center', backgroundColor: state.accentHex }}
                className="h-full w-full rounded-full"
              />
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
