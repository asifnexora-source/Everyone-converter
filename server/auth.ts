import crypto from 'crypto';

export type UserRole = 'user' | 'admin';

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  avatar?: string;
  role: UserRole;
  exp: number;
  jti: string;
}

// Ephemeral fallback secret when SESSION_SECRET env var is unset
const EPHEMERAL_SECRET = crypto.randomBytes(32).toString('hex');
const revokedTokens = new Set<string>();

function getSessionSecret(): string {
  const envSecret = process.env.SESSION_SECRET?.trim();
  return envSecret && envSecret.length >= 16 ? envSecret : EPHEMERAL_SECRET;
}

export function isGoogleOAuthConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID?.trim() &&
      process.env.GOOGLE_CLIENT_SECRET?.trim(),
  );
}

export function resolveServerRoleForEmail(email: string): UserRole {
  const normalized = email.trim().toLowerCase();
  const allowlistRaw = process.env.ADMIN_EMAILS ?? '';
  const allowlist = allowlistRaw
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return allowlist.includes(normalized) ? 'admin' : 'user';
}

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function base64UrlDecode(input: string): Buffer {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64');
}

export function signSessionToken(payload: Omit<SessionUser, 'exp' | 'jti'>, ttlSeconds = 60 * 60 * 24): string {
  const fullPayload: SessionUser = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
    jti: crypto.randomBytes(16).toString('hex'),
  };
  const body = base64UrlEncode(JSON.stringify(fullPayload));
  const sig = base64UrlEncode(
    crypto.createHmac('sha256', getSessionSecret()).update(body).digest(),
  );
  return `${body}.${sig}`;
}

export function verifySessionToken(token: string | undefined | null): SessionUser | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  if (!body || !sig) return null;

  const expectedSig = base64UrlEncode(
    crypto.createHmac('sha256', getSessionSecret()).update(body).digest(),
  );
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(base64UrlDecode(body).toString('utf-8')) as SessionUser;
    if (!parsed || typeof parsed.email !== 'string' || typeof parsed.exp !== 'number') {
      return null;
    }
    if (parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    if (revokedTokens.has(parsed.jti)) {
      return null;
    }
    // Re-evaluate admin role against current server allowlist so revoked admins lose privileges immediately
    const currentRole = resolveServerRoleForEmail(parsed.email);
    return {
      ...parsed,
      role: currentRole,
    };
  } catch {
    return null;
  }
}

export function revokeSessionToken(token: string | undefined | null): void {
  const user = verifySessionToken(token);
  if (user?.jti) {
    revokedTokens.add(user.jti);
  }
}

export function signOAuthState(): string {
  const nonce = crypto.randomBytes(16).toString('hex');
  const ts = Math.floor(Date.now() / 1000);
  const data = base64UrlEncode(JSON.stringify({ nonce, ts }));
  const sig = base64UrlEncode(
    crypto.createHmac('sha256', getSessionSecret()).update(data).digest(),
  );
  return `${data}.${sig}`;
}

export function verifyOAuthState(state: string | undefined | null): boolean {
  if (!state || typeof state !== 'string') return false;
  const parts = state.split('.');
  if (parts.length !== 2) return false;
  const [data, sig] = parts;
  const expectedSig = base64UrlEncode(
    crypto.createHmac('sha256', getSessionSecret()).update(data).digest(),
  );
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return false;
  }
  try {
    const parsed = JSON.parse(base64UrlDecode(data).toString('utf-8')) as { ts: number };
    const now = Math.floor(Date.now() / 1000);
    return now - parsed.ts <= 600 && now >= parsed.ts - 60;
  } catch {
    return false;
  }
}

export function parseCookieHeader(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const eqIdx = part.indexOf('=');
    if (eqIdx > 0) {
      const key = part.slice(0, eqIdx).trim();
      const val = part.slice(eqIdx + 1).trim();
      if (key) {
        try {
          result[key] = decodeURIComponent(val);
        } catch {
          result[key] = val;
        }
      }
    }
  }
  return result;
}
