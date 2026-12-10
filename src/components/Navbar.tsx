import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Menu, Monitor, Moon, Search, Settings, Sun, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ThemePreference } from '../types/platform';
import { UniversalSearchBar } from './UniversalSearchBar';

export const Navbar: React.FC = () => {
  const { t, user, authConfigured, publicConfig, theme, setTheme, language, setLanguage } = useApp();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchModalOpen, setSearchModalOpen] = useState(false);

  const navLinks = [
    { to: '/', label: t('navHome') },
    { to: '/tools', label: t('navAllTools') },
    { to: '/categories', label: t('navCategories') },
    { to: '/popular', label: t('navPopular') },
    { to: '/favourites', label: t('navFavourites') },
  ];

  const announcements = publicConfig?.announcements ?? [];
  const maintenanceMode = publicConfig?.siteSettings?.maintenanceMode;

  const isActive = (path: string) =>
    path === '/' ? location.pathname === '/' : location.pathname.startsWith(path);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchModalOpen((v) => !v);
      } else if (e.key === 'Escape') {
        setSearchModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const cycleTheme = () => {
    const order: ThemePreference[] = ['light', 'dark', 'system'];
    const idx = order.indexOf(theme);
    setTheme(order[(idx + 1) % order.length]);
  };

  const ThemeIcon = theme === 'light' ? Sun : theme === 'dark' ? Moon : Monitor;
  const themeLabel =
    theme === 'light' ? t('themeLight') : theme === 'dark' ? t('themeDark') : t('themeSystem');

  // Show Dashboard/Admin when logged in; show Sign In link ONLY when Google OAuth is enabled
  const primaryAction = user
    ? user.role === 'admin'
      ? { to: '/admin', label: t('navAdmin') }
      : { to: '/dashboard', label: t('navDashboard') }
    : authConfigured
    ? { to: '/login', label: t('navSignIn') }
    : null;

  return (
    <>
      {maintenanceMode && user?.role !== 'admin' && (
        <div className="bg-amber-600 text-white text-xs font-medium px-4 py-2 text-center">
          {publicConfig?.siteSettings?.maintenanceMessage ||
            'Scheduled maintenance is currently active.'}
        </div>
      )}

      {announcements.map((ann) => (
        <div
          key={ann.id}
          className={`px-4 py-2 text-xs font-medium text-center border-b ${
            ann.type === 'warning'
              ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-900 dark:text-amber-100 border-amber-200 dark:border-amber-900'
              : ann.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-100 border-emerald-200 dark:border-emerald-900'
              : 'bg-blue-50 dark:bg-blue-950/60 text-blue-900 dark:text-blue-100 border-blue-200 dark:border-blue-900'
          }`}
        >
          <span className="font-semibold">{ann.title}:</span> {ann.message}
        </div>
      ))}

      <header className="sticky top-0 z-40 border-b border-slate-200/80 dark:border-white/[0.08] bg-white/90 dark:bg-[#0B0B14]/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1400px] items-center justify-between gap-4 px-4 sm:px-6 h-16">
          {/* Zone 1: Brand Wordmark */}
          <Link
            to="/"
            className="flex items-center gap-2.5 text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0 font-display"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-indigo-600 text-white text-xs font-bold shadow-[0_2px_12px_rgba(124,58,237,0.35)] shrink-0">
              EC
            </span>
            <span>{t('brandName')}</span>
          </Link>

          {/* Zone 2: Clean Single-Line Nav Links */}
          <nav className="hidden lg:flex items-center gap-6" aria-label="Primary Navigation">
            {navLinks.map((link) => (
              <Link
                key={link.to}
                to={link.to}
                className={`text-sm font-medium transition-colors whitespace-nowrap shrink-0 pb-0.5 border-b-2 ${
                  isActive(link.to)
                    ? 'text-violet-600 dark:text-violet-300 border-violet-600 dark:border-violet-400'
                    : 'text-slate-600 dark:text-slate-300 border-transparent hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {link.label}
              </Link>
            ))}
          </nav>

          {/* Zone 3: Quick Search + Theme + Language + Settings + Conditional Account + Mobile Menu */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSearchModalOpen(true)}
              aria-label="Search tools"
              title="Search tools (Ctrl+K)"
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-white/[0.1] bg-slate-50 dark:bg-white/[0.04] px-2.5 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:border-violet-400/50 dark:hover:border-violet-400/40 hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              <Search className="w-4 h-4" />
              <span className="hidden xl:inline text-slate-400 dark:text-slate-500">Ctrl K</span>
            </button>

            <button
              type="button"
              onClick={cycleTheme}
              aria-label={`Theme: ${themeLabel}`}
              title={`Theme: ${themeLabel}`}
              className="hidden sm:inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-white/[0.04] p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.08] transition-colors shrink-0"
            >
              <ThemeIcon className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setLanguage(language === 'en' ? 'bn' : 'en')}
              aria-label="Switch language"
              className="hidden sm:inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-white/[0.04] px-2.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.08] transition-colors whitespace-nowrap shrink-0"
            >
              {language === 'en' ? 'বাং' : 'EN'}
            </button>

            <Link
              to="/settings"
              aria-label={t('navSettings')}
              title={t('navSettings')}
              className="hidden sm:inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-white/[0.04] p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.08] hover:text-slate-900 dark:hover:text-white transition-colors shrink-0"
            >
              <Settings className="w-4 h-4" />
            </Link>

            {primaryAction && (
              <Link
                to={primaryAction.to}
                className="hidden sm:inline-flex items-center justify-center rounded-lg bg-gradient-to-r from-violet-600 to-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:from-violet-500 hover:to-indigo-500 transition-all whitespace-nowrap shrink-0 shadow-xs"
              >
                {primaryAction.label}
              </Link>
            )}

            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-label="Toggle Menu"
              className="lg:hidden inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-white/[0.1] p-2 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] min-h-[40px] min-w-[40px]"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div className="lg:hidden border-t border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#0B0B14] px-4 py-4 space-y-2">
            {navLinks.map((link) => (
              <Link
                key={link.to}
                to={link.to}
                onClick={() => setMobileOpen(false)}
                className={`block rounded-lg px-3 py-2.5 text-sm font-medium ${
                  isActive(link.to)
                    ? 'bg-slate-100 dark:bg-white/[0.07] text-violet-600 dark:text-violet-300'
                    : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.04]'
                }`}
              >
                {link.label}
              </Link>
            ))}
            <Link
              to="/settings"
              onClick={() => setMobileOpen(false)}
              className="block rounded-lg px-3 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.04]"
            >
              {t('navSettings')}
            </Link>
            <div className="pt-2 border-t border-slate-200 dark:border-white/[0.08] flex items-center gap-2">
              <button
                type="button"
                onClick={cycleTheme}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 dark:border-white/[0.1] px-3 py-2.5 text-xs font-medium"
              >
                <ThemeIcon className="w-4 h-4" />
                <span>{themeLabel}</span>
              </button>
              <button
                type="button"
                onClick={() => setLanguage(language === 'en' ? 'bn' : 'en')}
                className="flex-1 rounded-lg border border-slate-200 dark:border-white/[0.1] px-3 py-2.5 text-xs font-semibold"
              >
                {language === 'en' ? 'বাংলা' : 'English'}
              </button>
            </div>
            {primaryAction && (
              <div className="pt-1">
                <Link
                  to={primaryAction.to}
                  onClick={() => setMobileOpen(false)}
                  className="block w-full text-center rounded-lg bg-gradient-to-r from-violet-600 to-indigo-600 px-4 py-2.5 text-sm font-medium text-white"
                >
                  {primaryAction.label}
                </Link>
              </div>
            )}
          </div>
        )}
      </header>

      {/* Universal Search Modal */}
      {searchModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 backdrop-blur-sm p-4 pt-16 sm:pt-24"
          onClick={() => setSearchModalOpen(false)}
        >
          <div
            className="w-full max-w-2xl rounded-2xl border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#131221] p-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 mb-2 border-b border-slate-100 dark:border-white/[0.08]">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Search All Tools & Categories
              </span>
              <button
                type="button"
                onClick={() => setSearchModalOpen(false)}
                aria-label="Close search"
                className="rounded-md p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <UniversalSearchBar variant="modal" autoFocus onNavigate={() => setSearchModalOpen(false)} />
          </div>
        </div>
      )}
    </>
  );
};
