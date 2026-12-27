import { useMemo, useState } from 'react';
import { PhoneCall } from 'lucide-react';
import { GOVT_HELPLINES, type GovtHelplineItem } from '../shared/catalog';

interface GovtHelplinesSectionProps {
  compact?: boolean;
}

const CATEGORIES: Array<{ key: 'all' | GovtHelplineItem['category']; label: string }> = [
  { key: 'all', label: 'All (18)' },
  { key: 'emergency', label: 'Emergency' },
  { key: 'safety', label: 'Women, Cyber & Safety' },
  { key: 'health', label: 'Ambulance & Health' },
  { key: 'civic', label: 'Civic Services' },
];

export function GovtHelplinesSection({ compact = false }: GovtHelplinesSectionProps) {
  const [filter, setFilter] = useState<'all' | GovtHelplineItem['category']>('all');

  const items = useMemo(() => {
    if (filter === 'all') return GOVT_HELPLINES;
    return GOVT_HELPLINES.filter((h) => h.category === filter);
  }, [filter]);

  return (
    <section
      id="govt-helplines"
      className="rounded-2xl border border-slate-800 bg-[#0b1220] p-6 space-y-5"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-amber-400">Official 24x7 Directory</p>
          <h2 className={`font-display font-bold text-white mt-0.5 ${compact ? 'text-xl sm:text-2xl' : 'text-2xl sm:text-3xl'}`}>
            Government Emergency Helplines
          </h2>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">
            Tap any number to call directly — Fire, Women Safety, Cyber Fraud, Ambulance, Police, Disaster & Civic lines.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-900 border border-slate-800">
          {CATEGORIES.map((c) => (
            <button
              key={c.key}
              type="button"
              onClick={() => setFilter(c.key)}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap transition-colors ${
                filter === c.key
                  ? 'bg-amber-500 text-slate-950 font-semibold'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {items.map((h) => (
          <a
            key={h.id}
            href={`tel:${h.number}`}
            className="group rounded-xl border border-slate-800 bg-[#0e1628] hover:border-slate-600 p-4 flex items-center justify-between gap-3 transition-colors"
          >
            <div className="min-w-0 space-y-0.5">
              <div className="flex items-center gap-2">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: h.accentHex }}
                />
                <span className="text-sm font-semibold text-white truncate">{h.label}</span>
              </div>
              <p className="text-[11px] text-slate-400 truncate">{h.note}</p>
            </div>

            <div className="text-right shrink-0 tabular-nums">
              <div
                className="font-mono text-lg font-bold leading-none flex items-center justify-end gap-1.5"
                style={{ color: h.accentHex }}
              >
                <PhoneCall className="w-3.5 h-3.5 opacity-80 group-hover:scale-110 transition-transform" />
                {h.number}
              </div>
              {h.secondary && (
                <div className="font-mono text-[10px] text-slate-400 mt-1">
                  Alt: {h.secondary}
                </div>
              )}
            </div>
          </a>
        ))}
      </div>
    </section>
  );
}
