import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import crypto from 'crypto';
import path from 'path';
import fs from 'fs';
import { createServer as createViteServer } from 'vite';
import { db } from './server/db.ts';
import {
  generateOtpCode,
  hashPassword,
  signToken,
  toSafeUser,
  verifyPassword,
  verifyToken,
  type TokenPayload,
} from './server/auth.ts';
import { createGuardianMiddleware, detectThreat } from './server/guardian.ts';
import { analyzeComplaintNlp, runScopedAgentChat } from './server/gemini.ts';
import { POLICE_WATCHLIST_RECORDS } from './server/seedPoliceRecords.ts';
import { retrieveRagContext } from './server/rag.ts';
import {
  getOrchestratorStatus,
  tryRunIbmGranite,
  tryRunLangflowWorkflow,
} from './server/aiOrchestrator.ts';
import {
  getSmtpStatus,
  sendOtpEmail,
  sendPasswordChangedEmail,
  sendWelcomeEmail,
  validateEmailMailboxDomain,
} from './server/mailer.ts';
import {
  CITY_CENTER,
  CORE_AGENTS,
  DEPARTMENTS,
  FIRE_HYDRANTS,
  FIRE_STATIONS,
  WARD_SCORECARDS,
} from './src/shared/catalog.ts';
import {
  calculateEffortScore,
  calculatePriorityScore,
  getPriorityLevel,
  getSlaTarget,
  isValidGmail,
} from './src/shared/scoring.ts';
import type { DepartmentId, Incident, UserRole } from './src/shared/types.ts';

interface AuthedRequest extends Request {
  auth?: TokenPayload;
}

const PORT = Number(process.env.PORT || 3000);
const app = express();

app.set('trust proxy', 1);
app.use(express.json({ limit: '6mb' }));
app.use(createGuardianMiddleware((event) => db.addGuardianEvent(event)));

function isTokenCurrent(payload: TokenPayload | null): payload is TokenPayload {
  if (!payload) return false;
  const user = db.findUserById(payload.sub);
  if (!user) return false;
  const currentVersion = user.tokenVersion ?? 1;
  const tokenVersion = payload.tv ?? 1;
  return tokenVersion === currentVersion;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  const payload = token ? verifyToken(token) : null;
  if (!isTokenCurrent(payload)) {
    return res.status(401).json({ error: 'Please sign in again to perform this action.' });
  }
  req.auth = payload;
  next();
}

function optionalAuth(req: AuthedRequest, _res: Response, next: NextFunction) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  const payload = token ? verifyToken(token) : null;
  if (isTokenCurrent(payload)) req.auth = payload;
  next();
}

function allowRoles(...roles: UserRole[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    if (!req.auth) return res.status(401).json({ error: 'Sign in required.' });
    if (!roles.includes(req.auth.role)) {
      return res.status(403).json({
        error: `Your role (${req.auth.role}) does not have permission for this action.`,
      });
    }
    next();
  };
}

// ---------- Cross-Department Access Helpers ----------
function isDeptScopedRole(role: UserRole): boolean {
  return role === 'department_officer' || role === 'department_head' || role === 'field_crew';
}

function belongsToDepartment(inc: Incident, deptId?: DepartmentId): boolean {
  if (!deptId) return false;
  return inc.departmentId === deptId;
}

function ensureSameDepartment(auth: TokenPayload, inc: Incident): string | null {
  if (isDeptScopedRole(auth.role)) {
    const isPrimary = belongsToDepartment(inc, auth.departmentId);
    const isCoAssignedEmergency =
      Boolean(inc.lifeThreatening) &&
      Boolean(auth.departmentId) &&
      Array.isArray(inc.secondaryDepartments) &&
      inc.secondaryDepartments.includes(auth.departmentId!);
    if (!isPrimary && !isCoAssignedEmergency) {
      return 'Access denied: departments cannot view or modify another department’s complaints.';
    }
  }
  if (auth.role === 'citizen' && inc.reporterId !== auth.sub) {
    return 'Access denied: you can only interact with your own submitted complaints.';
  }
  return null;
}

function nextTicketNumber(prefix: 'NS-2026-' | 'EMG-FIR-' | 'EMG-ACC-'): number {
  let max = 100;
  for (const inc of db.getIncidents()) {
    const match = inc.ticketCode.match(/(\d+)$/);
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > max) max = n;
    }
  }
  void prefix;
  return max + 1;
}

function readFirebaseConfig(): { projectId?: string; apiKey?: string; firestoreDatabaseId?: string } {
  try {
    const raw = fs.readFileSync(path.resolve(process.cwd(), 'firebase-applet-config.json'), 'utf8');
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

// ---------- Health & Public Metadata ----------
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'NagarSetu' });
});

app.get('/api/system/status', (_req, res) => {
  const fb = readFirebaseConfig();
  const orch = getOrchestratorStatus();
  const smtp = getSmtpStatus();
  res.json({
    firebase: {
      configured: Boolean(fb.projectId && fb.firestoreDatabaseId),
      projectId: fb.projectId || null,
      databaseId: fb.firestoreDatabaseId || null,
      googleAuthEnabled: Boolean(fb.apiKey),
    },
    smtp: {
      configured: smtp.configured,
      provider: smtp.provider,
      host: smtp.host,
      port: smtp.port,
    },
    ai: orch,
    pythonSuite: {
      available: fs.existsSync(path.resolve(process.cwd(), 'python_backend', 'main.py')),
      analyticsScript: 'python_backend/analytics_viz.py',
    },
    langflowBlueprint: fs.existsSync(
      path.resolve(process.cwd(), 'langflow', 'nagarsetu_multi_agent_flow.json'),
    ),
  });
});

app.get('/api/auth/smtp-status', (_req, res) => {
  const smtp = getSmtpStatus();
  res.json({
    configured: smtp.configured,
    provider: smtp.provider,
  });
});

app.get('/api/catalog', (_req, res) => {
  res.json({
    departments: DEPARTMENTS,
    coreAgents: CORE_AGENTS,
    wardScorecards: WARD_SCORECARDS,
    fireStations: FIRE_STATIONS,
    fireHydrants: FIRE_HYDRANTS,
    cityCenter: CITY_CENTER,
  });
});

