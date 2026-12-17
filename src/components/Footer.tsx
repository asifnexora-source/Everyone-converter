import React from 'react';
import { Link } from 'react-router-dom';
import { CATEGORIES } from '../data/toolRegistry';
import { useApp } from '../context/AppContext';
import { PWAInstallButton } from './PWAInstallButton';

export const Footer: React.FC = () => {
  const { t, language, setLanguage, tools } = useApp();

  return (
    <footer className="border-t border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#080810] no-print">
      <div className="mx-auto max-w-[1400px] px-4 sm:px-6 py-12">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-8 lg:gap-10">
          {/* Brand Column */}
          <div className="sm:col-span-2 lg:col-span-4 space-y-4">
            <Link to="/" className="inline-flex items-center gap-2.5 group">
              <img
                src="/icon.svg"
                alt=""
                width={36}
                height={36}
                className="h-9 w-9 rounded-xl shadow-[0_2px_12px_rgba(107,33,216,0.32)] shrink-0"
              />
              <span className="text-base font-bold text-slate-900 dark:text-white font-display group-hover:text-violet-600 dark:group-hover:text-violet-300 transition-colors">
                {t('brandName')}
              </span>
            </Link>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed max-w-sm">
              {t('tagline')} {t('localPrivacyBadge')}
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <PWAInstallButton />
              <button
                type="button"
                onClick={() => setLanguage(language === 'en' ? 'bn' : 'en')}
                className="rounded-lg border border-slate-200 dark:border-white/[0.1] px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors whitespace-nowrap shrink-0"
              >
                {language === 'en' ? 'বাংলা' : 'English'}
              </button>
            </div>
          </div>

          {/* Quick Platform Links */}
          <div className="lg:col-span-2 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-900 dark:text-slate-100">
              {language === 'bn' ? 'প্ল্যাটফর্ম' : 'Platform'}
            </h3>
            <ul className="space-y-2.5 text-sm text-slate-600 dark:text-slate-400">
              <li>
                <Link to="/" className="hover:text-violet-600 dark:hover:text-violet-300 transition-colors">
                  {t('navHome')}
                </Link>
              </li>
              <li>
                <Link to="/tools" className="hover:text-violet-600 dark:hover:text-violet-300 transition-colors">
                  {t('navAllTools')}
                </Link>
              </li>
              <li>
                <Link to="/categories" className="hover:text-violet-600 dark:hover:text-violet-300 transition-colors">
                  {t('navCategories')}
                </Link>
              </li>
              <li>
                <Link to="/popular" className="hover:text-violet-600 dark:hover:text-violet-300 transition-colors">
                  {t('navPopular')}
                </Link>
              </li>
              <li>
                <Link to="/favourites" className="hover:text-violet-600 dark:hover:text-violet-300 transition-colors">
                  {t('navFavourites')}
                </Link>
              </li>
            </ul>
          </div>

          {/* Available Categories */}
          <div className="sm:col-span-2 lg:col-span-4 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-900 dark:text-slate-100">
              {language === 'bn' ? 'সব ক্যাটাগরি' : 'Available Categories'}
            </h3>
            <ul className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm text-slate-600 dark:text-slate-400">
              {CATEGORIES.map((cat) => (
                <li key={cat.slug} className="min-w-0">
                  <Link
                    to={`/category/${cat.slug}`}
                    className="block truncate hover:text-violet-600 dark:hover:text-violet-300 transition-colors"
                  >
                    {language === 'bn' ? cat.nameBn : cat.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Support & Legal */}
          <div className="lg:col-span-2 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-900 dark:text-slate-100">
              {language === 'bn' ? 'সহায়তা ও নীতি' : 'Support & Legal'}
            </h3>
            <ul className="space-y-2.5 text-sm text-slate-600 dark:text-slate-400">
              <li>
                <Link to="/about" className="hover:text-violet-600 dark:hover:text-violet-300 transition-colors">
                  {t('navAbout')}
                </Link>
              </li>
              <li>
                <Link to="/settings#feedback" className="hover:text-violet-600 dark:hover:text-violet-300 transition-colors">
                  {language === 'bn' ? 'যোগাযোগ ও মতামত' : 'Contact & Feedback'}
                </Link>
              </li>
              <li>
                <Link to="/settings" className="hover:text-violet-600 dark:hover:text-violet-300 transition-colors">
                  {t('navSettings')}
                </Link>
              </li>
              <li>
                <Link to="/privacy" className="hover:text-violet-600 dark:hover:text-violet-300 transition-colors">
                  {t('privacyReadMore')}
                </Link>
              </li>
              <li>
                <Link to="/terms" className="hover:text-violet-600 dark:hover:text-violet-300 transition-colors">
                  {t('termsReadMore')}
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 pt-6 border-t border-slate-200 dark:border-white/[0.08] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
          <p>
            © {new Date().getFullYear()} {t('footerRights')}
          </p>
          <p className="tabular-nums">
            {tools.length} {t('activeToolsCount')} · {CATEGORIES.length} {language === 'bn' ? 'ক্যাটাগরি' : 'categories'}
          </p>
        </div>
      </div>
    </footer>
  );
};
