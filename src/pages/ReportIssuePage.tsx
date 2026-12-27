import { useEffect, useState } from 'react';
import { AlertTriangle, Camera, Cpu, MapPin, Send } from 'lucide-react';
import { saveIncidentToFirestore } from '../lib/firebase';
import { compressImageFile } from '../lib/compressImage';
import {
  CITY_CENTER,
  DEPARTMENTS,
  IMG_FIRE_TRANSFORMER,
  IMG_GARBAGE,
  IMG_ROAD_POTHOLE,
  IMG_STREETLIGHT,
  IMG_WATER_SCHOOL,
} from '../shared/catalog';
import {
  calculateEffortScore,
  calculatePriorityScore,
  getPriorityLevel,
} from '../shared/scoring';
import type {
  DepartmentId,
  Incident,
  NlpIntakeResult,
  SafeUser,
} from '../shared/types';
import { CityMap } from '../components/CityMap';
import { RobotMascot } from '../components/RobotMascot';

interface ReportIssuePageProps {
  initialDeptId?: DepartmentId;
  user: SafeUser | null;
  token: string | null;
  onOpenAuth: () => void;
  onSubmitted: () => Promise<void>;
  onCreated?: (incident: Incident) => void;
  onOpenDepartment?: (deptId: DepartmentId) => void;
}

const SAMPLE_PHOTOS = [
  { label: 'Water Leak', url: IMG_WATER_SCHOOL },
  { label: 'Pothole', url: IMG_ROAD_POTHOLE },
  { label: 'Streetlight', url: IMG_STREETLIGHT },
  { label: 'Garbage', url: IMG_GARBAGE },
  { label: 'Sparking Box', url: IMG_FIRE_TRANSFORMER },
];

function suggestDepartmentFromText(text: string): DepartmentId | null {
  const q = text.toLowerCase();
  if (/(fire|smoke|aag|cylinder|gas leak|blast|burn|flame|short circuit)/.test(q)) return 'fire';
  if (/(electricity|power|bijli|wire|cable|transformer|streetlight|street light|voltage|current|pole|light)/.test(q)) return 'electricity';
  if (/(pothole|road|sadak|footpath|divider|traffic signal|signal|bridge|manhole|flyover|gadda)/.test(q)) return 'roads';
  if (/(garbage|trash|waste|kachra|dump|drain|sewage|toilet|sanitation|cleaning|safai|naali)/.test(q)) return 'sanitation';
  if (/(dengue|hospital|clinic|medicine|doctor|fever|ambulance|health|malaria|food poison)/.test(q)) return 'health';
  if (/(police|theft|crime|fight|harass|accident|rash driv|cctv|robbery|noise|dj|chori|unsafe)/.test(q)) return 'police';
  if (/(pollution|aqi|pm2|dust|plastic burn|tree|branch|noise pollution|environment|smog)/.test(q)) return 'environment';
  if (/(dog|stray|cattle|cow|animal|puppy|monkey|bite|janwar|injured bird)/.test(q)) return 'animal_welfare';
  if (/(water|paani|pipe|leak|tap|supply|tank|contamination|drinking)/.test(q)) return 'water';
  return null;
}