// ---------- Authentication (Common Login / Gmail Signup / Forgot Password) ----------
app.post('/api/auth/login', (req, res) => {
  if (typeof req.body?.email !== 'string' || typeof req.body?.password !== 'string') {
    return res.status(400).json({ error: 'Enter both your Gmail address and password.' });
  }
  const email = req.body.email.trim().toLowerCase();
  const password = req.body.password;

  if (!email || !password) {
    return res.status(400).json({ error: 'Enter both your Gmail address and password.' });
  }
  if (!isValidGmail(email)) {
    return res.status(400).json({ error: 'Please sign in with a valid @gmail.com address.' });
  }

  const user = db.findUserByEmail(email);
  if (!user) {
    db.addGuardianEvent({
      id: `grd_${crypto.randomBytes(4).toString('hex')}`,
      timestamp: new Date().toISOString(),
      attackType: 'AuthGuard',
      severity: 'Low',
      sourceIp: String(req.ip || 'local'),
      path: '/api/auth/login',
      action: 'Blocked',
      summary: 'Login rejected because Gmail address is not registered.',
    });
    return res.status(404).json({
      error: 'This Gmail address is not registered in our database. Please Sign Up first.',
    });
  }

  if (!verifyPassword(password, user.passwordHash, user.passwordSalt)) {
    db.addLoginLog({
      userId: user.id,
      userName: user.fullName,
      email: user.email,
      role: user.role,
      departmentId: user.departmentId,
      method: 'password',
      outcome: 'Failed',
      note: 'Incorrect password attempt',
    });
    db.addGuardianEvent({
      id: `grd_${crypto.randomBytes(4).toString('hex')}`,
      timestamp: new Date().toISOString(),
      attackType: 'AuthGuard',
      severity: 'Low',
      sourceIp: String(req.ip || 'local'),
      path: '/api/auth/login',
      action: 'Blocked',
      summary: 'Invalid password attempt blocked for registered account.',
    });
    return res.status(401).json({
      error: 'Incorrect password. Please try again or use Forgot Password.',
    });
  }

  const nowIso = new Date().toISOString();
  db.updateUser(user.id, { lastLoginAt: nowIso });
  const refreshed = db.findUserById(user.id) || user;

  const token = signToken(refreshed);
  db.addLoginLog({
    userId: refreshed.id,
    userName: refreshed.displayName || refreshed.fullName,
    email: refreshed.email,
    role: refreshed.role,
    departmentId: refreshed.departmentId,
    method: 'password',
    outcome: 'Success',
    note: 'Signed in with email & password',
  });
  db.addAudit({
    actor: refreshed.fullName,
    role: refreshed.role,
    action: 'Signed in via common portal',
    target: refreshed.email,
    outcome: 'Approved',
  });
  res.json({ token, user: toSafeUser(refreshed) });
});

// Verified Firebase Google Sign-In (verifies ID token directly with Google Identity Platform)
app.post('/api/auth/google', async (req, res) => {
  const idToken = typeof req.body?.idToken === 'string' ? req.body.idToken.trim() : '';
  if (!idToken || idToken.length < 40) {
    return res.status(400).json({ error: 'Missing Google verification token.' });
  }

  const fb = readFirebaseConfig();
  if (!fb.apiKey) {
    return res.status(503).json({ error: 'Firebase authentication is not configured yet.' });
  }

  try {
    const verifyRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(fb.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      },
    );
    if (!verifyRes.ok) {
      return res.status(401).json({ error: 'Google token verification failed. Please sign in again.' });
    }
    const payload = await verifyRes.json();
    const fbUser = payload?.users?.[0];
    const email = String(fbUser?.email || '').trim().toLowerCase();
    const emailVerified = Boolean(fbUser?.emailVerified);
    const displayName = String(fbUser?.displayName || email.split('@')[0] || 'Google User').trim().slice(0, 100);

    if (!email || !emailVerified) {
      return res.status(401).json({ error: 'Your Google account email must be verified.' });
    }

    const nowIso = new Date().toISOString();
    let user = db.findUserByEmail(email);
    if (!user) {
      const isBootstrapOwner = email === 'keshutomar16@gmail.com';
      const { hash, salt } = hashPassword(crypto.randomBytes(24).toString('hex'));
      user = db.addUser({
        id: `usr_g_${crypto.randomBytes(6).toString('hex')}`,
        fullName: displayName,
        email,
        role: isBootstrapOwner ? 'developer' : 'citizen',
        departmentId: undefined,
        authProvider: 'google',
        passwordHash: hash,
        passwordSalt: salt,
        emailVerified: true,
        createdAt: nowIso,
        lastLoginAt: nowIso,
        tokenVersion: 1,
      });
    } else {
      db.updateUser(user.id, { lastLoginAt: nowIso, emailVerified: true });
      user = db.findUserById(user.id) || user;
    }

    const token = signToken(user);
    db.addLoginLog({
      userId: user.id,
      userName: user.displayName || user.fullName,
      email: user.email,
      role: user.role,
      departmentId: user.departmentId,
      method: 'google',
      outcome: 'Success',
      note: 'Signed in via Google OAuth',
    });
    db.addAudit({
      actor: user.fullName,
      role: user.role,
      action: 'Signed in via Firebase Google OAuth',
      target: user.email,
      outcome: 'Approved',
    });
    res.json({ token, user: toSafeUser(user) });
  } catch {
    res.status(502).json({ error: 'Could not verify Google sign-in right now.' });
  }
});

app.post('/api/auth/request-otp', async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const purpose: 'signup' | 'reset' = req.body?.purpose === 'reset' ? 'reset' : 'signup';

  if (!isValidGmail(email)) {
    return res.status(400).json({
      error: 'Please enter a valid @gmail.com address for verification and password recovery.',
    });
  }

  const domainCheck = await validateEmailMailboxDomain(email);
  if (!domainCheck.valid) {
    return res.status(400).json({ error: domainCheck.reason || 'Invalid email address.' });
  }

  const existingUser = db.findUserByEmail(email);
  if (purpose === 'signup' && existingUser) {
    return res.status(409).json({
      error: 'An account with this Gmail address already exists. Please Sign In or use Forgot Password.',
    });
  }
  if (purpose === 'reset' && !existingUser) {
    return res.status(404).json({
      error: 'This Gmail address does not exist in our database. Please check the spelling or Sign Up.',
    });
  }

  const cooldown = db.getOtpCooldownSeconds(email, purpose);
  if (cooldown > 0) {
    return res.status(429).json({
      error: `Please wait ${cooldown}s before requesting another code.`,
      retryAfterSeconds: cooldown,
    });
  }

  const code = generateOtpCode();
  db.saveOtp(email, code, purpose);

  const sendResult = await sendOtpEmail({
    to: email,
    code,
    purpose,
    fullName: existingUser?.fullName,
  });

  if (sendResult.mode === 'smtp') {
    if (!sendResult.sent) {
      db.addEmailLog({
        to: email,
        purpose: purpose === 'reset' ? 'reset_otp' : 'signup_otp',
        mode: 'smtp',
        status: 'Failed',
        detail: sendResult.error || 'SMTP delivery failed',
      });
      return res.status(502).json({
        error: 'Could not send email through Gmail SMTP right now. Verify SMTP_USER, SMTP_PASS (Gmail App Password), and recipient address.',
      });
    }
    db.addEmailLog({
      to: email,
      purpose: purpose === 'reset' ? 'reset_otp' : 'signup_otp',
      mode: 'smtp',
      status: 'Sent',
      detail: `Delivered via SMTP (${sendResult.messageId || 'accepted'})`,
    });
    return res.json({
      ok: true,
      email,
      purpose,
      smtpConfigured: true,
      cooldownSeconds: 30,
      message: `6-digit ${purpose === 'reset' ? 'password reset' : 'verification'} code sent to ${email}. Check your Gmail inbox (and Spam folder).`,
    });
  }

  db.addEmailLog({
    to: email,
    purpose: purpose === 'reset' ? 'reset_otp' : 'signup_otp',
    mode: 'sandbox',
    status: 'Sandbox',
    detail: 'SMTP credentials not set in .env — returned sandbox preview code.',
  });

  res.json({
    ok: true,
    email,
    purpose,
    smtpConfigured: false,
    cooldownSeconds: 30,
    message: `SMTP not configured yet (add SMTP_USER & Gmail App Password SMTP_PASS in .env for real Gmail inbox delivery). Preview code: ${code}`,
    sandboxCode: code,
  });
});

