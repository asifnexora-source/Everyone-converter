import React, { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { LogOut, Trash2 } from 'lucide-react';
import { SeoHead } from '../components/SeoHead';
import { ToolCard } from '../components/ToolCard';
import { useApp } from '../context/AppContext';
import { apiFetch } from '../lib/apiClient';
import { SEO_BRAND } from '../lib/seo';
import { Language, ThemePreference } from '../types/platform';

interface UserSubmission {
  id: string;
  type: 'feedback' | 'bug';
  title: string;
  status: string;
  createdAt: string;
}

export const UserDashboardPage: React.FC = () => {
  const {
    t,
    user,
    authLoading,
    logout,
    tools,
    favourites,
    recentTools,
    history,
    language,
    setLanguage,
    theme,
    setTheme,
    clearLocalUserData,
  } = useApp();

  const [submissions, setSubmissions] = useState<UserSubmission[]>([]);
  const [fbType, setFbType] = useState<'feedback' | 'bug'>('feedback');
  const [fbTitle, setFbTitle] = useState('');
  const [fbMessage, setFbMessage] = useState('');
  const [fbNotice, setFbNotice] = useState<string | null>(null);

  const loadSubmissions = async () => {
    try {
      const res = await apiFetch<{ submissions: UserSubmission[] }>('/api/user/preferences');
      setSubmissions(res.submissions || []);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (user) void loadSubmissions();
  }, [user]);

  if (authLoading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-16 text-sm text-slate-500">
        <SeoHead
          title={`Dashboard — ${SEO_BRAND}`}
          description={`User account dashboard on ${SEO_BRAND}.`}
          canonicalPath="/dashboard"
          robots="noindex, nofollow"
          structuredData={null}
        />
        Loading account...
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  const recentToolObjs = recentTools
    .map((slug) => tools.find((item) => item.slug === slug))
    .filter((item): item is NonNullable<typeof item> => Boolean(item))
    .slice(0, 6);

  const favToolObjs = tools.filter((item) => favourites.includes(item.slug));

  const submitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    setFbNotice(null);
    try {
      await apiFetch('/api/feedback', {
        method: 'POST',
        body: JSON.stringify({ type: fbType, title: fbTitle, message: fbMessage }),
      });
      setFbTitle('');
      setFbMessage('');
      setFbNotice(t('feedbackSuccess'));
      void loadSubmissions();
    } catch (err) {
      setFbNotice(err instanceof Error ? err.message : 'Submission failed.');
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-10 space-y-10">
      <SeoHead
        title={`Dashboard — ${SEO_BRAND}`}
        description={`User account dashboard on ${SEO_BRAND}.`}
        canonicalPath="/dashboard"
        robots="noindex, nofollow"
        structuredData={null}
      />
      {/* User Profile Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <div className="flex items-center gap-4">
          {user.avatar ? (
            <img
              src={user.avatar}
              alt={user.name}
              className="h-14 w-14 rounded-full object-cover border border-slate-200 dark:border-slate-700"
              referrerPolicy="no-referrer"
            />
          ) : (
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-blue-600 text-lg font-bold text-white">
              {user.name.slice(0, 1).toUpperCase()}
            </div>
          )}
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">{user.name}</h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">{user.email}</p>
            <p className="text-xs text-slate-400 mt-0.5">
              Session valid until {new Date(user.exp * 1000).toLocaleString()}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void logout()}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-800 self-start"
        >
          <LogOut className="w-4 h-4" />
          {t('logout')}
        </button>
      </div>

      {/* Recently Used Tools */}
      <section className="space-y-4">
        <h2 className="text-lg font-semibold">{t('recentToolsTitle')}</h2>
        {recentToolObjs.length === 0 ? (
          <p className="text-sm text-slate-500">No recent tools yet. Open any tool to get started.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {recentToolObjs.map((tool) => (
              <ToolCard key={tool.slug} tool={tool} />
            ))}
          </div>
        )}
      </section>

      {/* Favourite Tools */}
      <section className="space-y-4">
        <h2 className="text-lg font-semibold">{t('favouritesPageTitle')}</h2>
        {favToolObjs.length === 0 ? (
          <p className="text-sm text-slate-500">{t('favouritesEmpty')}</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {favToolObjs.map((tool) => (
              <ToolCard key={tool.slug} tool={tool} />
            ))}
          </div>
        )}
      </section>

      {/* Local Tool History & Personal Settings */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold">{t('toolHistoryTitle')}</h2>
            {history.length > 0 && (
              <button
                type="button"
                onClick={() => void clearLocalUserData()}
                className="inline-flex items-center gap-1 text-xs text-red-600 hover:underline"
              >
                <Trash2 className="w-3.5 h-3.5" /> Clear
              </button>
            )}
          </div>
          {history.length === 0 ? (
            <p className="text-sm text-slate-500">No tool runs recorded yet.</p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {history.slice(0, 10).map((item) => (
                <li key={item.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <Link to={`/tool/${item.toolSlug}`} className="font-medium text-blue-600 dark:text-blue-400 hover:underline">
                      {item.toolName}
                    </Link>
                    <p className="text-slate-500 truncate">{item.summary}</p>
                  </div>
                  <span className="font-mono text-slate-400 tabular-nums shrink-0">
                    {new Date(item.timestamp).toLocaleDateString()}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Personal, Language, Theme & Account Settings */}
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
          <h2 className="text-base font-semibold">Personal & Account Settings</h2>
          <div>
            <label className="block text-xs font-medium mb-1.5">{t('languageLabel')}</label>
            <div className="flex gap-2">
              {(['en', 'bn'] as Language[]).map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => setLanguage(l)}
                  className={`rounded-lg px-3.5 py-1.5 text-xs font-medium ${
                    language === l ? 'bg-blue-600 text-white' : 'border border-slate-300 dark:border-slate-700'
                  }`}
                >
                  {l === 'en' ? 'English' : 'বাংলা'}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1.5">{t('themeLabel')}</label>
            <div className="flex gap-2">
              {(['light', 'dark', 'system'] as ThemePreference[]).map((th) => (
                <button
                  key={th}
                  type="button"
                  onClick={() => setTheme(th)}
                  className={`rounded-lg px-3.5 py-1.5 text-xs font-medium capitalize ${
                    theme === th ? 'bg-blue-600 text-white' : 'border border-slate-300 dark:border-slate-700'
                  }`}
                >
                  {th}
                </button>
              ))}
            </div>
          </div>
        </section>
      </div>

      {/* Feedback & Bug Reporting */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
        <h2 className="text-base font-semibold">{t('feedbackTitle')}</h2>
        <form onSubmit={(e) => void submitReport(e)} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium mb-1">{t('feedbackType')}</label>
            <select
              value={fbType}
              onChange={(e) => setFbType(e.target.value as 'feedback' | 'bug')}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            >
              <option value="feedback">{t('feedbackTypeFeedback')}</option>
              <option value="bug">{t('feedbackTypeBug')}</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">{t('feedbackSubject')}</label>
            <input
              type="text"
              required
              value={fbTitle}
              onChange={(e) => setFbTitle(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium mb-1">{t('feedbackMessage')}</label>
            <textarea
              rows={3}
              required
              value={fbMessage}
              onChange={(e) => setFbMessage(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 p-3 text-sm"
            />
          </div>
          <div className="sm:col-span-2 flex items-center gap-4">
            <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700">
              {t('feedbackSubmit')}
            </button>
            {fbNotice && <span className="text-xs text-emerald-600 dark:text-emerald-400">{fbNotice}</span>}
          </div>
        </form>

        {submissions.length > 0 && (
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
            <div className="text-xs font-semibold text-slate-500">Your Submissions</div>
            {submissions.map((sub) => (
              <div key={sub.id} className="flex items-center justify-between text-xs py-1">
                <span>
                  [{sub.type.toUpperCase()}] {sub.title}
                </span>
                <span className="capitalize text-slate-500">{sub.status}</span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