export function ReportIssuePage({
  initialDeptId,
  user,
  token,
  onOpenAuth,
  onSubmitted,
  onCreated,
  onOpenDepartment,
}: ReportIssuePageProps) {
  const [description, setDescription] = useState(
    'School gate ke paas bada water pipe phat gaya hai, saaf paani sadak par beh raha hai aur bacchon ko chalne mein dikkat ho rahi hai.',
  );
  const [title, setTitle] = useState('');
  const [address, setAddress] = useState(user?.defaultAddress || 'Govt. School Gate 2, Riverside');
  const [departmentId, setDepartmentId] = useState<DepartmentId>(initialDeptId || 'water');
  const [deptManuallyChosen, setDeptManuallyChosen] = useState(Boolean(initialDeptId));
  const [photoUrl, setPhotoUrl] = useState<string>(IMG_WATER_SCHOOL);
  const [coords, setCoords] = useState<{ lat: number; lng: number; mapX: number; mapY: number }>({
    lat: CITY_CENTER.lat + 0.007,
    lng: CITY_CENTER.lng - 0.004,
    mapX: 38,
    mapY: 36,
  });

  const [analysis, setAnalysis] = useState<NlpIntakeResult | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [successCode, setSuccessCode] = useState('');
  const [successDeptId, setSuccessDeptId] = useState<DepartmentId>('water');

  useEffect(() => {
    if (initialDeptId) {
      setDepartmentId(initialDeptId);
      setDeptManuallyChosen(true);
    }
  }, [initialDeptId]);

  const suggestedDept = suggestDepartmentFromText(`${title} ${description}`);
  useEffect(() => {
    if (!deptManuallyChosen && !analysis && suggestedDept && suggestedDept !== departmentId) {
      setDepartmentId(suggestedDept);
    }
  }, [suggestedDept, deptManuallyChosen, analysis, departmentId]);

  const handlePhotoUpload = async (file: File) => {
    setError('');
    try {
      const compressed = await compressImageFile(file);
      setPhotoUrl(compressed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not process the selected photo.');
    }
  };

  const runNlpAnalysis = async () => {
    setError('');
    setAnalyzing(true);
    try {
      const res = await fetch('/api/ai/intake', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          description,
          address,
          hasPhoto: Boolean(photoUrl),
        }),
      });
      const text = await res.text();
      let data: { analysis?: NlpIntakeResult; error?: string } = {};
      try {
        data = JSON.parse(text);
      } catch {
        throw new Error('Could not read analysis response. Please try again.');
      }
      if (!res.ok || !data.analysis) throw new Error(data.error || 'NLP intake failed.');
      const a = data.analysis;
      setAnalysis(a);
      setTitle(a.normalizedTitle);
      setDepartmentId(a.departmentId);
      setDeptManuallyChosen(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to analyze complaint.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !user) {
      onOpenAuth();
      return;
    }
    setError('');
    setSuccessCode('');
    setSubmitting(true);
    try {
      const finalTitle = title.trim() || analysis?.normalizedTitle || description.slice(0, 68);
      const res = await fetch('/api/incidents', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          title: finalTitle,
          description,
          originalLanguage: analysis?.detectedLanguage || 'English',
          translatedSummary: analysis?.translatedSummary,
          departmentId,
          secondaryDepartments: analysis?.secondaryDepartments || [],
          address,
          lat: coords.lat,
          lng: coords.lng,
          mapX: coords.mapX,
          mapY: coords.mapY,
          photoUrl,
          lifeThreatening: analysis?.lifeThreatening || false,
          requiresHumanApproval: analysis?.requiresHumanApproval || false,
          humanApprovalReason: analysis?.humanApprovalReason,
          priorityFactors: analysis?.priorityFactors,
          effortFactors: analysis?.effortFactors,
        }),
      });
      if (res.status === 401) {
        onOpenAuth();
        throw new Error('Your session expired. Please sign in again to submit your report.');
      }
      const rawText = await res.text();
      let data: { incident?: Incident; error?: string } = {};
      try {
        data = JSON.parse(rawText);
      } catch {
        throw new Error(
          res.status === 413
            ? 'Attached photo is too large. Please pick a smaller image.'
            : 'Server returned an unexpected response. Please try again.',
        );
      }
      if (!res.ok || !data.incident) throw new Error(data.error || 'Could not submit report.');
      setSuccessCode(data.incident.ticketCode);
      setSuccessDeptId(data.incident.departmentId);
      if (onCreated) onCreated(data.incident);
      saveIncidentToFirestore(data.incident).catch((err) => {
        console.warn('Firestore incident sync skipped:', err);
      });
      await onSubmitted();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Submission failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const activeDeptInfo = DEPARTMENTS.find((d) => d.id === departmentId) || DEPARTMENTS[0];

  const activePriority = analysis ? calculatePriorityScore(analysis.priorityFactors) : 74.5;
  const activeEffort = analysis ? calculateEffortScore(analysis.effortFactors) : 57.5;
  const activeLevel = getPriorityLevel(activePriority);

  return (
    <div className="space-y-8 pb-16">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-amber-400">Multilingual NLP Complaint Intake</p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-white mt-1">
            Report a civic problem
          </h1>
          <p className="text-sm text-slate-400 mt-1 max-w-2xl">
            Write in English, Hindi, Hinglish, or regional language. IntakeBot translates, routes to the right department, checks life-threat bypass, and calculates Priority & Effort scores automatically.
          </p>
        </div>
        <RobotMascot variant="intake" accentHex="#0ea5e9" secondaryHex="#7dd3fc" size={82} mode={analyzing ? 'jump' : 'wave'} />
      </div>

      {error && (
        <div className="rounded-xl border border-red-700/70 bg-red-950/60 px-4 py-3 text-sm text-red-200">
          {error}
        </div>
      )}
      {successCode && (
        <div className="rounded-xl border border-emerald-700/70 bg-emerald-950/60 px-4 py-3 text-sm text-emerald-200 flex flex-wrap items-center justify-between gap-3">
          <span>
            Ticket <strong className="font-mono">{successCode}</strong> created and routed to{' '}
            <strong>{DEPARTMENTS.find((d) => d.id === successDeptId)?.name || successDeptId}</strong>!
          </span>
          {onOpenDepartment && (
            <button
              type="button"
              onClick={() => onOpenDepartment(successDeptId)}
              className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold whitespace-nowrap transition-colors"
            >
              View in Department
            </button>
          )}
        </div>
      )}

      <form onSubmit={handleSubmit} className="grid lg:grid-cols-12 gap-8 items-start">
        {/* Left: Form & NLP Trigger */}
        <div className="lg:col-span-6 space-y-5 rounded-2xl border border-slate-800 bg-[#0b1220] p-6">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Describe the problem (English, Hindi, Hinglish, or local language)
            </label>
            <textarea
              required
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-amber-500"
            />
            <div className="flex flex-wrap items-center justify-between gap-2 mt-2.5">
              <button
                type="button"
                disabled={analyzing}
                onClick={runNlpAnalysis}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold transition-colors disabled:opacity-50"
              >
                <Cpu className="w-3.5 h-3.5" />
                {analyzing ? 'Analyzing with NLP...' : 'Run NLP Understanding & Auto-Score'}
              </button>
              <span className="text-[11px] text-slate-500">Powered by IntakeBot</span>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Short Title</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Auto-filled by NLP or type title"
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Department Routing</label>
              <select
                value={departmentId}
                onChange={(e) => {
                  setDepartmentId(e.target.value as DepartmentId);
                  setDeptManuallyChosen(true);
                }}
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white"
              >
                {DEPARTMENTS.map((d) => (
                  <option key={d.id} value={d.id}>{d.name} ({d.robotName})</option>
                ))}
              </select>
            </div>
          </div>

          {suggestedDept && suggestedDept !== departmentId && (
            <div className="rounded-lg border border-sky-700/60 bg-sky-950/40 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-sky-200">
              <span>
                This looks like a <strong>{DEPARTMENTS.find((d) => d.id === suggestedDept)?.name}</strong> issue.
              </span>
              <button
                type="button"
                onClick={() => {
                  setDepartmentId(suggestedDept);
                  setDeptManuallyChosen(true);
                }}
                className="px-2.5 py-1 rounded-md bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold whitespace-nowrap"
              >
                Route to {DEPARTMENTS.find((d) => d.id === suggestedDept)?.shortName}
              </button>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">Landmark / Street Address</label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white"
            />
          </div>

          {/* Photo upload + quick sample selector */}
          <div className="space-y-2.5">
            <label className="block text-xs font-medium text-slate-300">Evidence Photo</label>
            <div className="flex flex-wrap items-center gap-2">
              <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-700 bg-slate-900 text-xs text-slate-200 hover:bg-slate-800">
                <Camera className="w-3.5 h-3.5" /> Upload Photo
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handlePhotoUpload(f);
                  }}
                />
              </label>
              {SAMPLE_PHOTOS.map((sp) => (
                <button
                  key={sp.label}
                  type="button"
                  onClick={() => setPhotoUrl(sp.url)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] border transition-colors ${
                    photoUrl === sp.url
                      ? 'border-amber-500 bg-amber-500/15 text-amber-300'
                      : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-white'
                  }`}
                >
                  {sp.label}
                </button>
              ))}
            </div>
            {photoUrl && (
              <img
                src={photoUrl}
                alt="Complaint preview"
                referrerPolicy="no-referrer"
                className="h-44 w-full object-cover rounded-xl border border-slate-800"
              />
            )}
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm transition-colors disabled:opacity-50"
          >
            <Send className="w-4 h-4" />
            {user
              ? submitting
                ? `Submitting to ${activeDeptInfo.shortName}...`
                : `Submit Ticket to ${activeDeptInfo.name}`
              : 'Sign In to Submit Ticket'}
          </button>
        </div>

        {/* Right: Pin Map + Live NLP Analysis Card */}
        <div className="lg:col-span-6 space-y-6">
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span className="inline-flex items-center gap-1.5"><MapPin className="w-3.5 h-3.5 text-sky-400" /> Pin exact incident coordinates</span>
              <span className="font-mono tabular-nums">{coords.lat}, {coords.lng}</span>
            </div>
            <CityMap
              incidents={[]}
              pickLocationMode
              pickedCoords={coords}
              onPickLocation={setCoords}
              heightClass="h-[300px]"
            />
          </div>

          {/* NLP Result & Scoring Preview */}
          <div className="rounded-2xl border border-slate-800 bg-[#0b1220] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-white">
                {analysis ? 'Live NLP Analysis & Scores' : 'Scoring Formula Preview'}
              </h2>
              <span className="text-xs font-mono text-amber-400">
                {analysis?.detectedLanguage || 'Click Run NLP'}
              </span>
            </div>

            {analysis?.lifeThreatening && (
              <div className="rounded-xl border border-red-700 bg-red-950/60 p-3 flex items-start gap-2 text-xs text-red-100">
                <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                <span>
                  <strong>Emergency Bypass Triggered:</strong> This threat skips the automated queue and alerts a human operator immediately.
                </span>
              </div>
            )}

            {analysis && (
              <div className="space-y-2 text-xs text-slate-300">
                <p><strong className="text-white">Normalized summary:</strong> {analysis.translatedSummary}</p>
                <p><strong className="text-white">Sentiment:</strong> {analysis.sentiment} · <strong className="text-white">Vulnerable place:</strong> {analysis.vulnerablePlaceDetected ? 'Detected' : 'None flagged'}</p>
                <p className="text-slate-400">{analysis.reasoning}</p>
              </div>
            )}

            <div className="grid grid-cols-2 gap-4 pt-3 border-t border-slate-800 tabular-nums">
              <div>
                <div className="text-xs text-slate-400">Priority Score</div>
                <div className="font-mono text-3xl font-bold text-amber-400">{activePriority.toFixed(1)}</div>
                <div className="text-[11px] text-slate-500">{activeLevel} urgency tier</div>
              </div>
              <div className="border-l border-slate-800 pl-4">
                <div className="text-xs text-slate-400">Effort Score</div>
                <div className="font-mono text-3xl font-bold text-sky-400">{activeEffort.toFixed(1)}</div>
                <div className="text-[11px] text-slate-500">Resource difficulty only</div>
              </div>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