app.post('/api/auth/signup', async (req, res) => {
  const fullName = String(req.body?.fullName || '').trim().slice(0, 120);
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  const phone = String(req.body?.phone || '').replace(/[^\d+\-\s()]/g, '').trim().slice(0, 20);
  const otpCode = String(req.body?.otpCode || '').trim();
  const roleInput = String(req.body?.role || 'citizen') as UserRole;
  const ward = String(req.body?.ward || 'Citywide').trim().slice(0, 80);
  const departmentId = req.body?.departmentId as DepartmentId | undefined;

  if (fullName.length < 2) {
    return res.status(400).json({ error: 'Please enter your full name.' });
  }
  if (!isValidGmail(email)) {
    return res.status(400).json({ error: 'Registration requires a valid @gmail.com address.' });
  }
  const domainCheck = await validateEmailMailboxDomain(email);
  if (!domainCheck.valid) {
    return res.status(400).json({ error: domainCheck.reason || 'Invalid Gmail address.' });
  }
  if (password.length < 8) {
    return res.status(400).json({ error: 'Password must be at least 8 characters long.' });
  }
  if (db.findUserByEmail(email)) {
    return res.status(409).json({ error: 'This Gmail address is already registered.' });
  }
  const otpCheck = db.consumeOtp(email, otpCode, 'signup');
  if (!otpCheck.ok) {
    return res.status(400).json({ error: otpCheck.error || 'Invalid or expired Gmail verification code.' });
  }

  // Self-registration defaults to citizen; allow field/staff preview only as non-admin roles
  const allowedSignupRoles: UserRole[] = [
    'citizen',
    'field_crew',
    'department_officer',
    'department_head',
  ];
  const role: UserRole = allowedSignupRoles.includes(roleInput) ? roleInput : 'citizen';

  const nowIso = new Date().toISOString();
  const { hash, salt } = hashPassword(password);
  const newUser = db.addUser({
    id: `usr_${crypto.randomBytes(4).toString('hex')}`,
    fullName,
    email,
    passwordHash: hash,
    passwordSalt: salt,
    role,
    departmentId: role === 'citizen' ? undefined : departmentId || 'water',
    ward,
    phone: phone || undefined,
    authProvider: 'gmail_otp',
    emailVerified: true,
    createdAt: nowIso,
    lastLoginAt: nowIso,
    tokenVersion: 1,
  });

  // Send welcome email asynchronously (log result)
  sendWelcomeEmail({ to: newUser.email, fullName: newUser.fullName, role: newUser.role })
    .then((r) => {
      db.addEmailLog({
        to: newUser.email,
        purpose: 'welcome',
        mode: r.mode,
        status: r.mode === 'sandbox' ? 'Sandbox' : r.sent ? 'Sent' : 'Failed',
        detail: r.sent ? 'Welcome email delivered' : r.error || 'SMTP not configured',
      });
    })
    .catch(() => {});

  const token = signToken(newUser);
  db.addLoginLog({
    userId: newUser.id,
    userName: newUser.fullName,
    email: newUser.email,
    role: newUser.role,
    departmentId: newUser.departmentId,
    method: 'gmail_otp_signup',
    outcome: 'Success',
    note: 'Created new verified Gmail account',
  });
  db.addAudit({
    actor: newUser.fullName,
    role: newUser.role,
    action: 'Registered new Gmail-verified account (saved in DB)',
    target: newUser.email,
    outcome: 'Approved',
  });
  res.status(201).json({ token, user: toSafeUser(newUser) });
});

app.post('/api/auth/reset-password', async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const otpCode = String(req.body?.otpCode || '').trim();
  const newPassword = String(req.body?.newPassword || '');

  if (!isValidGmail(email)) {
    return res.status(400).json({ error: 'Enter a valid @gmail.com address.' });
  }
  if (newPassword.length < 8) {
    return res.status(400).json({ error: 'New password must be at least 8 characters long.' });
  }
  const user = db.findUserByEmail(email);
  if (!user) {
    return res.status(404).json({
      error: 'No NagarSetu account found for this Gmail address.',
    });
  }
  const otpCheck = db.consumeOtp(email, otpCode, 'reset');
  if (!otpCheck.ok) {
    return res.status(400).json({ error: otpCheck.error || 'Invalid or expired reset code.' });
  }

  const { hash, salt } = hashPassword(newPassword);
  const nowIso = new Date().toISOString();
  db.updateUser(user.id, {
    passwordHash: hash,
    passwordSalt: salt,
    passwordUpdatedAt: nowIso,
    tokenVersion: (user.tokenVersion ?? 1) + 1,
  });

  // Notify user via real SMTP if configured
  sendPasswordChangedEmail({ to: user.email, fullName: user.fullName })
    .then((r) => {
      db.addEmailLog({
        to: user.email,
        purpose: 'password_changed',
        mode: r.mode,
        status: r.mode === 'sandbox' ? 'Sandbox' : r.sent ? 'Sent' : 'Failed',
        detail: r.sent ? 'Password-changed security alert sent' : r.error || 'SMTP not configured',
      });
    })
    .catch(() => {});

  db.addAudit({
    actor: user.fullName,
    role: user.role,
    action: 'Reset password via Gmail OTP verification & revoked old sessions',
    target: user.email,
    outcome: 'Approved',
  });
  res.json({
    ok: true,
    message: 'Password updated successfully! Sign in with your new password.',
  });
});

app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
  const user = db.findUserById(req.auth!.sub);
  if (!user) return res.status(404).json({ error: 'User not found.' });
  res.json({ user: toSafeUser(user) });
});

const VALID_COVER_THEMES = new Set([
  'ocean',
  'indigo',
  'emerald',
  'sunset',
  'violet',
  'slate',
  'teal',
  'amber',
]);
const VALID_LANGUAGES = new Set([
  'English',
  'Hindi',
  'Hinglish',
  'Marathi',
  'Tamil',
  'Telugu',
  'Bengali',
  'Gujarati',
]);
const PROTECTED_DEMO_IDS = new Set([
  'usr_admin',
  'usr_developer',
  'usr_commissioner',
  'usr_citizen',
  'usr_crew',
  'usr_officer',
  'usr_head',
]);

