import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Camera,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  LogOut,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { DEPARTMENTS } from '../shared/catalog';
import { ROLE_LABELS } from '../shared/scoring';
import { compressImageFile } from '../lib/compressImage';
import type {
  Incident,
  ProfileCoverTheme,
  SafeUser,
} from '../shared/types';

interface ProfilePageProps {
  user: SafeUser;
  token: string;
  onUserUpdated: (updated: SafeUser) => void;
  onTokenUpdated: (newToken: string) => void;
  onSignOut: () => void;
  onOpenReport: () => void;
  onOpenDepartment?: (deptId: Incident['departmentId']) => void;
  onSessionExpired: () => void;
}

type ProfileTab = 'info' | 'complaints' | 'security';

const COVER_THEMES: Array<{ id: ProfileCoverTheme; label: string; gradient: string }> = [
  { id: 'ocean', label: 'Ocean Blue', gradient: 'from-[#0284c7] via-[#1d4ed8] to-[#0f172a]' },
  { id: 'indigo', label: 'Midnight Indigo', gradient: 'from-[#1e1b4b] via-[#312e81] to-[#1e1b4b]' },
  { id: 'emerald', label: 'Emerald City', gradient: 'from-[#047857] via-[#10b981] to-[#064e3b]' },
  { id: 'sunset', label: 'Sunset Amber', gradient: 'from-[#9a3412] via-[#ea580c] to-[#f59e0b]' },
  { id: 'violet', label: 'Electric Violet', gradient: 'from-[#1e1b4b] via-[#4f46e5] to-[#7c3aed]' },
  { id: 'slate', label: 'Steel Slate', gradient: 'from-[#1e293b] via-[#475569] to-[#334155]' },
  { id: 'teal', label: 'Cyber Teal', gradient: 'from-[#0f766e] via-[#14b8a6] to-[#115e59]' },
  { id: 'amber', label: 'Warm Copper', gradient: 'from-[#78350f] via-[#d97706] to-[#92400e]' },
];

const LANGUAGES = [
  'English',
  'Hindi',
  'Hinglish',
  'Marathi',
  'Tamil',
  'Telugu',
  'Bengali',
  'Gujarati',
];

function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'NS';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function formatJoinedDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Recent member';
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function statusPillLabel(status: Incident['status']): string {
  switch (status) {
    case 'emergency_bypass':
      return 'Emergency';
    case 'pending_review':
      return 'Pending Review';
    case 'assigned':
      return 'Assigned';
    case 'in_progress':
      return 'In Progress';
    case 'awaiting_verification':
      return 'Awaiting Verification';
    case 'closed':
      return 'Resolved';
    case 'reopened':
      return 'Reopened';
    default:
      return status;
  }
}

