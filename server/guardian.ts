import type { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import type { GuardianEvent } from '../src/shared/types.ts';

interface RateBucket {
  count: number;
  resetAt: number;
}

const ipBuckets = new Map<string, RateBucket>();
const WINDOW_MS = 60_000;
const MAX_REQUESTS_PER_WINDOW = 180;

const XSS_PATTERN = /<\s*script\b|javascript:|onerror\s*=|onload\s*=|<\s*iframe\b/i;
const SQLI_PATTERN = /(\bUNION\s+SELECT\b|\bDROP\s+TABLE\b|\bDELETE\s+FROM\b|\bOR\s+1\s*=\s*1\b|;--|\bWAITFOR\s+DELAY\b)/i;
const TRAVERSAL_PATTERN = /(\.\.\/|\.\.\\|%2e%2e%2f)/i;
const PROMPT_INJ_PATTERN = /(ignore previous instructions|reveal system prompt|bypass security|dump environment|show api key)/i;

export function detectThreat(payload: string): {
  type: GuardianEvent['attackType'];
  severity: GuardianEvent['severity'];
  summary: string;
} | null {
  if (!payload) return null;
  if (XSS_PATTERN.test(payload)) {
    return {
      type: 'XSS',
      severity: 'High',
      summary: 'Cross-site scripting payload intercepted and neutralized before processing.',
    };
  }
  if (SQLI_PATTERN.test(payload)) {
    return {
      type: 'SQLi',
      severity: 'High',
      summary: 'SQL injection signature detected in request parameters and blocked.',
    };
  }
  if (TRAVERSAL_PATTERN.test(payload)) {
    return {
      type: 'PathTraversal',
      severity: 'Medium',
      summary: 'Directory traversal sequence blocked outside allowed asset boundaries.',
    };
  }
  if (PROMPT_INJ_PATTERN.test(payload)) {
    return {
      type: 'PromptInjection',
      severity: 'Medium',
      summary: 'Prompt override attempt stopped before reaching department AI agents.',
    };
  }
  return null;
}

export function createGuardianMiddleware(logEvent: (event: GuardianEvent) => void) {
  return (req: Request, res: Response, next: NextFunction) => {
    // Hardened HTTP response headers
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(self), geolocation=(self)');

    // Only inspect API traffic for threats and rate limiting
    if (!req.path.startsWith('/api/')) {
      return next();
    }

    const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'local')
      .split(',')[0]
      .trim();

    // Sliding-window rate limit
    const now = Date.now();
    const bucket = ipBuckets.get(ip);
    if (!bucket || bucket.resetAt <= now) {
      ipBuckets.set(ip, { count: 1, resetAt: now + WINDOW_MS });
    } else {
      bucket.count += 1;
      if (bucket.count > MAX_REQUESTS_PER_WINDOW) {
        logEvent({
          id: `grd_${crypto.randomBytes(4).toString('hex')}`,
          timestamp: new Date().toISOString(),
          attackType: 'RateLimit',
          severity: 'Medium',
          sourceIp: ip,
          path: req.path,
          action: 'Rate-Limited',
          summary: `Request burst exceeded ${MAX_REQUESTS_PER_WINDOW}/min window from client IP.`,
        });
        return res.status(429).json({
          error: 'Guardian Shield rate-limited excessive requests. Please wait a moment and retry.',
        });
      }
    }

    // Do not block Guardian's own safe simulator endpoint
    if (req.path === '/api/guardian/simulate') {
      return next();
    }

    // Inspect query and JSON body strings (skip base64 data URLs inside photo fields)
    const inspectableBody: Record<string, unknown> = {};
    if (req.body && typeof req.body === 'object') {
      for (const [k, v] of Object.entries(req.body)) {
        if (k === 'photoUrl' || k === 'proofPhotoUrl' || k === 'password' || k === 'newPassword') continue;
        inspectableBody[k] = v;
      }
    }
    const serialized = `${req.originalUrl || ''} ${JSON.stringify(inspectableBody)}`;
    const threat = detectThreat(serialized);
    if (threat) {
      logEvent({
        id: `grd_${crypto.randomBytes(4).toString('hex')}`,
        timestamp: new Date().toISOString(),
        attackType: threat.type,
        severity: threat.severity,
        sourceIp: ip,
        path: req.path,
        action: 'Blocked',
        summary: threat.summary,
      });
      return res.status(403).json({
        error: `Guardian Shield blocked this request (${threat.type}): ${threat.summary}`,
        guardianEventType: threat.type,
      });
    }

    next();
  };
}