app.patch('/api/auth/profile', requireAuth, (req: AuthedRequest, res) => {
  const user = db.findUserById(req.auth!.sub);
  if (!user) return res.status(404).json({ error: 'User not found.' });

  const body = req.body || {};
  const patch: Record<string, unknown> = {};

  if (typeof body.fullName === 'string') {
    const cleaned = body.fullName.trim().slice(0, 80);
    if (cleaned.length < 2) {
      return res.status(400).json({ error: 'Full name must be at least 2 characters.' });
    }
    patch.fullName = cleaned;
  }
  if (typeof body.displayName === 'string') {
    const cleaned = body.displayName.trim().slice(0, 60);
    if (cleaned.length >= 1) patch.displayName = cleaned;
  }
  if (typeof body.username === 'string') {
    const cleaned = body.username.trim().toLowerCase().replace(/[^a-z0-9._-]/g, '').slice(0, 32);
    if (cleaned.length > 0) {
      if (cleaned.length < 3) {
        return res.status(400).json({ error: 'Username must be at least 3 characters (letters, numbers, . _ -).' });
      }
      const conflict = db
        .getUsers()
        .find((u) => u.id !== user.id && (u.username || '').toLowerCase() === cleaned);
      if (conflict) {
        return res.status(409).json({ error: 'That username is already taken. Try another one.' });
      }
      patch.username = cleaned;
    }
  }
  if (typeof body.ward === 'string') {
    patch.ward = body.ward.trim().slice(0, 60);
  }
  if (typeof body.phone === 'string') {
    const cleaned = body.phone.trim().slice(0, 24);
    if (cleaned && !/^[+\d\s()-]{7,24}$/.test(cleaned)) {
      return res.status(400).json({ error: 'Enter a valid phone number or leave it blank.' });
    }
    patch.phone = cleaned;
  }
  if (typeof body.defaultAddress === 'string') {
    patch.defaultAddress = body.defaultAddress.trim().slice(0, 180);
  }
  if (typeof body.bio === 'string') {
    patch.bio = body.bio.trim().slice(0, 160);
  }
  if (typeof body.preferredLanguage === 'string' && VALID_LANGUAGES.has(body.preferredLanguage)) {
    patch.preferredLanguage = body.preferredLanguage;
  }
  if (typeof body.coverTheme === 'string' && VALID_COVER_THEMES.has(body.coverTheme)) {
    patch.coverTheme = body.coverTheme;
  }
  if (body.avatarUrl === null || body.avatarUrl === '') {
    patch.avatarUrl = undefined;
  } else if (typeof body.avatarUrl === 'string') {
    if (!body.avatarUrl.startsWith('data:image/') || body.avatarUrl.length > 1_600_000) {
      return res.status(400).json({ error: 'Avatar must be a compressed image under ~1.2 MB.' });
    }
    patch.avatarUrl = body.avatarUrl;
  }
  if (body.notificationPrefs && typeof body.notificationPrefs === 'object') {
    patch.notificationPrefs = {
      emailUpdates: Boolean(body.notificationPrefs.emailUpdates),
      resolutionAlerts: Boolean(body.notificationPrefs.resolutionAlerts),
    };
  }

  const updated = db.updateUser(user.id, patch);
  if (!updated) return res.status(404).json({ error: 'User not found.' });

  db.addAudit({
    actor: updated.email,
    role: updated.role,
    action: 'Updated personal profile preferences',
    target: updated.email,
    outcome: 'Updated',
  });
  res.json({ user: toSafeUser(updated) });
});

app.get('/api/auth/my-complaints', requireAuth, (req: AuthedRequest, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const mine = db
    .getIncidents()
    .filter((inc) => inc.reporterId === req.auth!.sub)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const resolved = mine.filter((i) => i.status === 'closed').length;
  const active = mine.length - resolved;
  res.json({
    complaints: mine,
    stats: {
      total: mine.length,
      active,
      resolved,
    },
  });
});

app.post('/api/auth/change-password', requireAuth, (req: AuthedRequest, res) => {
  const user = db.findUserById(req.auth!.sub);
  if (!user) return res.status(404).json({ error: 'User not found.' });

  const currentPassword = String(req.body?.currentPassword || '');
  const newPassword = String(req.body?.newPassword || '');

  if (!currentPassword) {
    return res.status(400).json({ error: 'Enter your current password.' });
  }
  if (newPassword.length < 8) {
    return res.status(400).json({ error: 'New password must be at least 8 characters long.' });
  }
  if (!verifyPassword(currentPassword, user.passwordHash, user.passwordSalt)) {
    return res.status(401).json({
      error:
        user.authProvider === 'google'
          ? 'Current password did not match. Google Sign-In accounts can set a password using Forgot Password on the Sign In screen.'
          : 'Current password is incorrect.',
    });
  }
  if (currentPassword === newPassword) {
    return res.status(400).json({ error: 'Choose a new password different from your current password.' });
  }

  const { hash, salt } = hashPassword(newPassword);
  const updated = db.updateUser(user.id, {
    passwordHash: hash,
    passwordSalt: salt,
    passwordUpdatedAt: new Date().toISOString(),
    tokenVersion: (user.tokenVersion ?? 1) + 1,
  });
  if (!updated) return res.status(404).json({ error: 'User not found.' });

  sendPasswordChangedEmail({ to: updated.email, fullName: updated.fullName })
    .then((r) => {
      db.addEmailLog({
        to: updated.email,
        purpose: 'password_changed',
        mode: r.mode,
        status: r.mode === 'sandbox' ? 'Sandbox' : r.sent ? 'Sent' : 'Failed',
        detail: r.sent ? 'Password-changed security alert sent' : r.error || 'SMTP not configured',
      });
    })
    .catch(() => {});

  const freshToken = signToken(updated);
  db.addAudit({
    actor: updated.email,
    role: updated.role,
    action: 'Changed account password from Profile Security tab',
    target: updated.email,
    outcome: 'Approved',
  });
  res.json({
    ok: true,
    token: freshToken,
    user: toSafeUser(updated),
    message: 'Password updated successfully! Your other sessions were signed out.',
  });
});

app.get('/api/auth/export', requireAuth, (req: AuthedRequest, res) => {
  const user = db.findUserById(req.auth!.sub);
  if (!user) return res.status(404).json({ error: 'User not found.' });

  const myComplaints = db
    .getIncidents()
    .filter((inc) => inc.reporterId === user.id)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const payload = {
    exportedAt: new Date().toISOString(),
    platform: 'NagarSetu',
    profile: toSafeUser(user),
    complaints: myComplaints,
  };
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Content-Disposition', `attachment; filename="nagarsetu-profile-${user.id}.json"`);
  res.send(JSON.stringify(payload, null, 2));
});

app.delete('/api/auth/account', requireAuth, (req: AuthedRequest, res) => {
  const user = db.findUserById(req.auth!.sub);
  if (!user) return res.status(404).json({ error: 'User not found.' });

  if (PROTECTED_DEMO_IDS.has(user.id) || user.id.startsWith('usr_dept_')) {
    return res.status(403).json({
      error: 'Built-in demo seed accounts cannot be permanently deleted. Create a personal Gmail account to test deletion.',
    });
  }

  const confirmText = String(req.body?.confirm || '').trim().toUpperCase();
  if (confirmText !== 'DELETE') {
    return res.status(400).json({ error: 'Type DELETE to permanently confirm account deletion.' });
  }

  db.deleteUser(user.id);
  db.addAudit({
    actor: user.email,
    role: user.role,
    action: 'Permanently deleted personal account from Profile settings',
    target: user.email,
    outcome: 'Closed',
  });
  res.json({ ok: true, message: 'Your account has been permanently deleted.' });
});

