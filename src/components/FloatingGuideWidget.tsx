import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import { CORE_AGENTS } from '../shared/catalog';
import { RobotMascot } from './RobotMascot';
import { AgentChatPanel } from './AgentChatPanel';

interface FloatingGuideWidgetProps {
  userName?: string;
  token?: string;
  onNavigateSuggestion?: (agentName: string) => void;
}

export function FloatingGuideWidget({
  userName,
  token,
  onNavigateSuggestion,
}: FloatingGuideWidgetProps) {
  const [open, setOpen] = useState(false);
  const guide = CORE_AGENTS.find((a) => a.id === 'site_guide')!;

  return (
    <div className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] right-3 sm:right-5 z-50 flex flex-col items-end">
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 18, scale: 0.96 }}
            transition={{ duration: 0.22 }}
            className="mb-3 w-[min(360px,calc(100vw-24px))] shadow-2xl rounded-2xl overflow-hidden"
          >
            <div className="relative">
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close SetuGuide"
                className="absolute top-3 right-3 z-10 p-1.5 rounded-lg bg-slate-900/90 border border-slate-700 text-slate-300 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
              <AgentChatPanel
                agentId={guide.id}
                agentName={guide.name}
                roleTitle={guide.roleTitle}
                accentHex={guide.accentHex}
                secondaryHex={guide.secondaryHex}
                variant={guide.robotVariant}
                scopeNote={guide.scopeBoundary}
                predefinedQuestions={guide.predefinedQuestions}
                compact
                userName={userName}
                token={token}
                onNavigateSuggestion={(suggested) => {
                  setOpen(false);
                  onNavigateSuggestion?.(suggested);
                }}
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="group flex items-center gap-2.5 rounded-full border border-slate-700 bg-[#0d1526] pl-2 pr-4 py-1.5 shadow-2xl hover:border-sky-400/70 transition-colors"
        aria-label="Open SetuGuide Website Assistant"
      >
        <RobotMascot variant="guide" accentHex="#38bdf8" secondaryHex="#7dd3fc" size={44} mode="wave" />
        <div className="text-left">
          <div className="text-xs font-semibold text-white whitespace-nowrap">SetuGuide</div>
          <div className="text-[10px] text-slate-400 whitespace-nowrap">Guide Robot</div>
        </div>
      </button>
    </div>
  );
}
