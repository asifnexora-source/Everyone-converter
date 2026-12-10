# Everything Converter

**All Your Digital Tools in One Place.**

Everything Converter is a modular, privacy-first digital utility platform built with React, TypeScript, Tailwind CSS, Vite PWA, and Express (with Netlify Functions v2 compatibility).

## Core Architecture

- **Guest Mode First**: All 75+ core tools work without sign-in or accounts. Preferences, favourites, and tool history are stored locally in IndexedDB and `localStorage`.
- **Browser-Local Processing**: Image tools, PDF tools, Document Studio, QR/Barcode Studio, Text tools, Calculators, and File Converters execute locally using HTML5 Canvas, Web Workers (`OffscreenCanvas`), `@cantoo/pdf-lib`, `pdfjs-dist`, `jszip`, `qrcode`, `jsbarcode`, `jsqr`, and `@zxing/library`.
- **Lazy Code Splitting**: Individual tool engines and heavy libraries load dynamically on demand when opening a tool route (`/tool/:slug`), keeping the homepage fast.
- **Bilingual & Dual Theme**: Full English and বাংলা (`bn`) translation support alongside Light, Dark, and System themes.
- **PWA Support**: Configured with `vite-plugin-pwa`, Web App Manifest, 192x192 / 512x512 / maskable PNG icons, Apple touch icon, offline fallback (`/offline.html`), and in-app install UI.

## Local Installation

```bash
npm install
cp .env.example .env
npm run dev
```

The development server runs on `http://localhost:3000`.

## Optional Google Sign-In & Admin Role Setup

By default, Everything Converter operates in **Guest Mode** with zero credentials required.

To enable optional Google Sign-In and server-verified Admin access:

1. Create OAuth 2.0 credentials in Google Cloud Console.
2. Add your authorized redirect URI:
   - Local: `http://localhost:3000/api/auth/google/callback`
   - Production: `https://<your-domain>/api/auth/google/callback`
3. Configure environment variables on the server (never in frontend `VITE_*` variables):
   - `GOOGLE_CLIENT_ID`
   - `GOOGLE_CLIENT_SECRET`
   - `ADMIN_EMAILS` (comma-separated verified Google emails granted admin access, e.g., `admin@example.com`)
   - `SESSION_SECRET` (32+ random characters for HMAC-SHA256 session signing)
   - `APP_URL` (your deployed origin URL)

### Security Model

- The `/login` screen is identical for all users and never discloses or lets the browser select account roles.
- Roles (`user` vs `admin`) are assigned strictly on the server after verifying Google OAuth tokens against `ADMIN_EMAILS`.
- Protected `/api/admin/*` endpoints verify signed session tokens and check `role === 'admin'` on every request.
- Note on persistence: Local Node deployments persist platform settings, feedback, and usage telemetry in `data/platform-store.json`. Serverless environments with ephemeral filesystems (such as Netlify Functions) require an external database (e.g., PostgreSQL or Firestore) for durable cross-invocation storage.

## Netlify Deployment

1. Connect the repository to Netlify (`netlify.toml` is preconfigured).
2. Build command: `npm run build` · Publish directory: `dist` · Functions directory: `netlify/functions`.
3. Add server environment variables (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `ADMIN_EMAILS`, `SESSION_SECRET`, `APP_URL`) in Netlify Site Settings -> Environment Variables.

## Verification & Testing

```bash
npm run lint     # TypeScript check (tsc --noEmit)
npm run build    # Production Vite + PWA bundle
```