// ---------- Admin & Developer User & Role Management ----------
app.get('/api/admin/users', requireAuth, allowRoles('admin', 'city_commissioner', 'developer'), (_req, res) => {
  res.json({ users: db.getUsers().map(toSafeUser) });
});

app.get('/api/admin/email-logs', requireAuth, allowRoles('admin', 'city_commissioner', 'developer'), (_req, res) => {
  res.json({
    smtp: getSmtpStatus(),
    logs: db.getEmailLogs(),
  });
});

app.get('/api/admin/chat-logs', requireAuth, allowRoles('developer'), (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const logs = db.getChatLogs();
  res.json({
    logs,
    total: logs.length,
  });
});

app.get('/api/admin/login-logs', requireAuth, allowRoles('developer'), (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const logs = db.getLoginLogs();
  res.json({
    logs,
    total: logs.length,
  });
});

app.patch('/api/admin/users/:id/role', requireAuth, allowRoles('admin', 'developer'), (req: AuthedRequest, res) => {
  const newRole = String(req.body?.role || '') as UserRole;
  const valid: UserRole[] = [
    'citizen',
    'field_crew',
    'department_officer',
    'department_head',
    'city_commissioner',
    'admin',
    'developer',
  ];
  if (!valid.includes(newRole)) {
    return res.status(400).json({ error: 'Invalid role selected.' });
  }
  const updated = db.updateUser(req.params.id, {
    role: newRole,
    departmentId: req.body?.departmentId || undefined,
  });
  if (!updated) return res.status(404).json({ error: 'User not found.' });
  db.addAudit({
    actor: req.auth!.email,
    role: 'admin',
    action: `Updated role to ${newRole}`,
    target: updated.email,
    outcome: 'Updated',
  });
  res.json({ user: toSafeUser(updated) });
});

// ---------- Incidents & RBAC Queue ----------
app.get('/api/incidents', optionalAuth, (req: AuthedRequest, res) => {
  res.setHeader('Cache-Control', 'no-store');
  let list = [...db.getIncidents()];
  const scope = String(req.query.scope || 'all');
  const dept = req.query.departmentId ? String(req.query.departmentId) : '';

  if (dept) {
    // STRICT cross-department isolation: department logins cannot query another department's queue
    if (req.auth && isDeptScopedRole(req.auth.role) && dept !== req.auth.departmentId) {
      return res.status(403).json({
        error: `Access denied: ${req.auth.departmentId} department accounts cannot view ${dept} department complaints.`,
      });
    }
    list = list.filter((i) => i.departmentId === dept);
  }

  // Always enforce strict role isolation when authenticated as department staff or citizen requesting role inbox
  if (req.auth) {
    if (isDeptScopedRole(req.auth.role)) {
      const myDept = req.auth.departmentId!;
      list = list.filter(
        (i) =>
          i.departmentId === myDept ||
          (i.lifeThreatening &&
            i.status !== 'closed' &&
            Array.isArray(i.secondaryDepartments) &&
            i.secondaryDepartments.includes(myDept)),
      );
    } else if (scope === 'role' && req.auth.role === 'citizen') {
      list = list.filter((i) => i.reporterId === req.auth!.sub);
    }
  }

  // Sort: life-threatening first, then highest priority score
  list.sort((a, b) => {
    if (a.lifeThreatening !== b.lifeThreatening) return a.lifeThreatening ? -1 : 1;
    if (a.status === 'closed' && b.status !== 'closed') return 1;
    if (b.status === 'closed' && a.status !== 'closed') return -1;
    return b.priorityScore - a.priorityScore;
  });

  res.json({ incidents: list });
});

// No-login emergency bypass STRICTLY for Fire or Accident cases
app.post('/api/incidents/emergency', (req: Request, res: Response) => {
  const body = req.body || {};
  const emergencyType = String(body.emergencyType || '').toLowerCase();
  if (emergencyType !== 'fire' && emergencyType !== 'accident') {
    return res.status(400).json({
      error: 'No-login bypass is strictly restricted to Fire or Accident emergencies. Please sign in for other issues.',
    });
  }

  const description = String(body.description || '').trim();
  const address = String(body.address || '').trim();
  const ward = String(body.ward || 'Citywide').trim();
  const contactName = String(body.contactName || 'Emergency Bystander').trim().slice(0, 80);
  const contactPhone = String(body.contactPhone || '').trim().slice(0, 24);

  if (description.length < 5) {
    return res.status(400).json({ error: 'Briefly describe the fire or accident so crews can prepare.' });
  }

  const photoUrl =
    typeof body.photoUrl === 'string' &&
    (body.photoUrl.startsWith('data:image/') || body.photoUrl.startsWith('/src/assets/'))
      ? body.photoUrl
      : undefined;

  const isFire = emergencyType === 'fire';
  const emgPrefix = isFire ? 'EMG-FIR-' : 'EMG-ACC-';
  const ticketCode = `${emgPrefix}${nextTicketNumber(emgPrefix)}`;
  const priorityFactors = {
    safety: 10,
    peopleAffected: 9,
    vulnerablePlaces: 8,
    escalationRisk: 10,
    timePending: 1,
    evidenceStrength: photoUrl ? 9 : 7,
  };
  const effortFactors = {
    complexity: 7,
    crewSkills: 8,
    equipmentCost: 7,
    departmentsInvolved: 9,
    repairTime: 5,
  };

  const created: Incident = {
    id: `inc_${crypto.randomBytes(4).toString('hex')}`,
    ticketCode,
    title: isFire
      ? `EMERGENCY FIRE: ${description.slice(0, 80)}`
      : `EMERGENCY ACCIDENT: ${description.slice(0, 80)}`,
    description: `${description}${contactPhone ? ` (Caller Phone: ${contactPhone})` : ''}`,
    originalLanguage: 'English',
    departmentId: isFire ? 'fire' : 'police',
    secondaryDepartments: isFire ? ['health', 'police'] : ['health', 'fire'],
    ward,
    address: address || 'GPS Coordinates Attached',
    lat: Number.isFinite(Number(body.lat)) ? Number(body.lat) : CITY_CENTER.lat,
    lng: Number.isFinite(Number(body.lng)) ? Number(body.lng) : CITY_CENTER.lng,
    mapX: Number.isFinite(Number(body.mapX)) ? Math.max(8, Math.min(92, Number(body.mapX))) : 52,
    mapY: Number.isFinite(Number(body.mapY)) ? Math.max(12, Math.min(88, Number(body.mapY))) : 44,
    photoUrl,
    citizenConfirmed: false,
    sensorConfirmed: false,
    lifeThreatening: true,
    requiresHumanApproval: true,
    humanApprovalAction: isFire
      ? 'Immediate human dispatch: Fire Tender + Ambulance'
      : 'Immediate human dispatch: Ambulance + Police Rescue',
    status: 'emergency_bypass',
    priorityFactors,
    effortFactors,
    priorityScore: calculatePriorityScore(priorityFactors),
    priorityLevel: 'Critical',
    effortScore: calculateEffortScore(effortFactors),
    reporterId: 'emergency_anonymous',
    reporterName: contactName,
    duplicateIds: [],
    mergedFromCodes: [],
    checklist: [
      { id: 'c1', label: 'Dispatch nearest rapid-response unit immediately', done: false },
      { id: 'c2', label: 'Confirm scene safety & ambulance backup', done: false },
    ],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    slaTargetLabel: 'Immediate human dispatch',
  };

  db.addIncident(created);
  db.addAudit({
    actor: `${contactName} (No-Login Emergency)`,
    role: 'Emergency Bypass',
    action: `Triggered direct ${emergencyType.toUpperCase()} dispatch alert`,
    target: ticketCode,
    outcome: 'Escalated',
  });

  res.status(201).json({ incident: created });
});

