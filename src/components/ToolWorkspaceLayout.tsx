import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ChevronRight, Eye, Layers, ShieldCheck, Star } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useWorkspaceMode, WorkspaceModeProvider } from '../context/WorkspaceModeContext';
import { getToolCategories } from '../data/toolRegistry';
import { useSmartBack } from '../hooks/useSmartBack';
import { ToolMeta } from '../types/platform';
import { ToolIcon, getCategoryAccentStyle } from '../utils/toolIcons';

interface ToolWorkspaceLayoutProps {
  tool: ToolMeta;
  children: React.ReactNode;
}

const WorkspaceModeSwitcher: React.FC<{ tool: ToolMeta }> = ({ tool }) => {
  const { t, categories, language } = useApp();
  const { mode, setMode } = useWorkspaceMode();
  const accent = getCategoryAccentStyle(tool.category);
  const allCats = getToolCategories(tool)
    .map((slug) => categories.find((c) => c.slug === slug))
    .filter((c): c is NonNullable<typeof c> => Boolean(c));

  return (
    <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-6 no-print">
      <div className="flex items-start gap-3.5 max-w-3xl">
        <div className={`mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${accent.iconBg}`}>
          <ToolIcon tool={tool} className={`w-5 h-5 ${accent.iconText}`} />
        </div>
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
            {allCats.map((cat, idx) => (
              <React.Fragment key={cat.slug}>
                {idx > 0 && <span aria-hidden="true">·</span>}
                <Link
                  to={`/category/${cat.slug}`}
                  className="hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                >
                  {language === 'bn' ? cat.nameBn : cat.name}
                </Link>
              </React.Fragment>
            ))}
          </div>
          <h1
            className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100 font-display"
            style={{ textWrap: 'balance' }}
          >
            {language === 'bn' ? tool.nameBn : tool.name}
          </h1>
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
            {language === 'bn' ? tool.descriptionBn : tool.description}
          </p>
          <div className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-400 pt-0.5">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>
              {tool.localOnly
                ? t('localPrivacyBadge')
                : 'Runs locally where possible; translation uses the configured server API without storing inputs.'}
            </span>
          </div>
        </div>
      </div>

      {/* Mode Switch + Favourite Action */}
      <div className="flex flex-wrap items-center gap-3 shrink-0">
        <div
          role="tablist"
          aria-label="Workspace View Mode"
          className="inline-flex items-center rounded-xl border border-slate-200 dark:border-white/[0.09] bg-slate-100/90 dark:bg-[#0D0C18] p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'original'}
            onClick={() => setMode('original')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-all whitespace-nowrap shrink-0 ${
              mode === 'original'
                ? 'bg-white dark:bg-[#1D1B30] text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>{t('originalVersionLabel')}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'live'}
            onClick={() => setMode('live')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-all whitespace-nowrap shrink-0 ${
              mode === 'live'
                ? 'bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>{t('livePreviewLabel')}</span>
          </button>
        </div>

        <FavouriteButton slug={tool.slug} />
      </div>
    </div>
  );
};

const FavouriteButton: React.FC<{ slug: string }> = ({ slug }) => {
  const { favourites, toggleFavourite, t } = useApp();
  const isFav = favourites.includes(slug);
  return (
    <button
      type="button"
      onClick={() => toggleFavourite(slug)}
      className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
        isFav
          ? 'border-amber-300 dark:border-amber-400/35 bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-200'
          : 'border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#131221] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.07]'
      }`}
    >
      <Star className="w-4 h-4" fill={isFav ? 'currentColor' : 'none'} />
      <span>{isFav ? t('removeFromFavourites') : t('addToFavourites')}</span>
    </button>
  );
};

export const ToolWorkspaceLayout: React.FC<ToolWorkspaceLayoutProps> = ({ tool, children }) => {
  const { language, t, categories } = useApp();
  const handleBack = useSmartBack('/');
  const category = categories.find((c) => c.slug === tool.category);
  const title = language === 'bn' ? tool.nameBn : tool.name;
  const catName = category ? (language === 'bn' ? category.nameBn : category.name) : tool.category;

  const allCats = getToolCategories(tool)
    .map((slug) => categories.find((c) => c.slug === slug))
    .filter((c): c is NonNullable<typeof c> => Boolean(c));

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
  }, [tool.slug]);

  return (
    <WorkspaceModeProvider>
      <div className="mx-auto max-w-[1400px] px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        {/* TOP: Universal Top-Left Back Button + Compact Breadcrumb */}
        <div className="flex flex-wrap items-center justify-between gap-3 no-print">
          <button
            type="button"
            onClick={handleBack}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#131221] px-3.5 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.08] hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 min-h-[40px]"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span>{t('backLabel')}</span>
          </button>

          <nav
            aria-label="Breadcrumb"
            className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 min-w-0"
          >
            <Link to="/" className="hover:text-slate-900 dark:hover:text-white transition-colors">
              {t('navHome')}
            </Link>
            <ChevronRight className="w-3.5 h-3.5 shrink-0" />
            <Link
              to={`/category/${tool.category}`}
              className="hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              {catName}
            </Link>
            <ChevronRight className="w-3.5 h-3.5 shrink-0" />
            <span className="font-medium text-slate-800 dark:text-slate-200 truncate max-w-[200px] sm:max-w-xs">
              {title}
            </span>
          </nav>
        </div>

        {/* Tool Header + Original/Live Switcher */}
        <WorkspaceModeSwitcher tool={tool} />

        {/* MAIN: Dedicated Focused Tool Workspace */}
        <div className="rounded-2xl border border-slate-200/90 dark:border-white/[0.08] bg-white dark:bg-[#131221]/95 p-4 sm:p-6 shadow-xs dark:shadow-[0_12px_40px_rgba(0,0,0,0.4)]">
          {children}
        </div>

        {/* BOTTOM: Essential Tool-Specific Information Only */}
        <div className="border-t border-slate-200 dark:border-white/[0.08] pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 no-print">
          <span>
            <strong className="font-medium text-slate-700 dark:text-slate-200">{title}:</strong>{' '}
            {tool.localOnly
              ? t('localPrivacyBadge')
              : 'Uses hybrid processing cleanly without retaining uploaded documents.'}
          </span>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 shrink-0">
            <span>{language === 'bn' ? 'ক্যাটাগরি:' : 'Category:'}</span>
            {allCats.map((cat, idx) => (
              <React.Fragment key={cat.slug}>
                {idx > 0 && <span aria-hidden="true">·</span>}
                <Link
                  to={`/category/${cat.slug}`}
                  className="font-medium text-slate-700 dark:text-slate-300 hover:text-violet-600 dark:hover:text-violet-300 transition-colors"
                >
                  {language === 'bn' ? cat.nameBn : cat.name}
                </Link>
              </React.Fragment>
            ))}
          </div>
        </div>
      </div>
    </WorkspaceModeProvider>
  );
};
