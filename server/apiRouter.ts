import express, { Request, Response, NextFunction } from 'express';
import {
  isGoogleOAuthConfigured,
  parseCookieHeader,
  resolveServerRoleForEmail,
  revokeSessionToken,
  signOAuthState,
  signSessionToken,
  verifyOAuthState,
  verifySessionToken,
  SessionUser,
} from './auth';
import { GoogleGenAI } from '@google/genai';
import {
  appendAdminLog,
  Announcement,
  CustomToolEntry,
  FeedbackItem,
  readStore,
  UserDraftEntry,
  writeStore,
} from './store';

interface AuthenticatedRequest extends Request {
  sessionUser?: SessionUser;
  rawToken?: string;
}

const SESSION_COOKIE_NAME = 'ec_session';
const ONE_TIME_EXCHANGE_CODES = new Map<string, { token: string; exp: number }>();

function extractToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  const cookies = parseCookieHeader(req.headers.cookie);
  return cookies[SESSION_COOKIE_NAME] || null;
}

function verifyMutationOrigin(req: Request): boolean {
  if (req.headers.authorization?.startsWith('Bearer ')) {
    return true;
  }
  const requestedWith = req.headers['x-requested-with'];
  if (requestedWith === 'XMLHttpRequest' || requestedWith === 'EverythingConverter') {
    return true;
  }
  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] as string | undefined) || req.headers.host;
  if (!origin || !host) return false;
  try {
    const parsedOrigin = new URL(origin);
    return parsedOrigin.host === host;
  } catch {
    return false;
  }
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const token = extractToken(req);
  const user = verifySessionToken(token);
  if (!user) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) && !verifyMutationOrigin(req)) {
    res.status(403).json({ error: 'Invalid request origin.' });
    return;
  }
  req.sessionUser = user;
  req.rawToken = token ?? undefined;
  next();
}

function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  requireAuth(req, res, () => {
    if (!req.sessionUser || req.sessionUser.role !== 'admin') {
      res.status(403).json({ error: 'Administrator permission required.' });
      return;
    }
    next();
  });
}

function getCallbackUrl(req: Request): string {
  const appUrl = process.env.APP_URL?.trim();
  if (appUrl && !appUrl.includes('MY_APP_URL')) {
    return `${appUrl.replace(/\/$/, '')}/api/auth/google/callback`;
  }
  const proto = (req.headers['x-forwarded-proto'] as string | undefined) || req.protocol || 'http';
  const host = (req.headers['x-forwarded-host'] as string | undefined) || req.headers.host || 'localhost:3000';
  return `${proto}://${host}/api/auth/google/callback`;
}

function setSessionCookie(res: Response, token: string): void {
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    partitioned: true,
    maxAge: 24 * 60 * 60 * 1000,
    path: '/',
  });
}

function clearSessionCookie(res: Response): void {
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    partitioned: true,
    path: '/',
  });
}