app.post('/api/incidents', requireAuth, (req: AuthedRequest, res) => {
  const user = db.findUserById(req.auth!.sub);
  if (!user) return res.status(401).json({ error: 'Account not found.' });

  const body = req.body || {};
  const title = String(body.title || '').trim();
  const description = String(body.description || '').trim();
  const validDeptIds = new Set<DepartmentId>(DEPARTMENTS.map((d) => d.id));
  const rawDept = String(body.departmentId || 'roads').trim().toLowerCase() as DepartmentId;
  const departmentId: DepartmentId = validDeptIds.has(rawDept) ? rawDept : 'roads';
  const secondaryDepartments: DepartmentId[] = Array.isArray(body.secondaryDepartments)
    ? Array.from(
        new Set(
          body.secondaryDepartments
            .map((d: unknown) => String(d || '').trim().toLowerCase() as DepartmentId)
            .filter((d: DepartmentId) => validDeptIds.has(d) && d !== departmentId),
        ),
      )
    : [];
  const ward = String(body.ward || 'Citywide').trim();
  const address = String(body.address || '').trim();

  if (title.length < 4 || description.length < 8) {
    return res.status(400).json({ error: 'Please include a clear title and problem description.' });
  }

  const photoUrl =
    typeof body.photoUrl === 'string' &&
    (body.photoUrl.startsWith('data:image/') || body.photoUrl.startsWith('/src/assets/'))
      ? body.photoUrl
      : undefined;

  const priorityFactors = body.priorityFactors || {
    safety: 5,
    peopleAffected: 5,
    vulnerablePlaces: 4,
    escalationRisk: 5,
    timePending: 3,
    evidenceStrength: photoUrl ? 8 : 4,
  };
  const effortFactors = body.effortFactors || {
    complexity: 4,
    crewSkills: 4,
    equipmentCost: 4,
    departmentsInvolved: 2,
    repairTime: 4,
  };
  const lifeThreatening = Boolean(body.lifeThreatening);
  const priorityScore = calculatePriorityScore(priorityFactors);
  const effortScore = calculateEffortScore(effortFactors);
  const priorityLevel = getPriorityLevel(priorityScore);

  const ticketCode = `NS-2026-${nextTicketNumber('NS-2026-')}`;

  const created: Incident = {
    id: `inc_${crypto.randomBytes(4).toString('hex')}`,
    ticketCode,
    title: title.slice(0, 140),
    description: description.slice(0, 1200),
    originalLanguage: String(body.originalLanguage || 'English'),
    translatedSummary: body.translatedSummary ? String(body.translatedSummary) : undefined,
    departmentId,
    secondaryDepartments,
    ward,
    address: address || `${ward}, City Zone`,
    lat: Number.isFinite(Number(body.lat)) ? Number(body.lat) : CITY_CENTER.lat,
    lng: Number.isFinite(Number(body.lng)) ? Number(body.lng) : CITY_CENTER.lng,
    mapX: Number.isFinite(Number(body.mapX))
      ? Math.max(8, Math.min(92, Number(body.mapX)))
      : 20 + Math.floor(Math.random() * 60),
    mapY: Number.isFinite(Number(body.mapY))
      ? Math.max(12, Math.min(88, Number(body.mapY)))
      : 20 + Math.floor(Math.random() * 60),
    photoUrl,
    citizenConfirmed: false,
    sensorConfirmed: false,
    lifeThreatening,
    requiresHumanApproval: Boolean(body.requiresHumanApproval || lifeThreatening),
    humanApprovalAction: body.humanApprovalReason
      ? String(body.humanApprovalReason)
      : lifeThreatening
        ? 'Immediate human operator verification & emergency dispatch'
        : undefined,
    status: lifeThreatening ? 'emergency_bypass' : 'pending_review',
    priorityFactors,
    effortFactors,
    priorityScore,
    priorityLevel,
    effortScore,
    reporterId: user.id,
    reporterName: user.fullName,
    duplicateIds: [],
    mergedFromCodes: [],
    checklist: [
      { id: 'c1', label: 'Verify field site photo & hazard perimeter', done: false },
      { id: 'c2', label: 'Complete repair & upload proof photo', done: false },
    ],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    slaTargetLabel: getSlaTarget(priorityLevel, lifeThreatening),
  };

  db.addIncident(created);
  db.addAudit({
    actor: user.fullName,
    role: user.role,
    action: lifeThreatening
      ? 'Submitted life-threatening alert bypassing score queue'
      : `Filed ${departmentId} complaint (Priority ${priorityScore})`,
    target: ticketCode,
    outcome: lifeThreatening ? 'Escalated' : 'Updated',
  });

  res.status(201).json({ incident: created });
});

// High-impact human approval
app.post(
  '/api/incidents/:id/approve',
  requireAuth,
  allowRoles('department_head', 'city_commissioner', 'admin', 'developer'),
  (req: AuthedRequest, res) => {
    const inc = db.findIncident(req.params.id);
    if (!inc) return res.status(404).json({ error: 'Incident not found.' });
    const deny = ensureSameDepartment(req.auth!, inc);
    if (deny) return res.status(403).json({ error: deny });
    const approver = db.findUserById(req.auth!.sub);
    const updated = db.updateIncident(inc.id, {
      humanApprovedBy: approver?.fullName || req.auth!.email,
      status: inc.status === 'emergency_bypass' ? 'assigned' : 'in_progress',
      assignedCrewName: inc.assignedCrewName || 'Emergency Rapid Squad',
    });
    db.addAudit({
      actor: approver?.fullName || req.auth!.email,
      role: req.auth!.role,
      action: `Approved high-impact action: ${inc.humanApprovalAction || 'Dispatch override'}`,
      target: inc.ticketCode,
      outcome: 'Approved',
    });
    res.json({ incident: updated });
  },
);

