import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { MessageSquare, Trash2 } from 'lucide-react';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { SeoHead } from '../components/SeoHead';
import { useApp } from '../context/AppContext';
import { CATEGORIES } from '../data/toolRegistry';
import { apiFetch } from '../lib/apiClient';
import { SEO_BRAND, buildWebPageStructuredData } from '../lib/seo';
import { Language, ThemePreference } from '../types/platform';

export const SettingsPage: React.FC = () => {
  const { t, language, setLanguage, theme, setTheme, clearLocalUserData, history, favourites } = useApp();
  const location = useLocation();
  const [cleared, setCleared] = useState(false);

  // Guest / User feedback form
  const [fbType, setFbType] = useState<'feedback' | 'bug'>('feedback');
  const [fbTitle, setFbTitle] = useState('');
  const [fbMessage, setFbMessage] = useState('');
  const [fbStatus, setFbStatus] = useState<string | null>(null);
  const [fbError, setFbError] = useState<string | null>(null);

  useEffect(() => {
    if (location.hash === '#feedback') {
      const el = document.getElementById('feedback');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  }, [location.hash]);

  const submitFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    setFbStatus(null);
    setFbError(null);
    try {
      await apiFetch('/api/feedback', {
        method: 'POST',
        body: JSON.stringify({ type: fbType, title: fbTitle, message: fbMessage }),
      });
      setFbTitle('');
      setFbMessage('');
      setFbStatus(t('feedbackSuccess'));
    } catch (err) {
      setFbError(err instanceof Error ? err.message : 'Failed to submit.');
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 py-10 space-y-8">
      <SeoHead
        title={`Settings & Feedback — ${SEO_BRAND}`}
        description={`Manage language, theme, and local browser preferences on ${SEO_BRAND}.`}
        canonicalPath="/settings"
        robots="noindex, nofollow"
        structuredData={null}
      />
      <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">{t('settingsTitle')}</h1>

      <div className="rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white/95 dark:bg-[#131221]/90 p-6 space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
          <div>
            <label className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-2">{t('languageLabel')}</label>
            <div className="flex gap-2">
              {([
                ['en', 'English'],
                ['bn', 'বাংলা'],
              ] as Array<[Language, string]>).map(([code, label]) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setLanguage(code)}
                  className={`rounded-xl px-4 py-2 text-sm font-medium transition-colors ${
                    language === code
                      ? 'bg-violet-600 text-white shadow-sm shadow-violet-600/25'
                      : 'border border-slate-200 dark:border-white/[0.1] bg-white/60 dark:bg-white/[0.03] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.07]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-2">{t('themeLabel')}</label>
            <div className="flex flex-wrap gap-2">
              {([
                ['light', t('themeLight')],
                ['dark', t('themeDark')],
                ['system', t('themeSystem')],
              ] as Array<[ThemePreference, string]>).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setTheme(mode)}
                  className={`rounded-xl px-4 py-2 text-sm font-medium transition-colors ${
                    theme === mode
                      ? 'bg-violet-600 text-white shadow-sm shadow-violet-600/25'
                      : 'border border-slate-200 dark:border-white/[0.1] bg-white/60 dark:bg-white/[0.03] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.07]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="pt-4 border-t border-slate-200/80 dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">Local Browser Storage</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t('localStorageNotice')} ({favourites.length} favourites · {history.length} history entries)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <PWAInstallButton variant="primary" />
            <button
              type="button"
              onClick={() => {
                void clearLocalUserData().then(() => setCleared(true));
              }}
              className="inline-flex items-center gap-2 rounded-xl border border-red-300 dark:border-red-500/30 px-3.5 py-2 text-xs font-medium text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              {t('clearLocalHistory')}
            </button>
          </div>
        </div>

        {cleared && (
          <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
            Local IndexedDB favourites and history cleared.
          </p>
        )}
      </div>

      {/* Feedback & Bug Report Form */}
      <form
        id="feedback"
        onSubmit={(e) => void submitFeedback(e)}
        className="scroll-mt-24 rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white/95 dark:bg-[#131221]/90 p-6 space-y-4"
      >
        <div className="flex items-center gap-2">
          <MessageSquare className="w-5 h-5 text-violet-600 dark:text-violet-400" />
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">{t('feedbackTitle')}</h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">{t('feedbackType')}</label>
            <select
              value={fbType}
              onChange={(e) => setFbType(e.target.value as 'feedback' | 'bug')}
              className="w-full rounded-xl border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#0D0C17] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-violet-500 focus:outline-none"
            >
              <option value="feedback">{t('feedbackTypeFeedback')}</option>
              <option value="bug">{t('feedbackTypeBug')}</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">{t('feedbackSubject')}</label>
            <input
              type="text"
              required
              value={fbTitle}
              onChange={(e) => setFbTitle(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#0D0C17] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-violet-500 focus:outline-none"
            />
          </div>
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">{t('feedbackMessage')}</label>
          <textarea
            rows={4}
            required
            value={fbMessage}
            onChange={(e) => setFbMessage(e.target.value)}
            className="w-full rounded-xl border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#0D0C17] p-3 text-sm text-slate-900 dark:text-slate-100 focus:border-violet-500 focus:outline-none"
          />
        </div>
        <button
          type="submit"
          className="rounded-xl bg-violet-600 px-5 py-2 text-sm font-medium text-white hover:bg-violet-500 transition-colors shadow-sm shadow-violet-600/25"
        >
          {t('feedbackSubmit')}
        </button>
        {fbStatus && <p className="text-xs text-emerald-600 dark:text-emerald-400">{fbStatus}</p>}
        {fbError && <p className="text-xs text-red-600 dark:text-red-400">{fbError}</p>}
      </form>
    </div>
  );
};

export const AboutPage: React.FC = () => {
  const { tools } = useApp();
  const aboutDesc = `Learn how ${SEO_BRAND} delivers ${tools.length} free browser-based PDF, image, document, QR, text, and file tools without mandatory sign-ups.`;
  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 py-12 space-y-6">
      <SeoHead
        title={`About ${SEO_BRAND} — Privacy-First Digital Utility Suite`}
        description={aboutDesc}
        canonicalPath="/about"
        robots="index, follow"
        structuredData={buildWebPageStructuredData({
          type: 'AboutPage',
          name: `About ${SEO_BRAND}`,
          description: aboutDesc,
          path: '/about',
          breadcrumbs: [
            { name: 'Home', path: '/' },
            { name: 'About', path: '/about' },
          ],
          includeOrganization: true,
        })}
      />
      <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">About Everyone Converter</h1>
      <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed">
        Everyone Converter is a modular digital utility platform built around a simple principle: everyday file, PDF, image, document, QR, text, and calculation tasks should work cleanly in one place without paywalls or mandatory sign-ups.
      </p>
      <div className="rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white/95 dark:bg-[#131221]/90 p-6 space-y-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
        <p><strong>{tools.length} Working Core Tools:</strong> Every published tool performs real processing in your browser using Web Workers, HTML5 Canvas, pdf-lib, pdf.js, JSZip, QRCode, JsBarcode, and ZXing.</p>
        <p><strong>Original + Live Preview Modes:</strong> Switch seamlessly between Original Version controls and real-time Live Preview studios inside supported workspaces without losing functionality.</p>
        <p><strong>Free-First Architecture:</strong> All core browser utilities run in Guest Mode across {CATEGORIES.length} organized categories with zero subscription walls.</p>
      </div>
      <div className="rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white/95 dark:bg-[#131221]/90 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Contact & Feature Suggestions</h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Have a tool request, bug report, or feedback? Send a submission directly without needing an account.
          </p>
        </div>
        <div className="flex flex-wrap gap-3 shrink-0">
          <Link
            to="/categories"
            className="rounded-xl border border-slate-200 dark:border-white/[0.1] px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors"
          >
            Browse Categories
          </Link>
          <Link
            to="/settings#feedback"
            className="rounded-xl bg-violet-600 px-4 py-2 text-sm font-medium text-white hover:bg-violet-500 transition-colors"
          >
            Send Feedback
          </Link>
        </div>
      </div>
    </div>
  );
};

export const PrivacyPage: React.FC = () => {
  const privacyDesc = `Read the ${SEO_BRAND} privacy policy covering local browser file processing, IndexedDB preferences, and optional sign-in handling.`;
  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 py-12 space-y-5 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
      <SeoHead
        title={`Privacy Policy — ${SEO_BRAND}`}
        description={privacyDesc}
        canonicalPath="/privacy"
        robots="index, follow"
        structuredData={buildWebPageStructuredData({
          name: `Privacy Policy — ${SEO_BRAND}`,
          description: privacyDesc,
          path: '/privacy',
          breadcrumbs: [
            { name: 'Home', path: '/' },
            { name: 'Privacy Policy', path: '/privacy' },
          ],
        })}
      />
      <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">Privacy Policy</h1>
      <p>Everyone Converter is designed with a privacy-first browser architecture:</p>
      <div className="rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white/95 dark:bg-[#131221]/90 p-6">
        <ul className="list-disc pl-6 space-y-2.5">
          <li><strong>Local File Processing:</strong> Core image, PDF, Document Studio, QR, barcode, text, calculator, and file utilities process your files directly inside your browser. Your uploaded documents are not transmitted to or stored on our servers.</li>
          <li><strong>Local Preferences & History:</strong> Language, theme, favourite tools, and local tool history entries are stored in your own browser via IndexedDB and localStorage. You can clear all local data at any time from Settings.</li>
          <li><strong>Optional Account Sync:</strong> If you choose to sign in via Google (when enabled on the server), only your account identifier, email, display name, and saved preferences are retained to sync settings across sessions.</li>
          <li><strong>Anonymous Usage Counts:</strong> The platform may record aggregate tool run counts (without file names, file contents, or personal identifiers) to help maintain service reliability.</li>
        </ul>
      </div>
    </div>
  );
};

export const TermsPage: React.FC = () => {
  const termsDesc = `Review the ${SEO_BRAND} terms of service, authorized file processing guidelines, and browser utility usage terms.`;
  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 py-12 space-y-5 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
      <SeoHead
        title={`Terms of Service — ${SEO_BRAND}`}
        description={termsDesc}
        canonicalPath="/terms"
        robots="index, follow"
        structuredData={buildWebPageStructuredData({
          name: `Terms of Service — ${SEO_BRAND}`,
          description: termsDesc,
          path: '/terms',
          breadcrumbs: [
            { name: 'Home', path: '/' },
            { name: 'Terms of Service', path: '/terms' },
          ],
        })}
      />
      <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">Terms of Service</h1>
      <div className="rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white/95 dark:bg-[#131221]/90 p-6">
        <ul className="list-disc pl-6 space-y-2.5">
          <li><strong>Authorized Use Only:</strong> You must own or hold proper authorization for any files, PDFs, signatures, or documents you process or protect with a password.</li>
          <li><strong>Browser Resource Limits:</strong> Client-side processing depends on your device memory and browser capabilities. Maximum file limits are enforced to maintain stability.</li>
          <li><strong>No Warranty:</strong> Utilities are provided on an &ldquo;as is&rdquo; basis. Always verify critical financial, legal, or print-ready documents before final distribution.</li>
        </ul>
      </div>
    </div>
  );
};
