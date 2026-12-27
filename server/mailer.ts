import dns from 'dns/promises';
import nodemailer, { type Transporter } from 'nodemailer';

export interface SmtpPublicStatus {
  configured: boolean;
  host: string | null;
  port: number | null;
  from: string | null;
  provider: 'gmail_smtp' | 'custom_smtp' | 'sandbox';
}

export interface EmailSendResult {
  sent: boolean;
  mode: 'smtp' | 'sandbox';
  messageId?: string;
  error?: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function resolveSmtpConfig() {
  const user = (process.env.SMTP_USER || '').trim();
  const pass = (process.env.SMTP_PASS || '').trim();
  const explicitHost = (process.env.SMTP_HOST || '').trim();
  const host = explicitHost || (user.toLowerCase().endsWith('@gmail.com') ? 'smtp.gmail.com' : '');
  const port = Number(process.env.SMTP_PORT || (host === 'smtp.gmail.com' ? 465 : 587));
  const from = (process.env.SMTP_FROM || user).trim();
  const configured = Boolean(host && user && pass && Number.isFinite(port) && port > 0);
  const secure = port === 465;

  return { host, port, user, pass, from, secure, configured };
}

export function getSmtpStatus(): SmtpPublicStatus {
  const cfg = resolveSmtpConfig();
  if (!cfg.configured) {
    return {
      configured: false,
      host: null,
      port: null,
      from: null,
      provider: 'sandbox',
    };
  }
  return {
    configured: true,
    host: cfg.host,
    port: cfg.port,
    from: cfg.from,
    provider: cfg.host.toLowerCase().includes('gmail') ? 'gmail_smtp' : 'custom_smtp',
  };
}

let cachedTransporter: Transporter | null = null;
let cachedConfigKey = '';

function getTransporter(): Transporter | null {
  const cfg = resolveSmtpConfig();
  if (!cfg.configured) return null;
  const key = `${cfg.host}:${cfg.port}:${cfg.user}:${cfg.pass.length}`;
  if (cachedTransporter && cachedConfigKey === key) {
    return cachedTransporter;
  }
  cachedTransporter = nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    auth: {
      user: cfg.user,
      pass: cfg.pass,
    },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 12000,
  });
  cachedConfigKey = key;
  return cachedTransporter;
}

/**
 * Validates realistic Gmail local-part rules & verifies the domain accepts mail (MX records).
 * Falls back gracefully only when DNS lookup itself is unavailable in an offline container.
 */
export async function validateEmailMailboxDomain(
  email: string,
): Promise<{ valid: boolean; reason?: string }> {
  const normalized = email.trim().toLowerCase();
  const parts = normalized.split('@');
  if (parts.length !== 2) {
    return { valid: false, reason: 'Please enter a valid @gmail.com email address.' };
  }
  const [local, domain] = parts;

  if (domain !== 'gmail.com') {
    return { valid: false, reason: 'Only @gmail.com addresses are accepted.' };
  }

  // Real Gmail usernames cannot start/end with dot, contain consecutive dots, or use invalid chars
  if (
    local.length < 3 ||
    local.length > 30 ||
    local.startsWith('.') ||
    local.endsWith('.') ||
    local.includes('..') ||
    !/^[a-z0-9.+_-]+$/.test(local)
  ) {
    return {
      valid: false,
      reason: 'That Gmail address format is invalid. Double-check your @gmail.com address.',
    };
  }

  // Block obvious dummy/fake placeholders during signup
  const blockedLocals = new Set(['test', 'fake', 'asdf', 'none', 'null', 'example', 'abc']);
  if (blockedLocals.has(local)) {
    return {
      valid: false,
      reason: 'Please enter your real @gmail.com address so we can send your verification code.',
    };
  }

  try {
    const mx = await Promise.race([
      dns.resolveMx(domain),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('DNS_TIMEOUT')), 2500),
      ),
    ]);
    if (!mx || mx.length === 0) {
      return { valid: false, reason: 'The email domain does not have active mail servers.' };
    }
  } catch (err) {
    const code = (err as { code?: string; message?: string })?.code || '';
    if (code === 'ENOTFOUND' || code === 'ENODATA') {
      return { valid: false, reason: 'This email domain does not exist.' };
    }
    // Ignore transient DNS timeout/network errors in restricted containers
  }

  return { valid: true };
}