export function ProfilePage({
  user,
  token,
  onUserUpdated,
  onTokenUpdated,
  onSignOut,
  onOpenReport,
  onOpenDepartment,
  onSessionExpired,
}: ProfilePageProps) {
  const [tab, setTab] = useState<ProfileTab>('info');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Personal details form state
  const [fullName, setFullName] = useState(user.fullName || '');
  const [displayName, setDisplayName] = useState(user.displayName || user.fullName || '');
  const [username, setUsername] = useState(user.username || '');
  const [ward, setWard] = useState(user.ward || '');
  const [phone, setPhone] = useState(user.phone || '');
  const [preferredLanguage, setPreferredLanguage] = useState(user.preferredLanguage || 'English');
  const [defaultAddress, setDefaultAddress] = useState(user.defaultAddress || '');
  const [bio, setBio] = useState(user.bio || '');
  const [coverTheme, setCoverTheme] = useState<ProfileCoverTheme>(user.coverTheme || 'violet');
  const [avatarUrl, setAvatarUrl] = useState<string | undefined>(user.avatarUrl);

  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Complaints state
  const [complaints, setComplaints] = useState<Incident[]>([]);
  const [stats, setStats] = useState({ total: 0, active: 0, resolved: 0 });
  const [loadingComplaints, setLoadingComplaints] = useState(true);

  // Security & notification state
  const [emailUpdates, setEmailUpdates] = useState(user.notificationPrefs?.emailUpdates ?? true);
  const [resolutionAlerts, setResolutionAlerts] = useState(user.notificationPrefs?.resolutionAlerts ?? true);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [prefsMsg, setPrefsMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [updatingPw, setUpdatingPw] = useState(false);
  const [pwMsg, setPwMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Export & Delete account state
  const [exporting, setExporting] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteErr, setDeleteErr] = useState('');

  // Keep form synced if user object changes externally
  useEffect(() => {
    setFullName(user.fullName || '');
    setDisplayName(user.displayName || user.fullName || '');
    setUsername(user.username || '');
    setWard(user.ward || '');
    setPhone(user.phone || '');
    setPreferredLanguage(user.preferredLanguage || 'English');
    setDefaultAddress(user.defaultAddress || '');
    setBio(user.bio || '');
    setCoverTheme(user.coverTheme || 'violet');
    setAvatarUrl(user.avatarUrl);
    setEmailUpdates(user.notificationPrefs?.emailUpdates ?? true);
    setResolutionAlerts(user.notificationPrefs?.resolutionAlerts ?? true);
  }, [user]);

  const fetchMyComplaints = useCallback(async () => {
    setLoadingComplaints(true);
    try {
      const res = await fetch('/api/auth/my-complaints', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      if (res.status === 401) {
        onSessionExpired();
        return;
      }
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.complaints)) setComplaints(data.complaints);
      if (data.stats) setStats(data.stats);
    } catch {
      // ignore transient network failure
    } finally {
      setLoadingComplaints(false);
    }
  }, [token, onSessionExpired]);

  useEffect(() => {
    fetchMyComplaints();
  }, [fetchMyComplaints]);

  const activeCover = useMemo(
    () => COVER_THEMES.find((t) => t.id === coverTheme) || COVER_THEMES[4],
    [coverTheme],
  );

  const initials = useMemo(
    () => getInitials(displayName || fullName || user.email),
    [displayName, fullName, user.email],
  );

  const saveProfilePatch = async (
    payload: Record<string, unknown>,
    onSuccessMsg: string,
    setBusy: (b: boolean) => void,
    setFeedback: (m: { type: 'ok' | 'err'; text: string } | null) => void,
  ) => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/auth/profile', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      if (res.status === 401) {
        onSessionExpired();
        return;
      }
      const text = await res.text();
      let data: { user?: SafeUser; error?: string } = {};
      try {
        data = JSON.parse(text);
      } catch {
        data = { error: res.status === 413 ? 'Image is too large. Please pick a smaller photo.' : 'Server error while saving profile.' };
      }
      if (!res.ok || !data.user) {
        setFeedback({ type: 'err', text: data.error || 'Could not save changes.' });
        return;
      }
      onUserUpdated(data.user);
      setFeedback({ type: 'ok', text: onSuccessMsg });
    } catch {
      setFeedback({ type: 'err', text: 'Network error while saving changes.' });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveProfilePatch(
      {
        fullName,
        displayName,
        username,
        ward,
        phone,
        preferredLanguage,
        defaultAddress,
        bio,
        coverTheme,
        avatarUrl: avatarUrl || null,
      },
      'Profile saved successfully!',
      setSavingProfile,
      setProfileMsg,
    );
  };

  const handleAvatarSelected = async (file: File) => {
    setProfileMsg(null);
    try {
      const compressed = await compressImageFile(file, 512, 0.8);
      setAvatarUrl(compressed);
      await saveProfilePatch(
        { avatarUrl: compressed },
        'Profile photo updated!',
        setSavingProfile,
        setProfileMsg,
      );
    } catch (err) {
      setProfileMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to upload avatar photo.',
      });
    }
  };

  const handleRemoveAvatar = async () => {
    setAvatarUrl(undefined);
    await saveProfilePatch(
      { avatarUrl: null },
      'Reverted to initials avatar.',
      setSavingProfile,
      setProfileMsg,
    );
  };

  const handleSavePrefs = async () => {
    await saveProfilePatch(
      {
        notificationPrefs: { emailUpdates, resolutionAlerts },
      },
      'Notification preferences saved!',
      setSavingPrefs,
      setPrefsMsg,
    );
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwMsg(null);
    if (!currentPassword || newPassword.length < 8) {
      setPwMsg({ type: 'err', text: 'Enter your current password and a new password (8+ characters).' });
      return;
    }
    setUpdatingPw(true);
    try {
      const res = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      if (res.status === 401 && !res.headers.get('content-type')?.includes('json')) {
        onSessionExpired();
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setPwMsg({ type: 'err', text: data.error || 'Could not update password.' });
        return;
      }
      if (data.token) onTokenUpdated(data.token);
      if (data.user) onUserUpdated(data.user);
      setCurrentPassword('');
      setNewPassword('');
      setPwMsg({ type: 'ok', text: data.message || 'Password updated successfully!' });
    } catch {
      setPwMsg({ type: 'err', text: 'Network error while updating password.' });
    } finally {
      setUpdatingPw(false);
    }
  };

  const handleExportData = async () => {
    setExporting(true);
    try {
      const res = await fetch('/api/auth/export', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) {
        onSessionExpired();
        return;
      }
      if (!res.ok) return;
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `nagarsetu-profile-${user.id}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } finally {
      setExporting(false);
    }
  };

  const handleDeleteAccount = async () => {
    setDeleteErr('');
    if (deleteConfirm.trim().toUpperCase() !== 'DELETE') {
      setDeleteErr('Please type DELETE to confirm permanent account removal.');
      return;
    }
    setDeleting(true);
    try {
      const res = await fetch('/api/auth/account', {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ confirm: deleteConfirm.trim() }),
      });
      if (res.status === 401) {
        onSessionExpired();
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setDeleteErr(data.error || 'Could not delete account.');
        return;
      }
      onSignOut();
    } catch {
      setDeleteErr('Network error while deleting account.');
    } finally {
      setDeleting(false);
    }
  };

  const roleEyebrow = `${ROLE_LABELS[user.role].toUpperCase()} ACCOUNT`;

  return (
    <div className="space-y-7 pb-16 max-w-5xl mx-auto">
      {/* Top Page Heading */}
      <div className="space-y-2 pt-2">
        <p className="text-xs font-semibold tracking-widest text-sky-400 uppercase">{roleEyebrow}</p>
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-white tracking-tight">
          Your NagarSetu Profile
        </h1>
        <p className="text-sm sm:text-base text-slate-400 max-w-xl leading-relaxed">
          Customize your profile and avatar, track your filed complaints, and manage your privacy settings anytime. No government IDs required.
        </p>
      </div>

      {/* Hero Cover Card */}
      <section className="rounded-3xl border border-slate-800 bg-[#0b1220] overflow-hidden shadow-2xl">
        {/* Customizable Gradient Cover Banner */}
        <div className={`h-36 sm:h-44 w-full bg-gradient-to-r ${activeCover.gradient} relative transition-all duration-300`}>
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_80%_20%,rgba(255,255,255,0.16),transparent_45%)]" />
        </div>

        {/* Avatar + Identity + Stats Row */}
        <div className="px-5 sm:px-8 pb-6 -mt-12 sm:-mt-14 relative flex flex-col lg:flex-row lg:items-end justify-between gap-5">
          <div className="flex flex-col sm:flex-row sm:items-end gap-4">
            <div className="relative shrink-0 w-fit">
              <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-full border-4 border-[#0b1220] ring-2 ring-sky-400/70 bg-gradient-to-br from-sky-500 to-blue-600 flex items-center justify-center overflow-hidden shadow-xl">
                {avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt={`${displayName || fullName} avatar`}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="font-display text-3xl sm:text-4xl font-bold text-white select-none">
                    {initials}
                  </span>
                )}
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleAvatarSelected(file);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                aria-label="Upload profile photo"
                title="Change profile photo"
                className="absolute bottom-1 right-1 w-8 h-8 rounded-full bg-blue-600 hover:bg-blue-500 border-2 border-[#0b1220] text-white flex items-center justify-center shadow-lg transition-colors"
              >
                <Camera className="w-3.5 h-3.5" />
              </button>
              {avatarUrl && (
                <button
                  type="button"
                  onClick={handleRemoveAvatar}
                  aria-label="Remove profile photo"
                  title="Reset to initials"
                  className="absolute top-0 right-0 w-6 h-6 rounded-full bg-slate-900/90 hover:bg-red-600 border border-slate-700 text-slate-300 hover:text-white flex items-center justify-center transition-colors"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            <div className="pb-1 space-y-1">
              <h2 className="font-display text-xl sm:text-2xl font-bold text-white">
                {displayName || fullName}
              </h2>
              <p className="text-xs sm:text-sm text-slate-400">
                {user.email} <span className="mx-1.5 text-slate-600">•</span> Joined {formatJoinedDate(user.createdAt)}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="min-w-[82px] rounded-xl border border-slate-700/80 bg-slate-900/80 px-3.5 py-2.5 text-center">
              <div className="font-display text-lg font-bold text-white tabular-nums">{stats.total}</div>
              <div className="text-[11px] text-slate-400 whitespace-nowrap">Total Filed</div>
            </div>
            <div className="min-w-[82px] rounded-xl border border-slate-700/80 bg-slate-900/80 px-3.5 py-2.5 text-center">
              <div className="font-display text-lg font-bold text-white tabular-nums">{stats.active}</div>
              <div className="text-[11px] text-slate-400 whitespace-nowrap">Active</div>
            </div>
            <div className="min-w-[82px] rounded-xl border border-slate-700/80 bg-slate-900/80 px-3.5 py-2.5 text-center">
              <div className="font-display text-lg font-bold text-white tabular-nums">{stats.resolved}</div>
              <div className="text-[11px] text-slate-400 whitespace-nowrap">Resolved</div>
            </div>
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900/80 hover:bg-slate-800 hover:border-slate-500 px-4 py-3 text-xs font-semibold text-slate-200 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      </section>

      {/* Tabs + Register New Complaint Button */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-slate-800 bg-[#0b1220] p-1 w-fit">
          {(
            [
              { id: 'info', label: 'Profile & Info' },
              { id: 'complaints', label: 'My Complaints' },
              { id: 'security', label: 'Security & Privacy' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
                tab === item.id
                  ? 'bg-[#070b14] text-white border border-slate-700 shadow-sm'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onOpenReport}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white transition-colors w-fit"
        >
          <Plus className="w-4 h-4" />
          Register New Complaint
        </button>
      </div>

      {/* TAB 1: Profile & Info */}
      {tab === 'info' && (
        <form
          onSubmit={handleSaveDetails}
          className="rounded-3xl border border-slate-800 bg-[#0b1220] p-6 sm:p-8 space-y-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-lg font-bold text-white">
              Personal Details &amp; Customization
            </h3>
            {profileMsg && (
              <span
                className={`inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1 rounded-full ${
                  profileMsg.type === 'ok'
                    ? 'bg-emerald-950/70 text-emerald-300 border border-emerald-700/60'
                    : 'bg-red-950/70 text-red-300 border border-red-700/60'
                }`}
              >
                {profileMsg.type === 'ok' && <CheckCircle2 className="w-3.5 h-3.5" />}
                {profileMsg.text}
              </span>
            )}
          </div>

          <div className="grid sm:grid-cols-2 gap-5">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-300">Full Name</span>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
                className="w-full rounded-xl border border-slate-800 bg-[#070b14] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-300">Display Name</span>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="How your name appears across NagarSetu"
                className="w-full rounded-xl border border-slate-800 bg-[#070b14] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-300">Username</span>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="e.g., keshav.tomar"
                className="w-full rounded-xl border border-slate-800 bg-[#070b14] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-300">Ward / Area</span>
              <input
                type="text"
                value={ward}
                onChange={(e) => setWard(e.target.value)}
                placeholder="e.g., Ward 12, Riverside"
                className="w-full rounded-xl border border-slate-800 bg-[#070b14] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-300">Phone (Optional &amp; Private)</span>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="w-full rounded-xl border border-slate-800 bg-[#070b14] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-300">Preferred Language</span>
              <select
                value={preferredLanguage}
                onChange={(e) => setPreferredLanguage(e.target.value)}
                className="w-full rounded-xl border border-slate-800 bg-[#070b14] px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-blue-500"
              >
                {LANGUAGES.map((lang) => (
                  <option key={lang} value={lang}>
                    {lang}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-slate-300">
              Default Street Address (auto-fills new complaint location)
            </span>
            <input
              type="text"
              value={defaultAddress}
              onChange={(e) => setDefaultAddress(e.target.value)}
              placeholder="e.g., Block C, Karol Bagh"
              className="w-full rounded-xl border border-slate-800 bg-[#070b14] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
            />
          </label>

          <label className="block space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-300">Short Bio</span>
              <span className="text-xs text-slate-500 tabular-nums">{bio.length} / 160</span>
            </div>
            <textarea
              value={bio}
              onChange={(e) => setBio(e.target.value.slice(0, 160))}
              rows={3}
              maxLength={160}
              placeholder="Tell your neighborhood a little about yourself..."
              className="w-full rounded-xl border border-slate-800 bg-[#070b14] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-blue-500 resize-none"
            />
          </label>

          <div className="space-y-2.5">
            <span className="text-xs font-medium text-slate-300 block">Profile Cover Theme</span>
            <div className="flex flex-wrap items-center gap-2.5">
              {COVER_THEMES.map((theme) => {
                const selected = coverTheme === theme.id;
                return (
                  <button
                    key={theme.id}
                    type="button"
                    onClick={() => setCoverTheme(theme.id)}
                    title={theme.label}
                    aria-label={`Select ${theme.label} cover theme`}
                    className={`w-12 h-8 rounded-lg bg-gradient-to-r ${theme.gradient} transition-all ${
                      selected
                        ? 'ring-2 ring-white ring-offset-2 ring-offset-[#0b1220] scale-105'
                        : 'opacity-80 hover:opacity-100 border border-slate-700/70'
                    }`}
                  />
                );
              })}
            </div>
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={savingProfile}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 px-5 py-2.5 text-sm font-semibold text-white transition-colors"
            >
              {savingProfile ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      )}

      {/* TAB 2: My Complaints */}
      {tab === 'complaints' && (
        <section className="rounded-3xl border border-slate-800 bg-[#0b1220] p-6 sm:p-8 space-y-5">
          <div className="flex items-center justify-between gap-3">
            <h3 className="font-display text-lg font-bold text-white">My Filed Complaints</h3>
            <span className="inline-flex items-center justify-center min-w-[28px] h-7 px-2.5 rounded-full bg-slate-800 text-xs font-semibold text-slate-200 tabular-nums">
              {stats.total}
            </span>
          </div>

          {loadingComplaints ? (
            <p className="text-sm text-slate-400 py-4">Loading your filed complaints...</p>
          ) : complaints.length === 0 ? (
            <div className="py-6 text-sm text-slate-400">
              No complaints linked to your account yet.{' '}
              <button
                type="button"
                onClick={onOpenReport}
                className="text-sky-400 hover:text-sky-300 font-medium inline-flex items-center gap-1"
              >
                Register your first complaint <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {complaints.map((inc) => {
                const dept = DEPARTMENTS.find((d) => d.id === inc.departmentId);
                return (
                  <div
                    key={inc.id}
                    className="rounded-2xl border border-slate-800 bg-[#070b14] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:border-slate-700 transition-colors"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-mono font-semibold text-amber-400">{inc.ticketCode}</span>
                        {dept && (
                          <span
                            className="px-2 py-0.5 rounded-full text-[11px] font-medium border"
                            style={{
                              borderColor: `${dept.accentHex}66`,
                              color: dept.secondaryHex,
                              backgroundColor: `${dept.accentHex}18`,
                            }}
                          >
                            {dept.shortName}
                          </span>
                        )}
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${
                            inc.status === 'closed'
                              ? 'bg-emerald-950/70 text-emerald-300 border border-emerald-700/60'
                              : inc.lifeThreatening
                                ? 'bg-red-950/70 text-red-300 border border-red-700/60'
                                : 'bg-slate-800 text-slate-300 border border-slate-700'
                          }`}
                        >
                          {statusPillLabel(inc.status)}
                        </span>
                      </div>
                      <h4 className="font-medium text-white text-sm truncate">{inc.title}</h4>
                      <p className="text-xs text-slate-400 truncate">
                        {inc.address} · Priority {inc.priorityScore.toFixed(1)}/100 ·{' '}
                        {formatJoinedDate(inc.createdAt)}
                      </p>
                    </div>
                    {onOpenDepartment && (
                      <button
                        type="button"
                        onClick={() => onOpenDepartment(inc.departmentId)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-sky-400 hover:text-sky-300 shrink-0"
                      >
                        View Dept <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* TAB 3: Security & Privacy */}
      {tab === 'security' && (
        <div className="space-y-6">
          <div className="grid md:grid-cols-2 gap-6">
            {/* Notification Preferences */}
            <section className="rounded-3xl border border-slate-800 bg-[#0b1220] p-6 sm:p-7 flex flex-col justify-between gap-6">
              <div className="space-y-5">
                <h3 className="font-display text-lg font-bold text-white">Notification Preferences</h3>

                <div className="flex items-center justify-between gap-4">
                  <div>
                    <div className="text-sm font-semibold text-white">Email updates</div>
                    <div className="text-xs text-slate-400 mt-0.5">
                      Receive ticket confirmation &amp; status updates.
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={emailUpdates}
                    aria-label="Toggle email updates"
                    onClick={() => setEmailUpdates((v) => !v)}
                    className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors ${
                      emailUpdates ? 'bg-blue-500' : 'bg-slate-700'
                    }`}
                  >
                    <span
                      className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform mt-0.5 ${
                        emailUpdates ? 'translate-x-5' : 'translate-x-0.5'
                      }`}
                    />
                  </button>
                </div>

                <div className="flex items-center justify-between gap-4">
                  <div>
                    <div className="text-sm font-semibold text-white">Resolution alerts</div>
                    <div className="text-xs text-slate-400 mt-0.5">
                      Notify me when my complaint is resolved.
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={resolutionAlerts}
                    aria-label="Toggle resolution alerts"
                    onClick={() => setResolutionAlerts((v) => !v)}
                    className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors ${
                      resolutionAlerts ? 'bg-blue-500' : 'bg-slate-700'
                    }`}
                  >
                    <span
                      className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform mt-0.5 ${
                        resolutionAlerts ? 'translate-x-5' : 'translate-x-0.5'
                      }`}
                    />
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={savingPrefs}
                  onClick={handleSavePrefs}
                  className="rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 px-5 py-2.5 text-xs sm:text-sm font-semibold text-white transition-colors"
                >
                  {savingPrefs ? 'Saving...' : 'Save Preferences'}
                </button>
                {prefsMsg && (
                  <span
                    className={`text-xs font-medium ${
                      prefsMsg.type === 'ok' ? 'text-emerald-400' : 'text-red-400'
                    }`}
                  >
                    {prefsMsg.text}
                  </span>
                )}
              </div>
            </section>

            {/* Change Password */}
            <form
              onSubmit={handleChangePassword}
              className="rounded-3xl border border-slate-800 bg-[#0b1220] p-6 sm:p-7 space-y-4"
            >
              <h3 className="font-display text-lg font-bold text-white">Change Password</h3>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-300">Current Password</span>
                <div className="relative">
                  <input
                    type={showCurrentPw ? 'text' : 'password'}
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    className="w-full rounded-xl border border-slate-800 bg-[#070b14] pl-3.5 pr-10 py-2.5 text-sm text-white focus:outline-none focus:border-blue-500"
                  />
                  <button
                    type="button"
                    aria-label="Toggle current password visibility"
                    onClick={() => setShowCurrentPw((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
                  >
                    {showCurrentPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-300">New Password (8+ chars)</span>
                <div className="relative">
                  <input
                    type={showNewPw ? 'text' : 'password'}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="w-full rounded-xl border border-slate-800 bg-[#070b14] pl-3.5 pr-10 py-2.5 text-sm text-white focus:outline-none focus:border-blue-500"
                  />
                  <button
                    type="button"
                    aria-label="Toggle new password visibility"
                    onClick={() => setShowNewPw((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
                  >
                    {showNewPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </label>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="submit"
                  disabled={updatingPw}
                  className="rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 px-5 py-2.5 text-xs sm:text-sm font-semibold text-white transition-colors"
                >
                  {updatingPw ? 'Updating...' : 'Update Password'}
                </button>
                {pwMsg && (
                  <span
                    className={`text-xs font-medium ${
                      pwMsg.type === 'ok' ? 'text-emerald-400' : 'text-red-400'
                    }`}
                  >
                    {pwMsg.text}
                  </span>
                )}
              </div>
            </form>
          </div>

          {/* Your Data & Account Controls */}
          <section className="rounded-3xl border border-slate-800 bg-[#0b1220] p-6 sm:p-7 space-y-4">
            <h3 className="font-display text-lg font-bold text-white">Your Data &amp; Account Controls</h3>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <p className="text-xs sm:text-sm text-slate-400 max-w-xl">
                Download a copy of your personal profile and filed complaints anytime, or permanently delete your account.
              </p>
              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  disabled={exporting}
                  onClick={handleExportData}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900/90 hover:border-slate-500 px-4 py-2.5 text-xs sm:text-sm font-medium text-slate-100 transition-colors"
                >
                  <Download className="w-4 h-4" />
                  {exporting ? 'Exporting...' : 'Export My Data (JSON)'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDeleteOpen((v) => !v);
                    setDeleteErr('');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-red-800/80 bg-red-950/30 hover:bg-red-950/70 px-4 py-2.5 text-xs sm:text-sm font-medium text-red-300 transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                  Delete My Account
                </button>
              </div>
            </div>

            {deleteOpen && (
              <div className="rounded-2xl border border-red-800/70 bg-red-950/30 p-4 space-y-3">
                <div className="flex items-start gap-2.5 text-xs sm:text-sm text-red-200">
                  <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                  <p>
                    This permanently deletes your profile login. Type <strong>DELETE</strong> below to confirm.
                  </p>
                </div>
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                  <input
                    type="text"
                    value={deleteConfirm}
                    onChange={(e) => setDeleteConfirm(e.target.value)}
                    placeholder="Type DELETE"
                    className="rounded-xl border border-red-800/70 bg-[#070b14] px-3.5 py-2 text-sm text-white focus:outline-none focus:border-red-500"
                  />
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={handleDeleteAccount}
                    className="rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-50 px-4 py-2 text-xs sm:text-sm font-semibold text-white transition-colors"
                  >
                    {deleting ? 'Deleting...' : 'Confirm Delete'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDeleteOpen(false);
                      setDeleteConfirm('');
                      setDeleteErr('');
                    }}
                    className="rounded-xl border border-slate-700 px-4 py-2 text-xs sm:text-sm text-slate-300 hover:text-white"
                  >
                    Cancel
                  </button>
                </div>
                {deleteErr && <p className="text-xs text-red-300">{deleteErr}</p>}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
