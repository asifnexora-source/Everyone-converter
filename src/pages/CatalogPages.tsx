import React, { useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Search } from 'lucide-react';
import { SeoHead } from '../components/SeoHead';
import { ToolCard } from '../components/ToolCard';
import { searchTools } from '../components/UniversalSearchBar';
import { useApp } from '../context/AppContext';
import { getToolCategories } from '../data/toolRegistry';
import { SEO_BRAND, buildCollectionStructuredData } from '../lib/seo';
import { CategorySlug } from '../types/platform';
import { CategoryIcon, getCategoryAccentStyle } from '../utils/toolIcons';

export const AllToolsPage: React.FC = () => {
  const { t, language, tools, categories } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();
  const query = searchParams.get('q') ?? '';
  const selectedCat = searchParams.get('cat') ?? 'all';
  const parsedPage = Number(searchParams.get('page') ?? '1');
  const page = Number.isFinite(parsedPage) && parsedPage >= 1 ? Math.floor(parsedPage) : 1;
  const perPage = 24;

  const updateParams = (updates: { q?: string; cat?: string; page?: number }) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (updates.q !== undefined) {
          if (updates.q) next.set('q', updates.q);
          else next.delete('q');
        }
        if (updates.cat !== undefined) {
          if (updates.cat && updates.cat !== 'all') next.set('cat', updates.cat);
          else next.delete('cat');
        }
        if (updates.page !== undefined) {
          if (updates.page > 1) next.set('page', String(updates.page));
          else next.delete('page');
        }
        return next;
      },
      { replace: true },
    );
  };

  const filtered = useMemo(() => {
    const byCat =
      selectedCat === 'all'
        ? tools
        : tools.filter((tool) => getToolCategories(tool).includes(selectedCat as CategorySlug));
    if (!query.trim()) return byCat;
    return searchTools(query, byCat, categories, language);
  }, [tools, categories, language, selectedCat, query]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / perPage));
  const safePage = Math.min(page, totalPages);
  const paged = filtered.slice((safePage - 1) * perPage, safePage * perPage);

  return (
    <div className="mx-auto max-w-[1400px] px-4 sm:px-6 lg:px-8 py-10 space-y-6">
      <SeoHead
        title={`All ${tools.length} Free Online Digital Tools — ${SEO_BRAND}`}
        description={`Browse and search ${tools.length} browser-based PDF, image, document, QR, barcode, text, file converter, and calculator tools on ${SEO_BRAND}.`}
        canonicalPath="/tools"
        robots="index, follow"
        structuredData={buildCollectionStructuredData({
          name: `All Tools — ${SEO_BRAND}`,
          description: `Complete directory of ${tools.length} browser-based digital utility tools.`,
          path: '/tools',
          breadcrumbs: [
            { name: 'Home', path: '/' },
            { name: 'All Tools', path: '/tools' },
          ],
        })}
      />
      <div className="space-y-1.5">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
          {t('allToolsTitle')}{' '}
          <span className="text-lg font-medium text-slate-500 dark:text-slate-400 tabular-nums">
            ({tools.length})
          </span>
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">{t('allToolsSubtitle')}</p>
      </div>

      <div className="flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 dark:text-slate-500" />
          <input
            type="search"
            value={query}
            onChange={(e) => {
              updateParams({ q: e.target.value, page: 1 });
            }}
            placeholder={t('searchPlaceholder')}
            className="w-full rounded-xl border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#131221]/90 pl-10 pr-4 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-violet-500 dark:focus:border-violet-400 focus:outline-none focus:ring-2 focus:ring-violet-500/20"
          />
        </div>
        <select
          value={selectedCat}
          onChange={(e) => {
            updateParams({ cat: e.target.value, page: 1 });
          }}
          className="rounded-xl border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#131221]/90 px-3.5 py-2.5 text-sm text-slate-800 dark:text-slate-200 focus:border-violet-500 dark:focus:border-violet-400 focus:outline-none"
        >
          <option value="all">All {categories.length} Categories</option>
          {categories.map((cat) => (
            <option key={cat.slug} value={cat.slug}>
              {language === 'bn' ? cat.nameBn : cat.name}
            </option>
          ))}
        </select>
      </div>

      {paged.length === 0 ? (
        <div className="rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white/95 dark:bg-[#131221]/90 p-10 text-center space-y-3 text-sm text-slate-500 dark:text-slate-400">
          <p>No matching tools found.</p>
          <button
            type="button"
            onClick={() => {
              updateParams({ q: '', cat: 'all', page: 1 });
            }}
            className="text-xs font-medium text-violet-600 dark:text-violet-300 hover:underline"
          >
            Reset filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
          {paged.map((tool) => (
            <ToolCard key={tool.slug} tool={tool} />
          ))}
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
          {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => updateParams({ page: p })}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold tabular-nums transition-colors ${
                p === safePage
                  ? 'bg-violet-600 text-white shadow-sm shadow-violet-600/25'
                  : 'border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#131221]/80 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06]'
              }`}
            >
              {p}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

export const CategoriesPage: React.FC = () => {
  const { t, language, categories, tools } = useApp();
  return (
    <div className="mx-auto max-w-[1400px] px-4 sm:px-6 lg:px-8 py-10 space-y-6">
      <SeoHead
        title={`${categories.length} Digital Tool Categories — ${SEO_BRAND}`}
        description={`Explore ${categories.length} organized tool categories on ${SEO_BRAND}, including PDF, image, document studio, file conversion, QR, text, and calculators.`}
        canonicalPath="/categories"
        robots="index, follow"
        structuredData={buildCollectionStructuredData({
          name: `Categories — ${SEO_BRAND}`,
          description: `Explore ${categories.length} online utility categories on ${SEO_BRAND}.`,
          path: '/categories',
          breadcrumbs: [
            { name: 'Home', path: '/' },
            { name: 'Categories', path: '/categories' },
          ],
        })}
      />
      <div className="space-y-1.5">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
          {t('categoriesTitle')}
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">{t('categoriesSubtitle')}</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {categories.map((cat) => {
          const count = tools.filter((item) => getToolCategories(item).includes(cat.slug)).length;
          const accent = getCategoryAccentStyle(cat.slug);
          return (
            <Link
              key={cat.slug}
              to={`/category/${cat.slug}`}
              className="group rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white/95 dark:bg-[#131221]/90 p-5 hover:border-violet-400/50 dark:hover:border-violet-400/35 hover:bg-white dark:hover:bg-[#18172B] hover:-translate-y-0.5 hover:shadow-lg hover:shadow-violet-950/5 dark:hover:shadow-black/40 transition-all flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between gap-3">
                  <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${accent.iconBg} ${accent.iconText}`}>
                    <CategoryIcon iconName={cat.iconName} className="w-5 h-5" />
                  </span>
                  <span className="rounded-md bg-slate-100 dark:bg-white/[0.06] px-2 py-0.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300 font-mono tabular-nums">
                    {count} {t('activeToolsCount')}
                  </span>
                </div>
                <h2 className="mt-4 text-base font-semibold text-slate-900 dark:text-slate-100 group-hover:text-violet-600 dark:group-hover:text-violet-300 transition-colors">
                  {language === 'bn' ? cat.nameBn : cat.name}
                </h2>
                <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  {language === 'bn' ? cat.descriptionBn : cat.description}
                </p>
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
};

export const CategoryDetailPage: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const { language, categories, tools, t } = useApp();
  const [query, setQuery] = useState('');
  const [sortMode, setSortMode] = useState<'popular' | 'az'>('popular');

  const category = categories.find((c) => c.slug === slug);
  const allCatTools = useMemo(() => {
    if (!slug) return [];
    return tools.filter((item) => getToolCategories(item).includes(slug as CategorySlug));
  }, [tools, slug]);

  const catTools = useMemo(() => {
    let base = query.trim() ? searchTools(query, allCatTools, categories, language) : [...allCatTools];
    if (sortMode === 'az') {
      base = base.sort((a, b) =>
        (language === 'bn' ? a.nameBn : a.name).localeCompare(language === 'bn' ? b.nameBn : b.name),
      );
    } else if (!query.trim()) {
      base = base.sort((a, b) => Number(Boolean(b.popular)) - Number(Boolean(a.popular)));
    }
    return base;
  }, [allCatTools, query, sortMode, categories, language]);

  if (!category) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-16 text-center space-y-4">
        <SeoHead
          title={`Category Not Found — ${SEO_BRAND}`}
          description={`The requested tool category could not be found on ${SEO_BRAND}.`}
          canonicalPath={null}
          robots="noindex, nofollow"
          structuredData={null}
        />
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Category not found</h1>
        <Link to="/categories" className="text-sm font-medium text-violet-600 dark:text-violet-300 hover:underline">
          {t('navCategories')}
        </Link>
      </div>
    );
  }

  const accent = getCategoryAccentStyle(category.slug);

  return (
    <div className="mx-auto max-w-[1400px] px-4 sm:px-6 lg:px-8 py-10 space-y-6">
      <SeoHead
        title={`${category.name} (${allCatTools.length} Online Tools) — ${SEO_BRAND}`}
        description={`${category.description} Explore ${allCatTools.length} browser tools in ${category.name} on ${SEO_BRAND}.`}
        canonicalPath={`/category/${category.slug}`}
        robots="index, follow"
        structuredData={buildCollectionStructuredData({
          name: `${category.name} — ${SEO_BRAND}`,
          description: category.description,
          path: `/category/${category.slug}`,
          breadcrumbs: [
            { name: 'Home', path: '/' },
            { name: 'Categories', path: '/categories' },
            { name: category.name, path: `/category/${category.slug}` },
          ],
        })}
      />
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
        <Link to="/" className="hover:text-slate-900 dark:hover:text-white">
          {t('navHome')}
        </Link>
        <span>/</span>
        <Link to="/categories" className="hover:text-slate-900 dark:hover:text-white">
          {t('navCategories')}
        </Link>
        <span>/</span>
        <span className="font-medium text-slate-800 dark:text-slate-200">
          {language === 'bn' ? category.nameBn : category.name}
        </span>
      </nav>

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200/80 dark:border-white/[0.08] pb-6">
        <div className="flex items-start gap-4">
          <span className={`flex h-12 w-12 items-center justify-center rounded-xl shrink-0 ${accent.iconBg} ${accent.iconText}`}>
            <CategoryIcon iconName={category.iconName} className="w-6 h-6" />
          </span>
          <div className="space-y-1">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              {language === 'bn' ? category.nameBn : category.name}{' '}
              <span className="text-base font-normal text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                ({allCatTools.length})
              </span>
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
              {language === 'bn' ? category.descriptionBn : category.description}
            </p>
          </div>
        </div>
        <Link
          to="/categories"
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#131221]/90 px-3.5 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:border-violet-400/50 hover:text-violet-600 dark:hover:text-violet-300 whitespace-nowrap shrink-0 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          All Categories
        </Link>
      </div>

      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 dark:text-slate-500" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('searchPlaceholder')}
            className="w-full rounded-xl border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#131221]/90 pl-10 pr-4 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-violet-500 dark:focus:border-violet-400 focus:outline-none"
          />
        </div>
        <select
          value={sortMode}
          onChange={(e) => setSortMode(e.target.value as 'popular' | 'az')}
          aria-label="Sort tools"
          className="rounded-xl border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#131221]/90 px-3.5 py-2 text-sm text-slate-800 dark:text-slate-200 focus:border-violet-500 focus:outline-none"
        >
          <option value="popular">Sort: Popular First</option>
          <option value="az">Sort: A – Z</option>
        </select>
      </div>

      {allCatTools.length === 0 ? (
        <div className="rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white/95 dark:bg-[#131221]/90 p-8 text-center space-y-3 text-sm text-slate-500 dark:text-slate-400">
          <p>No tools are currently available in this category.</p>
          <Link
            to="/tools"
            className="inline-block rounded-lg bg-violet-600 px-4 py-2 text-xs font-medium text-white hover:bg-violet-500"
          >
            {t('browseTools')}
          </Link>
        </div>
      ) : catTools.length === 0 ? (
        <div className="rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white/95 dark:bg-[#131221]/90 p-8 text-center space-y-2 text-sm text-slate-500 dark:text-slate-400">
          <p>No tools matched &ldquo;{query}&rdquo; in this category.</p>
          <button
            type="button"
            onClick={() => setQuery('')}
            className="text-xs font-medium text-violet-600 dark:text-violet-300 hover:underline"
          >
            Clear search
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
          {catTools.map((tool) => (
            <ToolCard key={tool.slug} tool={tool} />
          ))}
        </div>
      )}
    </div>
  );
};