export function createApiRouter(): express.Router {
  const router = express.Router();

  // Security headers for API responses
  router.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  // Health & public config
  router.get('/health', (_req, res) => {
    const geminiKey = process.env.GEMINI_API_KEY?.trim();
    const translateConfigured = Boolean(geminiKey && geminiKey !== 'MY_GEMINI_API_KEY');
    res.json({
      ok: true,
      authConfigured: isGoogleOAuthConfigured(),
      translateConfigured,
      timestamp: new Date().toISOString(),
    });
  });

  // Optional server-side translation endpoint (requires GEMINI_API_KEY in environment)
  router.post('/tools/translate', async (req, res) => {
    const geminiKey = process.env.GEMINI_API_KEY?.trim();
    if (!geminiKey || geminiKey === 'MY_GEMINI_API_KEY') {
      res.status(503).json({
        available: false,
        error:
          'Live AI translation is not enabled because GEMINI_API_KEY is not configured on the server. Offline pseudo-translation is never used.',
      });
      return;
    }

    const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    const direction = req.body?.direction === 'bn-to-en' ? 'bn-to-en' : 'en-to-bn';
    if (!text) {
      res.status(400).json({ error: 'Please provide text to translate.' });
      return;
    }
    if (text.length > 3000) {
      res.status(400).json({ error: 'Input text exceeds the 3,000-character translation limit.' });
      return;
    }

    try {
      const ai = new GoogleGenAI({
        apiKey: geminiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });
      const systemInstruction =
        direction === 'en-to-bn'
          ? 'Translate the user text accurately from English into natural standard Bengali (বাংলা Unicode). Return only the translated text with original line breaks preserved.'
          : 'Translate the user text accurately from Bengali into natural standard English. Return only the translated text with original line breaks preserved.';
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: text,
        config: {
          systemInstruction,
        },
      });
      const translatedText = (response.text ?? '').trim();
      if (!translatedText) {
        res.status(502).json({ error: 'Translation service returned an empty response.' });
        return;
      }
      res.json({ available: true, translatedText, direction });
    } catch {
      res.status(502).json({
        available: false,
        error: 'Translation service failed or is rate-limited. Verify your server GEMINI_API_KEY configuration.',
      });
    }
  });

  router.get('/public/config', (_req, res) => {
    const store = readStore();
    res.json({
      siteSettings: store.siteSettings,
      announcements: store.announcements.filter((a) => a.active),
      toolOverrides: store.toolOverrides,
      customTools: store.customTools.filter((t) => t.enabled),
      categoryOverrides: store.categoryOverrides,
      authConfigured: isGoogleOAuthConfigured(),
    });
  });

  // Anonymous usage telemetry (no PII or private files)
  router.post('/telemetry/usage', (req, res) => {
    const toolSlug = typeof req.body?.toolSlug === 'string' ? req.body.toolSlug.slice(0, 80) : '';
    if (!toolSlug || !/^[a-z0-9-]+$/i.test(toolSlug)) {
      res.status(400).json({ error: 'Invalid tool identifier.' });
      return;
    }
    const token = extractToken(req);
    const user = verifySessionToken(token);
    const store = readStore();
    store.usageStats.totalRuns += 1;
    if (user) {
      store.usageStats.registeredRuns += 1;
      if (store.users[user.id]) {
        store.users[user.id].lastActiveAt = new Date().toISOString();
      }
    } else {
      store.usageStats.guestRuns += 1;
    }
    store.usageStats.byTool[toolSlug] = (store.usageStats.byTool[toolSlug] || 0) + 1;
    writeStore(store);
    res.json({ recorded: true });
  });

  // Feedback & bug report submission (guest or signed-in)
  router.post('/feedback', (req, res) => {
    const store = readStore();
    if (!store.siteSettings.enableFeedback) {
      res.status(403).json({ error: 'Feedback submissions are currently paused.' });
      return;
    }
    const type = req.body?.type === 'bug' ? 'bug' : 'feedback';
    const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 140) : '';
    const message = typeof req.body?.message === 'string' ? req.body.message.trim().slice(0, 2000) : '';
    const toolSlug = typeof req.body?.toolSlug === 'string' ? req.body.toolSlug.trim().slice(0, 80) : undefined;

    if (!title || !message) {
      res.status(400).json({ error: 'Please provide both a subject and details.' });
      return;
    }

    const token = extractToken(req);
    const user = verifySessionToken(token);

    const item: FeedbackItem = {
      id: `fb_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      type,
      title,
      message,
      toolSlug: toolSlug || undefined,
      userEmail: user?.email,
      userName: user?.name,
      status: 'open',
      createdAt: new Date().toISOString(),
    };
    store.feedbacks = [item, ...store.feedbacks].slice(0, 300);
    writeStore(store);
    res.status(201).json({ submitted: true, id: item.id });
  });

  // Auth endpoints
  router.get('/auth/config', (_req, res) => {
    res.json({
      googleConfigured: isGoogleOAuthConfigured(),
    });
  });

  router.get('/auth/session', (req, res) => {
    const token = extractToken(req);
    const user = verifySessionToken(token);
    if (!user) {
      res.json({ authenticated: false, user: null });
      return;
    }
    res.json({
      authenticated: true,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        avatar: user.avatar,
        role: user.role,
        exp: user.exp,
      },
    });
  });

  router.get('/auth/google/url', (req, res) => {
    if (!isGoogleOAuthConfigured()) {
      res.status(503).json({
        error:
          'Google Sign-In is not configured on this server yet. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in server environment variables.',
      });
      return;
    }
    const clientId = process.env.GOOGLE_CLIENT_ID!.trim();
    const redirectUri = getCallbackUrl(req);
    const state = signOAuthState();
    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: 'openid email profile',
      state,
      prompt: 'select_account',
    });
    res.json({ url: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}` });
  });

  router.get('/auth/google/callback', async (req, res) => {
    if (!isGoogleOAuthConfigured()) {
      res.redirect('/login?error=oauth_not_configured');
      return;
    }
    const code = typeof req.query.code === 'string' ? req.query.code : '';
    const state = typeof req.query.state === 'string' ? req.query.state : '';

    if (!code || !verifyOAuthState(state)) {
      res.redirect('/login?error=invalid_oauth_state');
      return;
    }

    try {
      const redirectUri = getCallbackUrl(req);
      const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code,
          client_id: process.env.GOOGLE_CLIENT_ID!.trim(),
          client_secret: process.env.GOOGLE_CLIENT_SECRET!.trim(),
          redirect_uri: redirectUri,
          grant_type: 'authorization_code',
        }),
      });
      if (!tokenRes.ok) {
        res.redirect('/login?error=token_exchange_failed');
        return;
      }
      const tokenJson = (await tokenRes.json()) as { access_token?: string };
      if (!tokenJson.access_token) {
        res.redirect('/login?error=missing_access_token');
        return;
      }

      const profileRes = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
        headers: { Authorization: `Bearer ${tokenJson.access_token}` },
      });
      if (!profileRes.ok) {
        res.redirect('/login?error=profile_fetch_failed');
        return;
      }
      const profile = (await profileRes.json()) as {
        id?: string;
        email?: string;
        verified_email?: boolean;
        name?: string;
        picture?: string;
      };

      if (!profile.email || !profile.verified_email) {
        res.redirect('/login?error=unverified_email');
        return;
      }

      const role = resolveServerRoleForEmail(profile.email);
      const userId = `usr_${profile.id || Buffer.from(profile.email).toString('hex').slice(0, 16)}`;
      const sessionToken = signSessionToken({
        id: userId,
        email: profile.email,
        name: profile.name || profile.email.split('@')[0],
        avatar: profile.picture,
        role,
      });

      const store = readStore();
      const now = new Date().toISOString();
      const existing = store.users[userId];
      store.users[userId] = {
        id: userId,
        email: profile.email,
        name: profile.name || profile.email.split('@')[0],
        avatar: profile.picture,
        createdAt: existing?.createdAt || now,
        lastActiveAt: now,
        preferences: existing?.preferences || {
          language: 'en',
          theme: 'system',
          favourites: [],
          recentTools: [],
        },
      };
      writeStore(store);

      setSessionCookie(res, sessionToken);
      const exchangeCode = Math.random().toString(36).slice(2) + Date.now().toString(36);
      ONE_TIME_EXCHANGE_CODES.set(exchangeCode, {
        token: sessionToken,
        exp: Date.now() + 60_000,
      });

      res.redirect(`/login?code=${encodeURIComponent(exchangeCode)}`);
    } catch {
      res.redirect('/login?error=oauth_error');
    }
  });

  router.post('/auth/exchange', (req, res) => {
    const code = typeof req.body?.code === 'string' ? req.body.code : '';
    const entry = ONE_TIME_EXCHANGE_CODES.get(code);
    if (!entry || entry.exp < Date.now()) {
      ONE_TIME_EXCHANGE_CODES.delete(code);
      res.status(400).json({ error: 'Sign-in code expired or invalid.' });
      return;
    }
    ONE_TIME_EXCHANGE_CODES.delete(code);
    const user = verifySessionToken(entry.token);
    if (!user) {
      res.status(401).json({ error: 'Invalid session.' });
      return;
    }
    res.json({
      token: entry.token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        avatar: user.avatar,
        role: user.role,
        exp: user.exp,
      },
    });
  });

  router.post('/auth/logout', (req, res) => {
    const token = extractToken(req);
    revokeSessionToken(token);
    clearSessionCookie(res);
    res.json({ loggedOut: true });
  });

  // Protected User Routes
  router.get('/user/preferences', requireAuth, (req: AuthenticatedRequest, res) => {
    const store = readStore();
    const record = store.users[req.sessionUser!.id];
    res.json({
      preferences: record?.preferences || {
        language: 'en',
        theme: 'system',
        favourites: [],
        recentTools: [],
      },
      submissions: store.feedbacks.filter((f) => f.userEmail === req.sessionUser!.email),
    });
  });

  router.put('/user/preferences', requireAuth, (req: AuthenticatedRequest, res) => {
    const store = readStore();
    const user = req.sessionUser!;
    const existing = store.users[user.id] || {
      id: user.id,
      email: user.email,
      name: user.name,
      avatar: user.avatar,
      createdAt: new Date().toISOString(),
      lastActiveAt: new Date().toISOString(),
      preferences: { language: 'en', theme: 'system', favourites: [], recentTools: [] },
    };

    const nextPrefs = {
      language: req.body?.language === 'bn' ? ('bn' as const) : ('en' as const),
      theme: ['light', 'dark', 'system'].includes(req.body?.theme)
        ? (req.body.theme as 'light' | 'dark' | 'system')
        : existing.preferences.theme,
      favourites: Array.isArray(req.body?.favourites)
        ? req.body.favourites.filter((s: unknown) => typeof s === 'string').slice(0, 100)
        : existing.preferences.favourites,
      recentTools: Array.isArray(req.body?.recentTools)
        ? req.body.recentTools.filter((s: unknown) => typeof s === 'string').slice(0, 50)
        : existing.preferences.recentTools,
    };

    existing.preferences = nextPrefs;
    existing.lastActiveAt = new Date().toISOString();
    store.users[user.id] = existing;
    writeStore(store);
    res.json({ preferences: nextPrefs });
  });

  // Private User Drafts (strictly scoped to req.sessionUser.id)
  router.get('/user/drafts', requireAuth, (req: AuthenticatedRequest, res) => {
    const store = readStore();
    const userId = req.sessionUser!.id;
    const toolSlug = typeof req.query.toolSlug === 'string' ? req.query.toolSlug.trim() : '';
    const allDrafts = store.userDrafts[userId] || [];
    const filtered = toolSlug ? allDrafts.filter((d) => d.toolSlug === toolSlug) : allDrafts;
    res.json({ drafts: filtered });
  });

  router.post('/user/drafts', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.sessionUser!.id;
    const toolSlug = typeof req.body?.toolSlug === 'string' ? req.body.toolSlug.trim().slice(0, 80) : '';
    const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 120) : '';
    const rawData = req.body?.data;
    if (!toolSlug || !/^[a-z0-9-]+$/.test(toolSlug)) {
      res.status(400).json({ error: 'Invalid tool identifier.' });
      return;
    }
    if (!title || !rawData || typeof rawData !== 'object' || Array.isArray(rawData)) {
      res.status(400).json({ error: 'Draft title and structured data are required.' });
      return;
    }
    const serializedSize = Buffer.byteLength(JSON.stringify(rawData), 'utf-8');
    if (serializedSize > 300 * 1024) {
      res.status(413).json({ error: 'Draft exceeds the 300 KB limit for synced drafts. Save locally instead.' });
      return;
    }
    const incomingId =
      typeof req.body?.id === 'string' && /^[a-z0-9_-]{6,64}$/i.test(req.body.id)
        ? req.body.id
        : `draft_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    const store = readStore();
    const existingList = store.userDrafts[userId] || [];
    const entry: UserDraftEntry = {
      id: incomingId,
      toolSlug,
      title,
      data: rawData as Record<string, unknown>,
      updatedAt: new Date().toISOString(),
    };
    const nextList = [entry, ...existingList.filter((d) => d.id !== incomingId)].slice(0, 50);
    store.userDrafts[userId] = nextList;
    writeStore(store);
    res.status(201).json({ draft: entry });
  });

  router.delete('/user/drafts/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.sessionUser!.id;
    const id = String(req.params.id || '').trim();
    const store = readStore();
    const existingList = store.userDrafts[userId] || [];
    const nextList = existingList.filter((d) => d.id !== id);
    if (nextList.length === existingList.length) {
      res.status(404).json({ error: 'Draft not found.' });
      return;
    }
    store.userDrafts[userId] = nextList;
    writeStore(store);
    res.json({ deleted: true });
  });

  // Protected Admin Routes (server-side role validation required on every endpoint)
  router.get('/admin/overview', requireAdmin, (_req, res) => {
    const store = readStore();
    const allUsers = Object.values(store.users);
    const activeCutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const activeUsers = allUsers.filter((u) => new Date(u.lastActiveAt).getTime() >= activeCutoff).length;
    const popularTools = Object.entries(store.usageStats.byTool)
      .map(([slug, count]) => ({ slug, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 15);

    res.json({
      totalRegisteredUsers: allUsers.length,
      activeUsers,
      usageStats: store.usageStats,
      popularTools,
      siteSettings: store.siteSettings,
      toolOverrides: store.toolOverrides,
      customTools: store.customTools,
      categoryOverrides: store.categoryOverrides,
      announcements: store.announcements,
      feedbacks: store.feedbacks,
      adminLogs: store.adminLogs,
    });
  });

  router.put('/admin/site-settings', requireAdmin, (req: AuthenticatedRequest, res) => {
    const store = readStore();
    const incoming = req.body ?? {};
    const prev = store.siteSettings;
    store.siteSettings = {
      siteName: typeof incoming.siteName === 'string' ? incoming.siteName.trim().slice(0, 80) || prev.siteName : prev.siteName,
      tagline: typeof incoming.tagline === 'string' ? incoming.tagline.trim().slice(0, 140) || prev.tagline : prev.tagline,
      maintenanceMode: typeof incoming.maintenanceMode === 'boolean' ? incoming.maintenanceMode : prev.maintenanceMode,
      maintenanceMessage:
        typeof incoming.maintenanceMessage === 'string'
          ? incoming.maintenanceMessage.trim().slice(0, 300)
          : prev.maintenanceMessage,
      showPopularSection:
        typeof incoming.showPopularSection === 'boolean' ? incoming.showPopularSection : prev.showPopularSection,
      showRecentlyAddedSection:
        typeof incoming.showRecentlyAddedSection === 'boolean'
          ? incoming.showRecentlyAddedSection
          : prev.showRecentlyAddedSection,
      showFeaturedSection:
        typeof incoming.showFeaturedSection === 'boolean' ? incoming.showFeaturedSection : prev.showFeaturedSection,
      showCategoriesSection:
        typeof incoming.showCategoriesSection === 'boolean'
          ? incoming.showCategoriesSection
          : prev.showCategoriesSection,
      heroTitle:
        typeof incoming.heroTitle === 'string' ? incoming.heroTitle.trim().slice(0, 140) || prev.heroTitle : prev.heroTitle,
      heroSubtitle:
        typeof incoming.heroSubtitle === 'string'
          ? incoming.heroSubtitle.trim().slice(0, 400) || prev.heroSubtitle
          : prev.heroSubtitle,
      enableGuestMode: typeof incoming.enableGuestMode === 'boolean' ? incoming.enableGuestMode : prev.enableGuestMode,
      enableOptionalLogin:
        typeof incoming.enableOptionalLogin === 'boolean' ? incoming.enableOptionalLogin : prev.enableOptionalLogin,
      enableFeedback: typeof incoming.enableFeedback === 'boolean' ? incoming.enableFeedback : prev.enableFeedback,
      privacyStrictLocalProcessing:
        typeof incoming.privacyStrictLocalProcessing === 'boolean'
          ? incoming.privacyStrictLocalProcessing
          : prev.privacyStrictLocalProcessing,
      maxClientFileSizeMb:
        typeof incoming.maxClientFileSizeMb === 'number' &&
        incoming.maxClientFileSizeMb >= 5 &&
        incoming.maxClientFileSizeMb <= 200
          ? Math.round(incoming.maxClientFileSizeMb)
          : prev.maxClientFileSizeMb,
      dataRetentionNotice:
        typeof incoming.dataRetentionNotice === 'string'
          ? incoming.dataRetentionNotice.trim().slice(0, 400)
          : prev.dataRetentionNotice,
    };
    appendAdminLog(store, req.sessionUser!.email, 'UPDATE_SETTINGS', 'siteSettings', 'Updated website settings');
    writeStore(store);
    res.json({ siteSettings: store.siteSettings });
  });

  router.put('/admin/tools/:slug', requireAdmin, (req: AuthenticatedRequest, res) => {
    const slug = String(req.params.slug || '').trim().toLowerCase();
    if (!slug || !/^[a-z0-9-]+$/.test(slug)) {
      res.status(400).json({ error: 'Invalid tool slug.' });
      return;
    }
    const store = readStore();
    const existing = store.toolOverrides[slug] || { slug, enabled: true };
    store.toolOverrides[slug] = {
      slug,
      enabled: typeof req.body?.enabled === 'boolean' ? req.body.enabled : existing.enabled,
      featured: typeof req.body?.featured === 'boolean' ? req.body.featured : existing.featured,
      popular: typeof req.body?.popular === 'boolean' ? req.body.popular : existing.popular,
      recentlyAdded:
        typeof req.body?.recentlyAdded === 'boolean' ? req.body.recentlyAdded : existing.recentlyAdded,
      customName:
        typeof req.body?.customName === 'string' ? req.body.customName.trim().slice(0, 80) : existing.customName,
      customDescription:
        typeof req.body?.customDescription === 'string'
          ? req.body.customDescription.trim().slice(0, 260)
          : existing.customDescription,
      customCategory:
        typeof req.body?.customCategory === 'string'
          ? req.body.customCategory.trim().slice(0, 40)
          : existing.customCategory,
    };
    appendAdminLog(store, req.sessionUser!.email, 'UPDATE_TOOL', slug, `Enabled=${store.toolOverrides[slug].enabled}`);
    writeStore(store);
    res.json({ toolOverride: store.toolOverrides[slug] });
  });

  router.post('/admin/tools', requireAdmin, (req: AuthenticatedRequest, res) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 80) : '';
    const slug = typeof req.body?.slug === 'string' ? req.body.slug.trim().toLowerCase().replace(/[^a-z0-9-]/g, '-') : '';
    const category = typeof req.body?.category === 'string' ? req.body.category.trim() : '';
    const description = typeof req.body?.description === 'string' ? req.body.description.trim().slice(0, 260) : '';
    if (!name || !slug || !category || !description) {
      res.status(400).json({ error: 'Name, slug, category, and description are required.' });
      return;
    }
    const store = readStore();
    if (store.customTools.some((t) => t.slug === slug)) {
      res.status(409).json({ error: 'A custom tool with this slug already exists.' });
      return;
    }
    const entry: CustomToolEntry = {
      slug,
      name,
      nameBn: typeof req.body?.nameBn === 'string' && req.body.nameBn.trim() ? req.body.nameBn.trim().slice(0, 80) : name,
      description,
      descriptionBn:
        typeof req.body?.descriptionBn === 'string' && req.body.descriptionBn.trim()
          ? req.body.descriptionBn.trim().slice(0, 260)
          : description,
      category,
      enabled: req.body?.enabled !== false,
      featured: Boolean(req.body?.featured),
      popular: Boolean(req.body?.popular),
      recentlyAdded: true,
      createdAt: new Date().toISOString(),
    };
    store.customTools = [entry, ...store.customTools];
    appendAdminLog(store, req.sessionUser!.email, 'ADD_CUSTOM_TOOL', slug, `Added ${name}`);
    writeStore(store);
    res.status(201).json({ customTool: entry });
  });

  router.delete('/admin/tools/:slug', requireAdmin, (req: AuthenticatedRequest, res) => {
    const slug = String(req.params.slug || '').trim().toLowerCase();
    const store = readStore();
    const before = store.customTools.length;
    store.customTools = store.customTools.filter((t) => t.slug !== slug);
    if (store.customTools.length === before) {
      res.status(404).json({ error: 'Custom tool not found.' });
      return;
    }
    appendAdminLog(store, req.sessionUser!.email, 'DELETE_CUSTOM_TOOL', slug, 'Removed custom tool entry');
    writeStore(store);
    res.json({ deleted: true });
  });

  router.put('/admin/categories/:slug', requireAdmin, (req: AuthenticatedRequest, res) => {
    const slug = String(req.params.slug || '').trim().toLowerCase();
    if (!slug || !/^[a-z0-9-]+$/.test(slug)) {
      res.status(400).json({ error: 'Invalid category slug.' });
      return;
    }
    const store = readStore();
    const existing = store.categoryOverrides[slug] || { slug, enabled: true };
    store.categoryOverrides[slug] = {
      slug,
      enabled: typeof req.body?.enabled === 'boolean' ? req.body.enabled : existing.enabled,
      customName:
        typeof req.body?.customName === 'string' ? req.body.customName.trim().slice(0, 80) : existing.customName,
      customDescription:
        typeof req.body?.customDescription === 'string'
          ? req.body.customDescription.trim().slice(0, 240)
          : existing.customDescription,
    };
    appendAdminLog(
      store,
      req.sessionUser!.email,
      'UPDATE_CATEGORY',
      slug,
      `Enabled=${store.categoryOverrides[slug].enabled}`,
    );
    writeStore(store);
    res.json({ categoryOverride: store.categoryOverrides[slug] });
  });

  router.post('/admin/announcements', requireAdmin, (req: AuthenticatedRequest, res) => {
    const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 120) : '';
    const message = typeof req.body?.message === 'string' ? req.body.message.trim().slice(0, 400) : '';
    const type = ['info', 'warning', 'success'].includes(req.body?.type) ? req.body.type : 'info';
    if (!title || !message) {
      res.status(400).json({ error: 'Announcement title and message are required.' });
      return;
    }
    const store = readStore();
    const item: Announcement = {
      id: `ann_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title,
      message,
      type,
      active: true,
      createdAt: new Date().toISOString(),
    };
    store.announcements = [item, ...store.announcements];
    appendAdminLog(store, req.sessionUser!.email, 'CREATE_ANNOUNCEMENT', item.id, title);
    writeStore(store);
    res.status(201).json({ announcement: item });
  });

  router.delete('/admin/announcements/:id', requireAdmin, (req: AuthenticatedRequest, res) => {
    const id = String(req.params.id || '');
    const store = readStore();
    store.announcements = store.announcements.filter((a) => a.id !== id);
    appendAdminLog(store, req.sessionUser!.email, 'DELETE_ANNOUNCEMENT', id, 'Deleted announcement');
    writeStore(store);
    res.json({ deleted: true });
  });

  router.patch('/admin/feedback/:id', requireAdmin, (req: AuthenticatedRequest, res) => {
    const id = String(req.params.id || '');
    const store = readStore();
    const target = store.feedbacks.find((f) => f.id === id);
    if (!target) {
      res.status(404).json({ error: 'Feedback item not found.' });
      return;
    }
    if (['open', 'reviewed', 'resolved'].includes(req.body?.status)) {
      target.status = req.body.status;
    }
    if (typeof req.body?.adminNote === 'string') {
      target.adminNote = req.body.adminNote.trim().slice(0, 400);
    }
    appendAdminLog(store, req.sessionUser!.email, 'TRIAGE_FEEDBACK', id, `Status=${target.status}`);
    writeStore(store);
    res.json({ feedback: target });
  });

  return router;
}
