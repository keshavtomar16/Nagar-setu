import crypto from 'crypto';
import type {
  DepartmentId,
  ProfileCoverTheme,
  SafeUser,
  UserNotificationPrefs,
  UserRole,
} from '../src/shared/types.ts';

// Signing secret from environment or ephemeral process-local random bytes (never hardcoded)
const JWT_SECRET = process.env.JWT_SECRET && process.env.JWT_SECRET.trim().length >= 16
  ? process.env.JWT_SECRET.trim()
  : crypto.randomBytes(32).toString('hex');

const TOKEN_TTL_MS = 1000 * 60 * 60 * 24; // 24 hours

export interface StoredUserRecord {
  id: string;
  fullName: string;
  displayName?: string;
  username?: string;
  email: string;
  passwordHash: string;
  passwordSalt: string;
  role: UserRole;
  departmentId?: DepartmentId;
  ward?: string;
  phone?: string;
  defaultAddress?: string;
  bio?: string;
  preferredLanguage?: string;
  coverTheme?: ProfileCoverTheme;
  avatarUrl?: string;
  notificationPrefs?: UserNotificationPrefs;
  authProvider?: 'gmail_otp' | 'google' | 'demo_seed';
  emailVerified: boolean;
  createdAt: string;
  lastLoginAt?: string;
  passwordUpdatedAt?: string;
  tokenVersion?: number;
}

export interface TokenPayload {
  sub: string;
  email: string;
  role: UserRole;
  departmentId?: DepartmentId;
  tv?: number;
  exp: number;
}

export function hashPassword(password: string): { hash: string; salt: string } {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash: derived, salt };
}

export function verifyPassword(password: string, hash: string, salt: string): boolean {
  try {
    if (
      typeof password !== 'string' ||
      password.length === 0 ||
      typeof hash !== 'string' ||
      hash.length !== 128 ||
      !/^[0-9a-f]{128}$/i.test(hash) ||
      typeof salt !== 'string' ||
      salt.length !== 32 ||
      !/^[0-9a-f]{32}$/i.test(salt)
    ) {
      return false;
    }
    const derived = crypto.scryptSync(password, salt, 64);
    const stored = Buffer.from(hash, 'hex');
    if (derived.length !== stored.length) return false;
    return crypto.timingSafeEqual(derived, stored);
  } catch {
    return false;
  }
}

function base64UrlEncode(value: string): string {
  return Buffer.from(value, 'utf8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function base64UrlDecode(value: string): string {
  let padded = value.replace(/-/g, '+').replace(/_/g, '/');
  while (padded.length % 4) padded += '=';
  return Buffer.from(padded, 'base64').toString('utf8');
}

export function signToken(user: StoredUserRecord): string {
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload: TokenPayload = {
    sub: user.id,
    email: user.email,
    role: user.role,
    departmentId: user.departmentId,
    tv: user.tokenVersion ?? 1,
    exp: Date.now() + TOKEN_TTL_MS,
  };
  const body = base64UrlEncode(JSON.stringify(payload));
  const signature = crypto
    .createHmac('sha256', JWT_SECRET)
    .update(`${header}.${body}`)
    .digest('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
  return `${header}.${body}.${signature}`;
}

export function verifyToken(token: string): TokenPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [header, body, sig] = parts;
    const expected = crypto
      .createHmac('sha256', JWT_SECRET)
      .update(`${header}.${body}`)
      .digest('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/g, '');
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length) return null;
    if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;
    const decoded = JSON.parse(base64UrlDecode(body)) as TokenPayload;
    if (!decoded.exp || decoded.exp < Date.now()) return null;
    return decoded;
  } catch {
    return null;
  }
}

export function toSafeUser(u: StoredUserRecord): SafeUser {
  return {
    id: u.id,
    fullName: u.fullName,
    displayName: u.displayName || u.fullName,
    username: u.username || u.email.split('@')[0],
    email: u.email,
    role: u.role,
    departmentId: u.departmentId,
    ward: u.ward,
    phone: u.phone,
    defaultAddress: u.defaultAddress,
    bio: u.bio,
    preferredLanguage: u.preferredLanguage || 'English',
    coverTheme: u.coverTheme || 'violet',
    avatarUrl: u.avatarUrl,
    notificationPrefs: u.notificationPrefs || {
      emailUpdates: true,
      resolutionAlerts: true,
    },
    authProvider: u.authProvider || 'demo_seed',
    emailVerified: u.emailVerified,
    createdAt: u.createdAt,
    lastLoginAt: u.lastLoginAt,
    passwordUpdatedAt: u.passwordUpdatedAt,
  };
}

export function generateOtpCode(): string {
  return String(crypto.randomInt(100000, 999999));
}

export function hashOtp(code: string, salt?: string): { hash: string; salt: string } {
  const actualSalt = salt || crypto.randomBytes(16).toString('hex');
  const hash = crypto
    .createHmac('sha256', actualSalt)
    .update(code.trim())
    .digest('hex');
  return { hash, salt: actualSalt };
}

export function verifyOtpHash(code: string, expectedHash: string, salt: string): boolean {
  try {
    const clean = code.trim();
    if (!/^\d{6}$/.test(clean) || !expectedHash || !salt) return false;
    const { hash } = hashOtp(clean, salt);
    const a = Buffer.from(hash, 'hex');
    const b = Buffer.from(expectedHash, 'hex');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}
