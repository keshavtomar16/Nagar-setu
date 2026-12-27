import { useState } from 'react';
import { Ambulance, ArrowLeft, Camera, Crosshair, Flame, Send } from 'lucide-react';
import { CITY_CENTER } from '../shared/catalog';
import { compressImageFile } from '../lib/compressImage';
import { RobotMascot } from '../components/RobotMascot';
import { GovtHelplinesSection } from '../components/GovtHelplinesSection';

import type { Incident } from '../shared/types';

interface EmergencyReportPageProps {
  onBack: () => void;
  onSubmitted: () => Promise<void>;
  onCreated?: (incident: Incident) => void;
}

export function EmergencyReportPage({ onBack, onSubmitted, onCreated }: EmergencyReportPageProps) {
  const [emergencyType, setEmergencyType] = useState<'fire' | 'accident'>('fire');
  const [description, setDescription] = useState('');
  const [address, setAddress] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [coords, setCoords] = useState<{ lat: number; lng: number }>({
    lat: CITY_CENTER.lat,
    lng: CITY_CENTER.lng,
  });
  const [geoMsg, setGeoMsg] = useState('Click "Use My GPS" so responders reach you faster.');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [ticketCode, setTicketCode] = useState('');

  const handleGps = () => {
    setGeoMsg('Locking live GPS...');
    if (!navigator.geolocation) {
      setGeoMsg('GPS unavailable — please type nearest landmark.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(5));
        const lng = Number(pos.coords.longitude.toFixed(5));
        setCoords({ lat, lng });
        setGeoMsg(`GPS locked: ${lat}, ${lng}`);
      },
      () => {
        setGeoMsg('Location permission denied — type nearest landmark or road name.');
      },
      { timeout: 6000 },
    );
  };

  const handlePhoto = async (file: File) => {
    setError('');
    try {
      const compressed = await compressImageFile(file);
      setPhotoUrl(compressed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not process the selected photo.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await fetch('/api/incidents/emergency', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          emergencyType,
          description,
          address: address || `GPS ${coords.lat}, ${coords.lng}`,
          contactName,
          contactPhone,
          lat: coords.lat,
          lng: coords.lng,
          mapX: 52,
          mapY: 44,
          photoUrl,
        }),
      });
      const rawText = await res.text();
      let data: { incident?: Incident; error?: string } = {};
      try {
        data = JSON.parse(rawText);
      } catch {
        throw new Error(
          res.status === 413
            ? 'Attached photo is too large. Please try a smaller photo.'
            : 'Could not reach emergency dispatch. Please call 112/101 directly.',
        );
      }
      if (!res.ok || !data.incident) throw new Error(data.error || 'Could not dispatch emergency alert.');
      setTicketCode(data.incident.ticketCode);
      if (onCreated) onCreated(data.incident);
      setDescription('');
      await onSubmitted();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Emergency alert failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-8 pb-16">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-sm text-slate-400 hover:text-white transition-colors"
      >
        <ArrowLeft className="w-4 h-4" /> Back to Home
      </button>

      <div className="rounded-3xl border border-red-800/70 bg-[#120b12] p-6 md:p-9 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-red-400">
              No Sign-In Required · Fire & Accident Only
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-bold text-white">
              Emergency Rapid Dispatch
            </h1>
            <p className="text-sm text-slate-300 max-w-lg">
              For active <strong>Fire</strong> or <strong>Road/Medical Accidents</strong> only. Skips AI scoring and alerts human operators directly. Call <strong>101</strong> (Fire) or <strong>112</strong> (Emergency) simultaneously if safe.
            </p>
          </div>
          <RobotMascot
            variant={emergencyType === 'fire' ? 'fire' : 'health'}
            accentHex={emergencyType === 'fire' ? '#ef4444' : '#14b8a6'}
            secondaryHex="#fde047"
            size={98}
            mode="jump"
          />
        </div>

        {error && (
          <div className="rounded-xl border border-red-700 bg-red-950/70 px-4 py-3 text-xs text-red-100">
            {error}
          </div>
        )}

        {ticketCode && (
          <div className="rounded-xl border border-emerald-700 bg-emerald-950/70 px-4 py-4 text-sm text-emerald-100 space-y-1">
            <div className="font-semibold">
              Emergency Alert <span className="font-mono">{ticketCode}</span> sent straight to human operators!
            </div>
            <p className="text-xs text-emerald-200/90">
              Routed live to{' '}
              <strong>
                {emergencyType === 'fire'
                  ? 'Fire & Emergency (co-alerted: Health & Police)'
                  : 'Police & Public Safety (co-alerted: Health & Fire)'}
              </strong>{' '}
              department portals.
            </p>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Strictly Fire or Accident selector */}
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setEmergencyType('fire')}
              className={`flex items-center justify-center gap-2.5 py-4 rounded-xl border text-sm font-semibold transition-colors ${
                emergencyType === 'fire'
                  ? 'border-red-500 bg-red-600 text-white'
                  : 'border-slate-700 bg-slate-900/80 text-slate-300 hover:border-red-500/60'
              }`}
            >
              <Flame className="w-5 h-5" /> Fire / Smoke / Gas
            </button>
            <button
              type="button"
              onClick={() => setEmergencyType('accident')}
              className={`flex items-center justify-center gap-2.5 py-4 rounded-xl border text-sm font-semibold transition-colors ${
                emergencyType === 'accident'
                  ? 'border-amber-500 bg-amber-500 text-slate-950'
                  : 'border-slate-700 bg-slate-900/80 text-slate-300 hover:border-amber-500/60'
              }`}
            >
              <Ambulance className="w-5 h-5" /> Serious Accident
            </button>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-200 mb-1.5">
              What is happening right now?
            </label>
            <textarea
              required
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={
                emergencyType === 'fire'
                  ? 'e.g., Shop roof fire with thick black smoke near Old Market Gate...'
                  : 'e.g., Two-vehicle collision near Flyover ramp, injured person needs ambulance...'
              }
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-red-500"
            />
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-200 mb-1.5">Nearest Landmark / Address</label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Building name, intersection, gate..."
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2.5 text-sm text-white"
              />
            </div>
            <div className="flex flex-col justify-end gap-1.5">
              <button
                type="button"
                onClick={handleGps}
                className="inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold transition-colors"
              >
                <Crosshair className="w-4 h-4" /> Use My GPS Location
              </button>
              <span className="text-[11px] text-slate-400 tabular-nums">{geoMsg}</span>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Your Name (optional)</label>
              <input
                type="text"
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                placeholder="Optional"
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Callback Phone (optional)</label>
              <input
                type="tel"
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                placeholder="Optional for responder call"
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="cursor-pointer inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-700 bg-slate-900 text-xs text-slate-200 hover:bg-slate-800">
              <Camera className="w-3.5 h-3.5" /> Attach Photo (optional)
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handlePhoto(f);
                }}
              />
            </label>
            {photoUrl && (
              <span className="text-xs text-emerald-400">Photo attached for responders</span>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 py-3.5 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold text-sm transition-colors disabled:opacity-50"
          >
            <Send className="w-4 h-4" />
            {submitting ? 'Dispatching Alert...' : `Send Immediate ${emergencyType === 'fire' ? 'FIRE' : 'ACCIDENT'} Alert`}
          </button>
        </form>
      </div>

      <GovtHelplinesSection />
    </div>
  );
}