function buildEmailLayout(title: string, bodyHtml: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<body style="margin:0;padding:24px;background:#070b14;font-family:Arial,Helvetica,sans-serif;color:#e2e8f0;">
  <div style="max-width:520px;margin:0 auto;background:#0b1220;border:1px solid #1e293b;border-radius:16px;padding:28px;">
    <div style="font-size:18px;font-weight:700;color:#ffffff;margin-bottom:4px;">NagarSetu</div>
    <div style="font-size:12px;color:#38bdf8;margin-bottom:20px;">One City, One Platform, Every Problem</div>
    <h1 style="font-size:20px;color:#f8fafc;margin:0 0 12px 0;">${escapeHtml(title)}</h1>
    ${bodyHtml}
    <hr style="border:none;border-top:1px solid #1e293b;margin:24px 0 14px 0;" />
    <div style="font-size:11px;color:#64748b;">
      This is an automated security email from NagarSetu. If you did not request this, you can safely ignore it.
    </div>
  </div>
</body>
</html>`;
}

export async function sendOtpEmail(params: {
  to: string;
  code: string;
  purpose: 'signup' | 'reset';
  fullName?: string;
}): Promise<EmailSendResult> {
  const cfg = resolveSmtpConfig();
  const transporter = getTransporter();
  if (!cfg.configured || !transporter) {
    return { sent: false, mode: 'sandbox' };
  }

  const isReset = params.purpose === 'reset';
  const greeting = params.fullName ? `Hi ${escapeHtml(params.fullName)},` : 'Hello,';
  const subject = isReset
    ? `NagarSetu Password Reset Code: ${params.code}`
    : `NagarSetu Gmail Verification Code: ${params.code}`;

  const text = [
    params.fullName ? `Hi ${params.fullName},` : 'Hello,',
    '',
    isReset
      ? 'We received a request to reset your NagarSetu account password.'
      : 'Use this code to verify your Gmail address and complete your NagarSetu signup.',
    '',
    `Your 6-digit code: ${params.code}`,
    'This code expires in 10 minutes.',
    '',
    'If you did not request this, please ignore this email.',
  ].join('\n');

  const html = buildEmailLayout(
    isReset ? 'Reset your password' : 'Verify your Gmail address',
    `<p style="font-size:14px;line-height:1.6;color:#cbd5e1;margin:0 0 12px 0;">${greeting}</p>
     <p style="font-size:14px;line-height:1.6;color:#cbd5e1;margin:0 0 18px 0;">
       ${
         isReset
           ? 'Use the verification code below to reset your NagarSetu password.'
           : 'Enter the verification code below to confirm your Gmail address and finish creating your account.'
       }
     </p>
     <div style="text-align:center;background:#070d1d;border:1px solid #f59e0b;border-radius:12px;padding:16px;margin:16px 0;">
       <span style="font-family:monospace;font-size:30px;font-weight:700;letter-spacing:8px;color:#fbbf24;">${escapeHtml(params.code)}</span>
     </div>
     <p style="font-size:12px;color:#94a3b8;margin:12px 0 0 0;">
       This code is valid for <strong>10 minutes</strong> and can only be used once.
     </p>`,
  );

  try {
    const info = await transporter.sendMail({
      from: `"NagarSetu Security" <${cfg.from}>`,
      to: params.to,
      subject,
      text,
      html,
    });
    return { sent: true, mode: 'smtp', messageId: info.messageId };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'SMTP delivery failed.';
    return { sent: false, mode: 'smtp', error: message };
  }
}

export async function sendWelcomeEmail(params: {
  to: string;
  fullName: string;
  role: string;
}): Promise<EmailSendResult> {
  const cfg = resolveSmtpConfig();
  const transporter = getTransporter();
  if (!cfg.configured || !transporter) {
    return { sent: false, mode: 'sandbox' };
  }

  try {
    const info = await transporter.sendMail({
      from: `"NagarSetu" <${cfg.from}>`,
      to: params.to,
      subject: 'Welcome to NagarSetu — Account Verified',
      text: `Hi ${params.fullName},\n\nYour NagarSetu account (${params.to}) is verified and active with role: ${params.role}.\n\nThank you for helping improve our city.`,
      html: buildEmailLayout(
        'Welcome to NagarSetu!',
        `<p style="font-size:14px;line-height:1.6;color:#cbd5e1;margin:0 0 12px 0;">Hi ${escapeHtml(params.fullName)},</p>
         <p style="font-size:14px;line-height:1.6;color:#cbd5e1;margin:0;">
           Your Gmail address <strong>${escapeHtml(params.to)}</strong> has been verified and saved in our database with role <strong>${escapeHtml(params.role)}</strong>.
         </p>`,
      ),
    });
    return { sent: true, mode: 'smtp', messageId: info.messageId };
  } catch (err) {
    return {
      sent: false,
      mode: 'smtp',
      error: err instanceof Error ? err.message : 'SMTP delivery failed.',
    };
  }
}

export async function sendPasswordChangedEmail(params: {
  to: string;
  fullName: string;
}): Promise<EmailSendResult> {
  const cfg = resolveSmtpConfig();
  const transporter = getTransporter();
  if (!cfg.configured || !transporter) {
    return { sent: false, mode: 'sandbox' };
  }

  const when = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });
  try {
    const info = await transporter.sendMail({
      from: `"NagarSetu Security" <${cfg.from}>`,
      to: params.to,
      subject: 'Your NagarSetu password was changed',
      text: `Hi ${params.fullName},\n\nYour NagarSetu password was successfully reset on ${when} IST.\n\nIf you did not do this, please reset your password immediately.`,
      html: buildEmailLayout(
        'Password updated',
        `<p style="font-size:14px;line-height:1.6;color:#cbd5e1;margin:0 0 12px 0;">Hi ${escapeHtml(params.fullName)},</p>
         <p style="font-size:14px;line-height:1.6;color:#cbd5e1;margin:0;">
           Your password for <strong>${escapeHtml(params.to)}</strong> was successfully updated on ${escapeHtml(when)} IST. Earlier signed-in sessions have been invalidated for your safety.
         </p>`,
      ),
    });
    return { sent: true, mode: 'smtp', messageId: info.messageId };
  } catch (err) {
    return {
      sent: false,
      mode: 'smtp',
      error: err instanceof Error ? err.message : 'SMTP delivery failed.',
    };
  }
}
