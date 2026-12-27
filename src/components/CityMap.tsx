import { useMemo, useState } from 'react';
import { Crosshair, Flame, MapPin, Navigation } from 'lucide-react';
import {
  CITY_CENTER,
  FIRE_HYDRANTS,
  FIRE_STATIONS,
} from '../shared/catalog';
import { haversineKm } from '../shared/scoring';
import type { Incident } from '../shared/types';

interface CityMapProps {
  incidents: Incident[];
  selectedIncidentId?: string;
  onSelectIncident?: (inc: Incident) => void;
  fireMode?: boolean;
  pickLocationMode?: boolean;
  pickedCoords?: { lat: number; lng: number; mapX: number; mapY: number } | null;
  onPickLocation?: (coords: { lat: number; lng: number; mapX: number; mapY: number }) => void;
  heightClass?: string;
}

export function CityMap({
  incidents,
  selectedIncidentId,
  onSelectIncident,
  fireMode = false,
  pickLocationMode = false,
  pickedCoords,
  onPickLocation,
  heightClass = 'h-[440px]',
}: CityMapProps) {
  const [userPin, setUserPin] = useState<{ lat: number; lng: number; mapX: number; mapY: number } | null>(null);
  const [geoStatus, setGeoStatus] = useState<string>('');

  const handleLocateMe = () => {
    setGeoStatus('Requesting GPS location...');
    if (!navigator.geolocation) {
      const fallback = { lat: CITY_CENTER.lat + 0.004, lng: CITY_CENTER.lng - 0.006, mapX: 44, mapY: 52 };
      setUserPin(fallback);
      onPickLocation?.(fallback);
      setGeoStatus('GPS unavailable — pinned central city fallback.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(5));
        const lng = Number(pos.coords.longitude.toFixed(5));
        // Map coordinates into the 0–100 viewport cleanly relative to city center
        const mapX = Math.max(12, Math.min(88, 50 + (lng - CITY_CENTER.lng) * 420));
        const mapY = Math.max(14, Math.min(86, 50 - (lat - CITY_CENTER.lat) * 420));
        const coords = { lat, lng, mapX, mapY };
        setUserPin(coords);
        onPickLocation?.(coords);
        setGeoStatus(`Locked GPS: ${lat}, ${lng}`);
      },
      () => {
        const fallback = { lat: 28.6175, lng: 77.2142, mapX: 55, mapY: 44 };
        setUserPin(fallback);
        onPickLocation?.(fallback);
        setGeoStatus('Location permission denied — placed editable pin on map.');
      },
      { timeout: 6000 },
    );
  };

  const handleSvgClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!pickLocationMode && !fireMode) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const mapX = Math.max(6, Math.min(94, ((e.clientX - rect.left) / rect.width) * 100));
    const mapY = Math.max(8, Math.min(92, ((e.clientY - rect.top) / rect.height) * 100));
    const lat = Number((CITY_CENTER.lat + ((50 - mapY) / 420)).toFixed(5));
    const lng = Number((CITY_CENTER.lng + ((mapX - 50) / 420)).toFixed(5));
    const coords = { lat, lng, mapX, mapY };
    setUserPin(coords);
    onPickLocation?.(coords);
    setGeoStatus(`Pinned: ${lat}, ${lng}`);
  };

  const activeUserPin = pickedCoords || userPin;

  const nearestFireRoute = useMemo(() => {
    if (!fireMode) return null;
    const target = activeUserPin || {
      lat: CITY_CENTER.lat + 0.005,
      lng: CITY_CENTER.lng + 0.004,
      mapX: 58,
      mapY: 40,
    };
    let best = FIRE_STATIONS[0];
    let bestDist = Infinity;
    for (const st of FIRE_STATIONS) {
      const dist = haversineKm(target.lat, target.lng, st.lat, st.lng);
      if (dist < bestDist) {
        bestDist = dist;
        best = st;
      }
    }
    const clampedDist = Math.max(0.4, bestDist);
    const etaMin = Math.max(3, Math.round(clampedDist * 2.8));
    return { station: best, target, distKm: clampedDist.toFixed(1), etaMin };
  }, [fireMode, activeUserPin]);

  const pinColor = (inc: Incident) => {
    if (inc.lifeThreatening || inc.priorityLevel === 'Critical') return '#ef4444';
    if (inc.priorityLevel === 'High') return '#f59e0b';
    if (inc.priorityLevel === 'Medium') return '#38bdf8';
    return '#10b981';
  };

  return (
    <div className={`relative w-full overflow-hidden rounded-2xl border border-slate-800 bg-[#080d18] ${heightClass}`}>
      {/* Interactive SVG PostGIS-style city grid map */}
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className={`h-full w-full ${pickLocationMode || fireMode ? 'cursor-crosshair' : ''}`}
        onClick={handleSvgClick}
        aria-label="Interactive NagarSetu City Map"
      >
        <defs>
          <pattern id="cityGrid" width="8" height="8" patternUnits="userSpaceOnUse">
            <path d="M 8 0 L 0 0 0 8" fill="none" stroke="rgba(148,163,184,0.08)" strokeWidth="0.25" />
          </pattern>
          <linearGradient id="riverGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="rgba(14,165,233,0.18)" />
            <stop offset="100%" stopColor="rgba(2,132,199,0.07)" />
          </linearGradient>
        </defs>

        <rect width="100" height="100" fill="url(#cityGrid)" />

        {/* City sector polygons */}
        <polygon points="10,12 46,10 48,46 12,48" fill="rgba(30,41,59,0.28)" stroke="rgba(100,116,139,0.22)" strokeWidth="0.3" />
        <polygon points="48,10 88,12 86,44 50,46" fill="rgba(30,41,59,0.22)" stroke="rgba(100,116,139,0.22)" strokeWidth="0.3" />
        <polygon points="12,50 48,48 44,88 10,86" fill="rgba(30,41,59,0.24)" stroke="rgba(100,116,139,0.22)" strokeWidth="0.3" />
        <polygon points="50,48 88,46 90,88 46,88" fill="rgba(30,41,59,0.2)" stroke="rgba(100,116,139,0.22)" strokeWidth="0.3" />

        {/* River corridor */}
        <path
          d="M 0 74 Q 24 62 46 70 T 100 58 L 100 66 Q 74 74 48 78 T 0 84 Z"
          fill="url(#riverGrad)"
        />

        {/* Arterial road network */}
        <path d="M 0 46 Q 48 44 100 48" stroke="rgba(148,163,184,0.26)" strokeWidth="0.8" fill="none" />
        <path d="M 48 0 Q 50 48 46 100" stroke="rgba(148,163,184,0.26)" strokeWidth="0.8" fill="none" />
        <path d="M 14 0 L 86 100" stroke="rgba(148,163,184,0.12)" strokeWidth="0.45" fill="none" />
        <path d="M 88 0 L 14 100" stroke="rgba(148,163,184,0.12)" strokeWidth="0.45" fill="none" />

        {/* Fire route vector from nearest station to user location */}
        {fireMode && nearestFireRoute && (
          <g>
            <line
              x1={nearestFireRoute.station.mapX}
              y1={nearestFireRoute.station.mapY}
              x2={nearestFireRoute.target.mapX}
              y2={nearestFireRoute.target.mapY}
              stroke="#ef4444"
              strokeWidth="0.85"
              strokeDasharray="1.8 1.2"
            />
            <circle
              cx={nearestFireRoute.target.mapX}
              cy={nearestFireRoute.target.mapY}
              r="3.8"
              fill="rgba(239,68,68,0.16)"
              stroke="#ef4444"
              strokeWidth="0.35"
            />
          </g>
        )}

        {/* Zone Labels */}
        <text x="15" y="18" fill="rgba(148,163,184,0.55)" fontSize="2.3" fontFamily="JetBrains Mono">Riverside</text>
        <text x="70" y="18" fill="rgba(148,163,184,0.55)" fontSize="2.3" fontFamily="JetBrains Mono">Old Market</text>
        <text x="15" y="83" fill="rgba(148,163,184,0.55)" fontSize="2.3" fontFamily="JetBrains Mono">Central Civic</text>
        <text x="69" y="83" fill="rgba(148,163,184,0.55)" fontSize="2.3" fontFamily="JetBrains Mono">Tech Corridor</text>
      </svg>

      {/* HTML overlay markers (crisp non-stretched circles & labels) */}
      <div className="pointer-events-none absolute inset-0">
        {/* Fire stations & hydrants */}
        {fireMode &&
          FIRE_STATIONS.map((st) => (
            <div
              key={st.id}
              style={{ left: `${st.mapX}%`, top: `${st.mapY}%` }}
              className="pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 group"
            >
              <div className="w-8 h-8 rounded-lg bg-red-600/95 border border-red-200/80 flex items-center justify-center shadow-lg">
                <Flame className="w-4 h-4 text-white" />
              </div>
              <div className="opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity absolute bottom-full mb-1.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-[11px] text-white shadow-xl z-20">
                <div className="font-semibold">{st.name}</div>
                <div className="text-slate-400 tabular-nums">
                  Trucks: {st.trucksReady}/{st.trucksTotal} · Crews: {st.crewsReady}
                </div>
              </div>
            </div>
          ))}

        {fireMode &&
          FIRE_HYDRANTS.map((h) => (
            <div
              key={h.id}
              style={{ left: `${h.mapX}%`, top: `${h.mapY}%` }}
              className="pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 group"
            >
              <div
                className="w-4 h-4 rounded-full border-2 border-slate-950 shadow-md"
                style={{
                  backgroundColor:
                    h.status === 'Active' ? '#38bdf8' : h.status === 'Low Pressure' ? '#f59e0b' : '#ef4444',
                }}
              />
              <div className="opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity absolute bottom-full mb-1 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-slate-950 border border-slate-700 px-2 py-1 text-[10px] text-white z-20 tabular-nums">
                {h.label} · {h.pressurePsi} PSI ({h.status})
              </div>
            </div>
          ))}

        {/* Incident Pins */}
        {incidents.map((inc) => {
          const isSelected = inc.id === selectedIncidentId;
          const color = pinColor(inc);
          return (
            <button
              key={inc.id}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSelectIncident?.(inc);
              }}
              style={{ left: `${inc.mapX}%`, top: `${inc.mapY}%` }}
              className="pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 group focus:outline-none z-10"
              aria-label={`Incident ${inc.ticketCode}: ${inc.title}`}
            >
              <span
                className={`flex items-center justify-center rounded-full border-2 transition-transform duration-150 ${
                  isSelected ? 'w-7 h-7 scale-115 border-white shadow-xl' : 'w-5 h-5 border-slate-950 hover:scale-125'
                }`}
                style={{ backgroundColor: color }}
              >
                <span className="text-[9px] font-mono font-bold text-slate-950">
                  {Math.round(inc.priorityScore)}
                </span>
              </span>
              <div className="opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity absolute bottom-full mb-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-left text-[11px] text-white shadow-2xl z-30">
                <div className="font-mono text-[10px] text-slate-400">
                  {inc.ticketCode} · Priority {inc.priorityScore}
                </div>
                <div className="font-medium max-w-[200px] truncate">{inc.title}</div>
              </div>
            </button>
          );
        })}

        {/* User / Picked GPS Marker */}
        {activeUserPin && (
          <div
            style={{ left: `${activeUserPin.mapX}%`, top: `${activeUserPin.mapY}%` }}
            className="absolute -translate-x-1/2 -translate-y-full z-20"
          >
            <div className="flex flex-col items-center">
              <span className="px-2 py-0.5 mb-0.5 rounded bg-sky-500 text-[10px] font-semibold text-slate-950 whitespace-nowrap shadow">
                {fireMode ? 'Your Location' : 'Pinned Site'}
              </span>
              <MapPin className="w-6 h-6 text-sky-400 fill-sky-400/30" />
            </div>
          </div>
        )}
      </div>

      {/* Top Controls Bar */}
      <div className="absolute top-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <div className="pointer-events-auto bg-[#0b1220]/92 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-slate-300">
          {fireMode
            ? 'Click map or use GPS to route nearest fire tender'
            : pickLocationMode
              ? 'Click anywhere on map to pin issue location'
              : 'City Incident Map · Numbers show Priority (0–100)'}
        </div>

        {(fireMode || pickLocationMode) && (
          <button
            type="button"
            onClick={handleLocateMe}
            className="pointer-events-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-500 text-slate-950 text-xs font-semibold hover:bg-sky-400 transition-colors whitespace-nowrap"
          >
            <Crosshair className="w-3.5 h-3.5" />
            Locate Me (GPS)
          </button>
        )}
      </div>

      {/* Bottom Legend / Nearest Fire Route summary */}
      <div className="absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <div className="bg-[#0b1220]/92 border border-slate-800 rounded-lg px-3 py-1.5 flex flex-wrap items-center gap-3 text-[11px] text-slate-300">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-red-500" /> Critical / Life-Threat
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500" /> High (50–74)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-sky-400" /> Medium (25–49)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> Low
          </span>
        </div>

        {fireMode && nearestFireRoute && (
          <div className="bg-red-950/95 border border-red-700/70 rounded-lg px-3 py-1.5 flex items-center gap-2 text-xs text-red-100 tabular-nums">
            <Navigation className="w-3.5 h-3.5 text-red-400" />
            <span>
              Nearest: <strong>{nearestFireRoute.station.name}</strong> · {nearestFireRoute.distKm} km · ETA ~{nearestFireRoute.etaMin} min
            </span>
          </div>
        )}

        {!fireMode && geoStatus && (
          <div className="bg-[#0b1220]/92 border border-slate-700 rounded-lg px-3 py-1.5 text-[11px] text-sky-300 tabular-nums">
            {geoStatus}
          </div>
        )}
      </div>
    </div>
  );
}