// Merge duplicate complaint
app.post(
  '/api/incidents/:parentId/merge',
  requireAuth,
  allowRoles('department_officer', 'department_head', 'city_commissioner', 'admin', 'developer'),
  (req: AuthedRequest, res) => {
    const parent = db.findIncident(req.params.parentId);
    const childId = String(req.body?.duplicateId || '');
    const child = db.findIncident(childId);
    if (!parent || !child || parent.id === child.id) {
      return res.status(400).json({ error: 'Select two valid distinct complaints to merge.' });
    }
    const denyParent = ensureSameDepartment(req.auth!, parent);
    const denyChild = ensureSameDepartment(req.auth!, child);
    if (denyParent || denyChild) return res.status(403).json({ error: denyParent || denyChild });

    const updatedParent = db.updateIncident(parent.id, {
      mergedFromCodes: Array.from(new Set([...parent.mergedFromCodes, child.ticketCode])),
      duplicateIds: Array.from(new Set([...parent.duplicateIds, child.id])),
      priorityFactors: {
        ...parent.priorityFactors,
        evidenceStrength: Math.min(10, parent.priorityFactors.evidenceStrength + 0.5),
      },
    });
    if (updatedParent) {
      const nextP = calculatePriorityScore(updatedParent.priorityFactors);
      db.updateIncident(parent.id, {
        priorityScore: nextP,
        priorityLevel: getPriorityLevel(nextP),
      });
    }
    db.deleteIncident(child.id);
    db.addAudit({
      actor: req.auth!.email,
      role: req.auth!.role,
      action: `Merged duplicate ${child.ticketCode} into ${parent.ticketCode}`,
      target: parent.ticketCode,
      outcome: 'Merged',
    });
    res.json({ incident: db.findIncident(parent.id), removedId: child.id });
  },
);

// Upload proof photo (field crew / officer / head / admin / developer)
app.post(
  '/api/incidents/:id/proof',
  requireAuth,
  allowRoles('field_crew', 'department_officer', 'department_head', 'city_commissioner', 'admin', 'developer'),
  (req: AuthedRequest, res) => {
    const inc = db.findIncident(req.params.id);
    if (!inc) return res.status(404).json({ error: 'Incident not found.' });
    const deny = ensureSameDepartment(req.auth!, inc);
    if (deny) return res.status(403).json({ error: deny });
    const proofPhotoUrl = String(req.body?.proofPhotoUrl || '').trim();
    if (!proofPhotoUrl.startsWith('data:image/') && !proofPhotoUrl.startsWith('/src/assets/')) {
      return res.status(400).json({ error: 'Upload a valid proof-of-work image file.' });
    }
    const updated = db.updateIncident(inc.id, {
      proofPhotoUrl,
      status: 'awaiting_verification',
      checklist: inc.checklist.map((c) => ({ ...c, done: true })),
    });
    db.addAudit({
      actor: req.auth!.email,
      role: req.auth!.role,
      action: 'Uploaded proof-of-work completion photo',
      target: inc.ticketCode,
      outcome: 'Updated',
    });
    res.json({ incident: updated });
  },
);

// Confirm fix (citizen or sensor)
app.post('/api/incidents/:id/confirm', requireAuth, (req: AuthedRequest, res) => {
  const inc = db.findIncident(req.params.id);
  if (!inc) return res.status(404).json({ error: 'Incident not found.' });
  const deny = ensureSameDepartment(req.auth!, inc);
  if (deny) return res.status(403).json({ error: deny });

  const mode = req.body?.mode === 'sensor' ? 'sensor' : 'citizen';
  if (mode === 'sensor' && req.auth!.role === 'citizen') {
    return res.status(403).json({ error: 'Only department staff or admins can record sensor confirmation.' });
  }
  const patch: Partial<Incident> =
    mode === 'sensor'
      ? { sensorConfirmed: true, sensorNote: 'IoT sensor verified nominal reading after repair' }
      : { citizenConfirmed: true };

  const updated = db.updateIncident(inc.id, patch);
  db.addAudit({
    actor: req.auth!.email,
    role: req.auth!.role,
    action: mode === 'sensor' ? 'Sensor confirmation verified' : 'Citizen confirmed fix completed',
    target: inc.ticketCode,
    outcome: 'Approved',
  });
  res.json({ incident: updated });
});

// Strict Proof-Based Closure (ONLY allowed with photo proof AND citizen OR sensor confirmation)
app.post(
  '/api/incidents/:id/close',
  requireAuth,
  allowRoles('department_officer', 'department_head', 'city_commissioner', 'admin', 'developer'),
  (req: AuthedRequest, res) => {
    const inc = db.findIncident(req.params.id);
    if (!inc) return res.status(404).json({ error: 'Incident not found.' });
    const deny = ensureSameDepartment(req.auth!, inc);
    if (deny) return res.status(403).json({ error: deny });

    if (!inc.proofPhotoUrl) {
      return res.status(400).json({
        error: 'Closure blocked: Photo proof of completed work must be uploaded first.',
      });
    }
    if (!inc.citizenConfirmed && !inc.sensorConfirmed) {
      return res.status(400).json({
        error: 'Closure blocked: Requires citizen confirmation or IoT sensor verification.',
      });
    }

    const updated = db.updateIncident(inc.id, { status: 'closed' });
    db.addAudit({
      actor: req.auth!.email,
      role: req.auth!.role,
      action: 'Closed ticket after proof photo and verification checks passed',
      target: inc.ticketCode,
      outcome: 'Closed',
    });
    res.json({ incident: updated });
  },
);

// Reopen ticket
app.post('/api/incidents/:id/reopen', requireAuth, (req: AuthedRequest, res) => {
  const inc = db.findIncident(req.params.id);
  if (!inc) return res.status(404).json({ error: 'Incident not found.' });
  const deny = ensureSameDepartment(req.auth!, inc);
  if (deny) return res.status(403).json({ error: deny });
  const updated = db.updateIncident(inc.id, {
    status: 'reopened',
    citizenConfirmed: false,
  });
  db.addAudit({
    actor: req.auth!.email,
    role: req.auth!.role,
    action: 'Reopened ticket requesting follow-up verification',
    target: inc.ticketCode,
    outcome: 'Escalated',
  });
  res.json({ incident: updated });
});

// ---------- Police Restricted Watchlist (Sample Demo Data) ----------
app.get('/api/police/records', requireAuth, (req: AuthedRequest, res) => {
  const role = req.auth!.role;
  const deptId = req.auth!.departmentId;
  const isPoliceAuthorized =
    role === 'developer' ||
    role === 'admin' ||
    role === 'city_commissioner' ||
    (deptId === 'police' &&
      (role === 'department_head' || role === 'department_officer' || role === 'field_crew'));

  if (!isPoliceAuthorized) {
    return res.status(403).json({
      error: 'Restricted to authorized Police & Public Safety staff, Commissioner, Admin, or Developer accounts.',
    });
  }

  res.json({
    records: POLICE_WATCHLIST_RECORDS,
    demoNotice:
      'Fictional sample watchlist dataset created strictly for demonstrating the NagarSetu Police & Public Safety dashboard.',
  });
});

// ---------- Audit & Guardian Security Shield ----------
app.get('/api/audit', requireAuth, allowRoles('city_commissioner', 'admin', 'department_head', 'developer'), (_req, res) => {
  res.json({ entries: db.getAuditLog() });
});

app.get('/api/guardian/events', (_req, res) => {
  res.json({ events: db.getGuardianEvents() });
});

