import React, { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  Cpu,
  LayoutGrid,
  Layers,
  Search,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import { ExploreCategoriesSection } from '../components/ExploreCategoriesSection';
import { SeoHead } from '../components/SeoHead';
import { ToolCard } from '../components/ToolCard';
import { UniversalSearchBar, searchTools } from '../components/UniversalSearchBar';
import { useApp } from '../context/AppContext';
import { getToolCategories } from '../data/toolRegistry';
import { SEO_BRAND, buildHomeStructuredData } from '../lib/seo';
import { CategorySlug } from '../types/platform';
import { CategoryIcon } from '../utils/toolIcons';

const SHORTCUT_SLUGS = [
  'image-to-pdf',
  'pdf-merge',
  'image-compress',
  'text-to-qr',
  'resume-maker',
  'json-formatter',
];

export const HomePage: React.FC = () => {
  const { t, language, tools, categories, favourites, recentTools, publicConfig } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();

  const directoryQuery = searchParams.get('q') ?? '';
  const rawCat = searchParams.get('cat') ?? 'all';
  const directoryCategory: 'all' | CategorySlug =
    rawCat === 'all' || categories.some((c) => c.slug === rawCat)
      ? (rawCat as 'all' | CategorySlug)
      : 'all';

  const setDirectoryQuery = (nextQ: string) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (nextQ) next.set('q', nextQ);
        else next.delete('q');
        return next;
      },
      { replace: true },
    );
  };

  const setDirectoryCategory = (nextCat: 'all' | CategorySlug) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (nextCat !== 'all') next.set('cat', nextCat);
        else next.delete('cat');
        return next;
      },
      { replace: true },
    );
  };

  const categoryCounts = useMemo(() => {
    const map = new Map<CategorySlug, number>();
    for (const c of categories) map.set(c.slug, 0);
    for (const tool of tools) {
      for (const slug of getToolCategories(tool)) {
        map.set(slug, (map.get(slug) ?? 0) + 1);
      }
    }
    return map;
  }, [categories, tools]);

  const favouriteToolObjects = useMemo(() => {
    const map = new Map(tools.map((item) => [item.slug, item]));
    return favourites
      .map((slug) => map.get(slug))
      .filter((item): item is NonNullable<typeof item> => Boolean(item))
      .slice(0, 10);
  }, [favourites, tools]);

  const directoryTools = useMemo(() => {
    const base =
      directoryCategory === 'all'
        ? tools
        : tools.filter((item) => getToolCategories(item).includes(directoryCategory));
    const filtered = directoryQuery.trim()
      ? searchTools(directoryQuery, base, categories, language)
      : base;
    return filtered;
  }, [tools, categories, language, directoryCategory, directoryQuery]);

  const visibleDirectoryTools = useMemo(() => directoryTools.slice(0, 15), [directoryTools]);

  const popularTools = useMemo(() => tools.filter((item) => item.popular).slice(0, 10), [tools]);
  const featuredTools = useMemo(() => tools.filter((item) => item.featured).slice(0, 10), [tools]);

  const recentUsedToolObjects = useMemo(() => {
    const map = new Map(tools.map((item) => [item.slug, item]));
    return recentTools
      .map((slug) => map.get(slug))
      .filter((item): item is NonNullable<typeof item> => Boolean(item))
      .slice(0, 5);
  }, [recentTools, tools]);

  const shortcutTools = useMemo(() => {
    const map = new Map(tools.map((item) => [item.slug, item]));
    return SHORTCUT_SLUGS.map((slug) => map.get(slug)).filter(
      (item): item is NonNullable<typeof item> => Boolean(item),
    );
  }, [tools]);

  const site = publicConfig?.siteSettings;
  const heroTitle = site?.heroTitle && language === 'en' ? site.heroTitle : t('tagline');
  const heroSubtitle =
    site?.heroSubtitle && language === 'en' ? site.heroSubtitle : t('heroSubtitleNew');

  return (
    <div className="space-y-12 pb-16">
      <SeoHead
        title={`${SEO_BRAND} — All Your Digital Tools in One Place`}
        description={`Convert, edit, create, and calculate online with ${tools.length} free privacy-first PDF, image, document, QR, barcode, text, and file tools on ${SEO_BRAND}.`}
        canonicalPath="/"
        robots="index, follow"
        structuredData={buildHomeStructuredData()}
      />
      {/* 2 & 3. Hero Section + Large Universal Search */}
      <section className="border-b border-slate-200/80 dark:border-white/[0.06] bg-white/75 dark:bg-[#0D0C18]/75 backdrop-blur-sm">
        <div className="mx-auto max-w-[1400px] px-4 sm:px-6 py-10 sm:py-14">
          <div className="max-w-4xl space-y-4">
            <p className="text-xs font-semibold tracking-wide text-violet-600 dark:text-violet-300">
              {t('guestBanner')}
            </p>
            <h1
              className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-slate-900 dark:text-white leading-tight font-display"
              style={{ textWrap: 'balance' }}
            >
              {heroTitle}
            </h1>
            <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl">
              {heroSubtitle}
            </p>

            {/* Universal Search */}
            <div className="pt-2 max-w-3xl">
              <UniversalSearchBar variant="hero" />
            </div>

            {/* Quick Tool Shortcuts */}
            {shortcutTools.length > 0 && (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1 text-xs">
                <span className="font-medium text-slate-500 dark:text-slate-400">Quick shortcuts:</span>
                {shortcutTools.map((tool) => (
                  <Link
                    key={tool.slug}
                    to={`/tool/${tool.slug}`}
                    className="font-medium text-slate-700 dark:text-slate-200 hover:text-violet-600 dark:hover:text-violet-300 underline decoration-slate-300 dark:decoration-white/20 underline-offset-4 transition-colors"
                  >
                    {language === 'bn' ? tool.nameBn : tool.name}
                  </Link>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link
                to="/tools"
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-5 py-2.5 text-sm font-medium text-white hover:from-violet-500 hover:to-indigo-500 transition-all shadow-[0_4px_20px_rgba(124,58,237,0.3)] whitespace-nowrap shrink-0"
              >
                <span>{t('heroCtaPrimary')}</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/tool/custom-document-maker"
                className="inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-white/[0.12] bg-white dark:bg-white/[0.04] px-5 py-2.5 text-sm font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/[0.08] transition-colors whitespace-nowrap shrink-0"
              >
                {t('heroCtaSecondary')}
              </Link>
              <a
                href="#categories"
                className="inline-flex items-center gap-1.5 px-3 py-2.5 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-violet-600 dark:hover:text-violet-300 transition-colors whitespace-nowrap"
              >
                <span>Explore {categories.length} Categories</span>
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Favourite Tools */}
      <section aria-labelledby="favourite-tools-heading" className="mx-auto max-w-[1400px] px-4 sm:px-6 space-y-5">
        <div className="flex items-end justify-between gap-4">
          <div className="space-y-1">
            <h2
              id="favourite-tools-heading"
              className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white font-display"
            >
              {t('favouriteToolsTitle')}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {t('favouriteToolsSubtitle')}
            </p>
          </div>
          <Link
            to="/favourites"
            className="text-sm font-medium text-violet-600 dark:text-violet-300 hover:underline whitespace-nowrap shrink-0"
          >
            {favouriteToolObjects.length > 0 ? `View all (${favourites.length})` : t('browseTools')}
          </Link>
        </div>

        {favouriteToolObjects.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
            {favouriteToolObjects.map((tool) => (
              <ToolCard key={tool.slug} tool={tool} />
            ))}
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-slate-200/90 dark:border-white/[0.08] bg-white dark:bg-[#131221]/90 px-5 py-4 shadow-xs dark:shadow-[0_6px_24px_rgba(0,0,0,0.22)]">
            <div className="flex items-start sm:items-center gap-3.5">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200/80 dark:border-amber-400/25 text-amber-500 dark:text-amber-300 shrink-0">
                <Star className="w-4 h-4" />
              </span>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {t('favouritesEmpty')}
              </p>
            </div>
            <Link
              to="/tools"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/[0.12] bg-slate-50 dark:bg-white/[0.04] px-4 py-2 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/[0.08] transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
            >
              <span>{t('browseTools')}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        )}
      </section>

      {/* 5. Explore Categories — 13 Large Horizontal Scrollable Cards */}
      {(site?.showCategoriesSection ?? true) && <ExploreCategoriesSection />}

      {/* 6. Tools Section with Universal Search & Horizontal Category Filter Bar */}
      <section aria-labelledby="tools-directory-heading" className="mx-auto max-w-[1400px] px-4 sm:px-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div className="space-y-1">
            <h2
              id="tools-directory-heading"
              className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white font-display"
            >
              {t('toolsDirectoryTitle')}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {t('toolsDirectorySubtitle')}
            </p>
          </div>
          <Link
            to="/tools"
            className="text-sm font-medium text-violet-600 dark:text-violet-300 hover:underline whitespace-nowrap shrink-0"
          >
            View all {tools.length}
          </Link>
        </div>

        <div className="space-y-3.5">
          <div className="flex flex-col md:flex-row gap-3">
            <div className="relative flex-1 group">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 dark:text-slate-500 group-focus-within:text-violet-600 dark:group-focus-within:text-violet-400 transition-colors" />
              <input
                type="search"
                value={directoryQuery}
                onChange={(e) => setDirectoryQuery(e.target.value)}
                placeholder={t('searchPlaceholder')}
                aria-label="Filter homepage tools"
                className="w-full rounded-xl border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#131221]/90 pl-10 pr-10 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-violet-500/20 focus:border-violet-500 dark:focus:border-violet-400/70 transition-all"
              />
              {directoryQuery && (
                <button
                  type="button"
                  onClick={() => setDirectoryQuery('')}
                  aria-label="Clear search"
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <select
              value={directoryCategory}
              onChange={(e) => setDirectoryCategory(e.target.value as 'all' | CategorySlug)}
              aria-label="Filter tools by category"
              className="rounded-xl border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#131221]/90 px-3.5 py-2.5 text-sm text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-violet-500/20 focus:border-violet-500"
            >
              <option value="all">All {categories.length} Categories</option>
              {categories.map((cat) => (
                <option key={cat.slug} value={cat.slug}>
                  {language === 'bn' ? cat.nameBn : cat.name}
                </option>
              ))}
            </select>
          </div>

          {/* Horizontal Scrollable Category Filter Tabs with Icons + Counts */}
          <div
            role="tablist"
            aria-label="Quick category filters"
            className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={directoryCategory === 'all'}
              onClick={() => setDirectoryCategory('all')}
              className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-medium whitespace-nowrap shrink-0 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 ${
                directoryCategory === 'all'
                  ? 'bg-gradient-to-r from-violet-600 to-indigo-600 text-white border-violet-400/50 shadow-[0_2px_16px_rgba(124,58,237,0.3)]'
                  : 'bg-white dark:bg-white/[0.04] border-slate-200 dark:border-white/[0.09] text-slate-700 dark:text-slate-300 hover:border-violet-400/40 dark:hover:border-white/[0.2] hover:bg-slate-50 dark:hover:bg-white/[0.08]'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
              <span>All</span>
              <span
                className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${
                  directoryCategory === 'all'
                    ? 'bg-white/20 text-white'
                    : 'bg-slate-100 dark:bg-white/[0.08] text-slate-500 dark:text-slate-400'
                }`}
              >
                {tools.length}
              </span>
            </button>

            {categories.map((cat) => {
              const isSelected = directoryCategory === cat.slug;
              const count = categoryCounts.get(cat.slug) ?? 0;
              return (
                <button
                  key={cat.slug}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setDirectoryCategory(cat.slug)}
                  className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-medium whitespace-nowrap shrink-0 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 ${
                    isSelected
                      ? 'bg-gradient-to-r from-violet-600 to-indigo-600 text-white border-violet-400/50 shadow-[0_2px_16px_rgba(124,58,237,0.3)]'
                      : 'bg-white dark:bg-white/[0.04] border-slate-200 dark:border-white/[0.09] text-slate-700 dark:text-slate-300 hover:border-violet-400/40 dark:hover:border-white/[0.2] hover:bg-slate-50 dark:hover:bg-white/[0.08]'
                  }`}
                >
                  <CategoryIcon iconName={cat.iconName} className="w-3.5 h-3.5 shrink-0" />
                  <span>{language === 'bn' ? cat.nameBn : cat.name}</span>
                  <span
                    className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${
                      isSelected
                        ? 'bg-white/20 text-white'
                        : 'bg-slate-100 dark:bg-white/[0.08] text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {visibleDirectoryTools.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#131221]/90 p-10 text-center space-y-3 text-sm text-slate-500 dark:text-slate-400">
            <p>No matching tools found for &ldquo;{directoryQuery}&rdquo;.</p>
            <button
              type="button"
              onClick={() => {
                setDirectoryQuery('');
                setDirectoryCategory('all');
              }}
              className="text-xs font-medium text-violet-600 dark:text-violet-300 hover:underline"
            >
              Reset filters
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
              {visibleDirectoryTools.map((tool) => (
                <ToolCard key={tool.slug} tool={tool} />
              ))}
            </div>
            {directoryTools.length > visibleDirectoryTools.length && (
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 pt-1">
                <span className="tabular-nums">
                  Showing {visibleDirectoryTools.length} of {directoryTools.length} matching tools
                </span>
                <Link
                  to={directoryCategory === 'all' ? '/tools' : `/category/${directoryCategory}`}
                  className="inline-flex items-center gap-1 font-medium text-violet-600 dark:text-violet-300 hover:underline"
                >
                  <span>
                    {directoryCategory === 'all'
                      ? `Open all ${directoryTools.length} tools`
                      : `Open all ${directoryTools.length} in category`}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            )}
          </div>
        )}
      </section>

      {/* 7. Popular Tools */}
      {(site?.showPopularSection ?? true) && (
        <section className="mx-auto max-w-[1400px] px-4 sm:px-6 space-y-6">
          <div className="flex items-end justify-between gap-4">
            <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white font-display">
              {t('popularTools')}
            </h2>
            <Link
              to="/popular"
              className="text-sm font-medium text-violet-600 dark:text-violet-300 hover:underline whitespace-nowrap"
            >
              View all
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
            {popularTools.map((tool) => (
              <ToolCard key={tool.slug} tool={tool} />
            ))}
          </div>
        </section>
      )}

      {/* 8. Featured Tools */}
      {(site?.showFeaturedSection ?? true) && (
        <section className="mx-auto max-w-[1400px] px-4 sm:px-6 space-y-6">
          <div className="flex items-end justify-between gap-4">
            <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white font-display">
              {t('featuredTools')}
            </h2>
            <Link
              to="/tools"
              className="text-sm font-medium text-violet-600 dark:text-violet-300 hover:underline whitespace-nowrap"
            >
              View all {tools.length}
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
            {featuredTools.map((tool) => (
              <ToolCard key={tool.slug} tool={tool} />
            ))}
          </div>
        </section>
      )}

      {/* 9. Recently Used Tools */}
      {recentUsedToolObjects.length > 0 && (
        <section className="mx-auto max-w-[1400px] px-4 sm:px-6 space-y-6">
          <div className="flex items-end justify-between gap-4">
            <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white font-display">
              {t('recentlyUsedSection')}
            </h2>
            <Link
              to="/settings"
              className="text-sm font-medium text-violet-600 dark:text-violet-300 hover:underline whitespace-nowrap"
            >
              Manage history
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
            {recentUsedToolObjects.map((tool) => (
              <ToolCard key={tool.slug} tool={tool} />
            ))}
          </div>
        </section>
      )}

      {/* 10. Why Everything Converter? */}
      <section className="mx-auto max-w-[1400px] px-4 sm:px-6 space-y-6">
        <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white font-display">
          {t('whyChooseTitle')}
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {[
            { icon: Layers, title: t('whyChoose1Title'), desc: t('whyChoose1Desc') },
            { icon: Sparkles, title: t('whyChoose2Title'), desc: t('whyChoose2Desc') },
            { icon: Cpu, title: t('whyChoose3Title'), desc: t('whyChoose3Desc') },
            { icon: ShieldCheck, title: t('whyChoose4Title'), desc: t('whyChoose4Desc') },
            { icon: Smartphone, title: t('whyChoose5Title'), desc: t('whyChoose5Desc') },
          ].map((item) => (
            <div
              key={item.title}
              className="rounded-2xl border border-slate-200/90 dark:border-white/[0.08] bg-white dark:bg-[#131221]/90 p-5 space-y-2.5 shadow-xs dark:shadow-[0_6px_24px_rgba(0,0,0,0.22)]"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-50 dark:bg-violet-500/15 border border-violet-200/70 dark:border-violet-400/25 text-violet-600 dark:text-violet-300">
                <item.icon className="w-4 h-4" />
              </span>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                {item.title}
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                {item.desc}
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