export const PopularPage: React.FC = () => {
  const { t, tools } = useApp();
  const list = tools.filter((item) => item.popular);
  return (
    <div className="mx-auto max-w-[1400px] px-4 sm:px-6 lg:px-8 py-10 space-y-6">
      <SeoHead
        title={`Popular Online Tools — ${SEO_BRAND}`}
        description={`Use the most popular free PDF, image, document, QR, barcode, text, and file conversion tools on ${SEO_BRAND}.`}
        canonicalPath="/popular"
        robots="index, follow"
        structuredData={buildCollectionStructuredData({
          name: `Popular Tools — ${SEO_BRAND}`,
          description: `Frequently used browser utilities on ${SEO_BRAND}.`,
          path: '/popular',
          breadcrumbs: [
            { name: 'Home', path: '/' },
            { name: 'Popular Tools', path: '/popular' },
          ],
        })}
      />
      <div className="space-y-1.5">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">{t('popularPageTitle')}</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">{t('popularPageSubtitle')}</p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
        {list.map((tool) => (
          <ToolCard key={tool.slug} tool={tool} />
        ))}
      </div>
    </div>
  );
};

export const FavouritesPage: React.FC = () => {
  const { t, tools, favourites } = useApp();
  const list = tools.filter((item) => favourites.includes(item.slug));
  return (
    <div className="mx-auto max-w-[1400px] px-4 sm:px-6 lg:px-8 py-10 space-y-6">
      <SeoHead
        title={`Favourite Tools — ${SEO_BRAND}`}
        description={`Your locally saved favourite tools on ${SEO_BRAND}.`}
        canonicalPath="/favourites"
        robots="noindex, nofollow"
        structuredData={null}
      />
      <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">{t('favouritesPageTitle')}</h1>
      {list.length === 0 ? (
        <div className="rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white/95 dark:bg-[#131221]/90 p-8 space-y-4">
          <p className="text-sm text-slate-600 dark:text-slate-400">{t('favouritesEmpty')}</p>
          <Link
            to="/tools"
            className="inline-block rounded-xl bg-violet-600 px-4 py-2 text-sm font-medium text-white hover:bg-violet-500 transition-colors"
          >
            {t('browseTools')}
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
          {list.map((tool) => (
            <ToolCard key={tool.slug} tool={tool} />
          ))}
        </div>
      )}
    </div>
  );
};