app.post('/api/guardian/simulate', (req, res) => {
  const sample = String(req.body?.payload || '').trim();
  const detected = detectThreat(sample);
  const event = {
    id: `grd_${crypto.randomBytes(4).toString('hex')}`,
    timestamp: new Date().toISOString(),
    attackType: detected ? detected.type : ('XSS' as const),
    severity: detected ? detected.severity : ('Low' as const),
    sourceIp: String(req.ip || 'sandbox'),
    path: '/api/guardian/simulate',
    action: detected ? ('Blocked' as const) : ('Verified' as const),
    summary: detected
      ? `Safe sandbox check: ${detected.summary}`
      : 'Payload passed all Guardian checks with zero threat signatures.',
  };
  db.addGuardianEvent(event);
  res.json({ blocked: Boolean(detected), event });
});

// ---------- Server-Side Gemini AI: NLP Intake & Scoped Agent Robots ----------
app.post('/api/ai/intake', async (req, res) => {
  try {
    const description = String(req.body?.description || '').trim();
    const address = String(req.body?.address || '').trim();
    const ward = String(req.body?.ward || 'Citywide').trim();
    const hasPhoto = Boolean(req.body?.hasPhoto);
    if (description.length < 5) {
      return res.status(400).json({ error: 'Describe the issue in at least a few words.' });
    }
    const result = await analyzeComplaintNlp(description, address, ward, hasPhoto);
    res.json({ analysis: result });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to analyze complaint right now.';
    res.status(502).json({ error: message });
  }
});

app.post('/api/ai/chat', optionalAuth, async (req: AuthedRequest, res) => {
  try {
    const agentId = String(req.body?.agentId || 'site_guide');
    const message = String(req.body?.message || '').trim();
    if (!message) {
      return res.status(400).json({ error: 'Enter a question for the agent.' });
    }

    // Remember logged-in user's name & identity (Google Sign-In, custom Gmail+password, OTP signup, or demo)
    let resolvedUserName = '';
    let logUserId = 'guest';
    let logUserEmail = 'Guest (Not signed in)';
    let logUserRole = 'guest';
    if (req.auth?.sub) {
      const dbUser = db.findUserById(req.auth.sub);
      if (dbUser) {
        resolvedUserName = (dbUser.displayName || dbUser.fullName || '').trim();
        logUserId = dbUser.id;
        logUserEmail = dbUser.email;
        logUserRole = dbUser.role;
      }
    }
    if (!resolvedUserName && typeof req.body?.userName === 'string') {
      resolvedUserName = req.body.userName.trim().replace(/[\r\n<>]/g, ' ').slice(0, 60);
    }
    const logUserName = resolvedUserName || 'Guest User';

    const rawHistory = Array.isArray(req.body?.history) ? req.body.history : [];
    const safeHistory = rawHistory
      .filter(
        (h: unknown): h is { sender: 'user' | 'agent'; text: string } =>
          Boolean(h) &&
          typeof h === 'object' &&
          ((h as { sender?: string }).sender === 'user' || (h as { sender?: string }).sender === 'agent') &&
          typeof (h as { text?: unknown }).text === 'string',
      )
      .slice(-8)
      .map((h: { sender: 'user' | 'agent'; text: string }) => ({
        sender: h.sender,
        text: h.text.trim().slice(0, 400),
      }));

    const dept = DEPARTMENTS.find((d) => d.id === agentId);
    const core = CORE_AGENTS.find((a) => a.id === agentId);

    const agentName = dept ? dept.robotName : core ? core.name : 'SetuGuide';
    const agentRoleDescription = dept
      ? `${dept.robotTitle} for NagarSetu's ${dept.name} department.`
      : core
        ? `${core.roleTitle} on NagarSetu.`
        : 'Platform navigation assistant for NagarSetu.';
    const agentScope = dept
      ? `${dept.name} department specialist (${dept.scopeTopics.join(', ')}), including its fleet shortages, analytics, predictions, and procedures. Also answer greetings, self-introductions, NagarSetu questions, and everyday conversation naturally; only refer to another robot for specialist department data.`
      : core
        ? `${core.scopeBoundary}. Also answer greetings, self-introductions, NagarSetu questions, and everyday conversation naturally; only refer to a department robot for specialist live data.`
        : 'Using the NagarSetu platform, user profiles, login/signup, helplines, and general helpful conversation.';

    const incidents = db.getIncidents();
    const rag = retrieveRagContext(agentId, message, incidents, 7);

    const contextSnapshot = rag.contextText;

    const recordChat = (reply: string, outOfScope: boolean, suggestedAgent?: string) => {
      db.addChatLog({
        userId: logUserId,
        userName: logUserName,
        userEmail: logUserEmail,
        userRole: logUserRole,
        agentId,
        agentName,
        userMessage: message.slice(0, 1000),
        agentReply: reply.slice(0, 2000),
        outOfScope,
        suggestedAgent,
      });
    };

    // 1. Optional Langflow multi-agent workflow orchestration
    const langflowHit = await tryRunLangflowWorkflow({
      agentId,
      agentName,
      userMessage: resolvedUserName ? `[User: ${resolvedUserName}] ${message}` : message,
      ragContext: contextSnapshot,
    });
    if (langflowHit) {
      recordChat(langflowHit.reply, false);
      return res.json({
        reply: langflowHit.reply,
        outOfScope: false,
        engine: langflowHit.engine,
        sources: rag.sources,
        ragChunkCount: rag.chunks.length,
      });
    }

    // 2. Optional IBM Granite LLM specifically powering SetuGuide
    if (agentId === 'site_guide') {
      const graniteHit = await tryRunIbmGranite({
        agentName,
        agentScope,
        userMessage: message,
        ragContext: contextSnapshot,
        userName: resolvedUserName || undefined,
      });
      if (graniteHit) {
        recordChat(graniteHit.reply, false);
        return res.json({
          reply: graniteHit.reply,
          outOfScope: false,
          engine: graniteHit.engine,
          sources: rag.sources,
          ragChunkCount: rag.chunks.length,
        });
      }
    }

    // 3. Fast grounded Gemini 3.5 Flash Lite + BM25 RAG fallback
    const result = await runScopedAgentChat({
      agentId,
      agentName,
      agentScope,
      agentRoleDescription,
      userMessage: message,
      contextSnapshot,
      departments: DEPARTMENTS,
      userName: resolvedUserName || undefined,
      history: safeHistory,
    });

    recordChat(result.reply, result.outOfScope, result.suggestedAgent);

    res.json({
      ...result,
      engine: 'Gemini 3.5 Flash Lite + RAG',
      sources: result.outOfScope ? [] : rag.sources,
      ragChunkCount: result.outOfScope ? 0 : rag.chunks.length,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to reach AI agent right now.';
    res.status(502).json({ error: message });
  }
});

// ---------- Start Server (Vite dev in dev mode, static dist in prod) ----------
async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(process.cwd(), 'dist');

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.use((req, res) => {
      if (req.path.startsWith('/api/')) {
        return res.status(404).json({ error: 'API route not found.' });
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`NagarSetu server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start NagarSetu server:', err);
  process.exit(1);
});
