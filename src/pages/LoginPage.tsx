import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, ArrowRight, Loader2 } from 'lucide-react';
import { SeoHead } from '../components/SeoHead';
import { useApp } from '../context/AppContext';
import { apiFetch, setMemoryAuthToken } from '../lib/apiClient';
import { SEO_BRAND } from '../lib/seo';
import { AuthUser } from '../types/platform';

export const LoginPage: React.FC = () => {
  const { t, user, authLoading, authConfigured, refreshSession } = useApp();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [loadingOAuth, setLoadingOAuth] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Redirect already-authenticated sessions by server-determined role
  useEffect(() => {
    if (!authLoading && user) {
      navigate(user.role === 'admin' ? '/admin' : '/dashboard', { replace: true });
    }
  }, [authLoading, user, navigate]);

  // Handle OAuth callback code exchange
  useEffect(() => {
    const code = searchParams.get('code');
    const errParam = searchParams.get('error');
    if (errParam) {
      setError(`Sign-in could not be completed (${errParam.replace(/_/g, ' ')}).`);
      return;
    }
    if (!code) return;

    let cancelled = false;
    setLoadingOAuth(true);
    void (async () => {
      try {
        const res = await apiFetch<{ token: string; user: AuthUser }>('/api/auth/exchange', {
          method: 'POST',
          body: JSON.stringify({ code }),
        });
        if (cancelled) return;
        setMemoryAuthToken(res.token);
        const verified = await refreshSession();
        if (verified) {
          navigate(verified.role === 'admin' ? '/admin' : '/dashboard', { replace: true });
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Authentication failed.');
        }
      } finally {
        if (!cancelled) setLoadingOAuth(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [searchParams, refreshSession, navigate]);

  const startGoogleSignIn = async () => {
    setError(null);
    setLoadingOAuth(true);
    try {
      const data = await apiFetch<{ url: string }>('/api/auth/google/url');
      window.location.assign(data.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to initiate Google Sign-In.');
      setLoadingOAuth(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <SeoHead
        title={`Sign In — ${SEO_BRAND}`}
        description={`Optional account sign-in for ${SEO_BRAND}.`}
        canonicalPath="/login"
        robots="noindex, nofollow"
        structuredData={null}
      />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 space-y-6">
        <div className="space-y-2 text-center">
          <img
            src="/icon.svg"
            alt=""
            width={44}
            height={44}
            className="mx-auto h-11 w-11 rounded-lg"
            referrerPolicy="no-referrer"
          />
          <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            {t('loginTitle')}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            {t('loginSubtitle')}
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 p-3 text-xs text-red-800 dark:text-red-200"
          >
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {authConfigured ? (
          <button
            type="button"
            disabled={loadingOAuth}
            onClick={() => void startGoogleSignIn()}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 dark:bg-blue-600 px-4 py-3 text-sm font-medium text-white hover:opacity-95 disabled:opacity-60 transition-opacity"
          >
            {loadingOAuth && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{t('continueWithGoogle')}</span>
          </button>
        ) : (
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            <div className="font-semibold text-slate-900 dark:text-slate-100">
              {t('oauthNotConfiguredTitle')}
            </div>
            <p>{t('oauthNotConfiguredDesc')}</p>
          </div>
        )}

        <div className="pt-2 border-t border-slate-200 dark:border-slate-800 text-center">
          <Link
            to="/tools"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-600 dark:text-blue-400 hover:underline"
          >
            <span>{t('continueAsGuest')}</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>
    </div>
  );
};
