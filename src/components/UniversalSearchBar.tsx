import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Clock, Search, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getToolCategories } from '../data/toolRegistry';
import { CategoryMeta, Language, ToolMeta } from '../types/platform';
import { CategoryIcon, ToolIcon, getCategoryAccentStyle } from '../utils/toolIcons';

const RECENT_SEARCHES_KEY = 'ec_recent_searches';

export function searchTools(
  rawQuery: string,
  tools: ToolMeta[],
  categories: CategoryMeta[],
  language: Language,
): ToolMeta[] {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return [];
  const tokens = q.split(/\s+/).filter(Boolean);
  const catMap = new Map(categories.map((c) => [c.slug, c]));

  const scored: Array<{ tool: ToolMeta; score: number }> = [];

  for (const tool of tools) {
    const nameEn = tool.name.toLowerCase();
    const nameBn = tool.nameBn.toLowerCase();
    const aliases = (tool.aliases || []).map((a) => a.toLowerCase());
    const keywords = tool.keywords.map((k) => k.toLowerCase());
    const catSlugs = getToolCategories(tool);
    const catNames = catSlugs
      .map((s) => catMap.get(s))
      .filter((c): c is CategoryMeta => Boolean(c))
      .flatMap((c) => [c.name.toLowerCase(), c.nameBn.toLowerCase()]);

    const fullHay = `${nameEn} ${nameBn} ${aliases.join(' ')} ${keywords.join(' ')} ${catNames.join(' ')} ${tool.description.toLowerCase()} ${tool.descriptionBn.toLowerCase()}`;

    if (!tokens.every((tok) => fullHay.includes(tok))) continue;

    let score = 0;
    const primaryName = language === 'bn' ? nameBn : nameEn;
    if (primaryName === q || nameEn === q) score += 120;
    else if (primaryName.startsWith(q) || nameEn.startsWith(q)) score += 90;
    else if (nameEn.includes(q) || nameBn.includes(q)) score += 65;

    if (aliases.some((a) => a === q)) score += 100;
    else if (aliases.some((a) => a.startsWith(q))) score += 75;
    else if (aliases.some((a) => a.includes(q))) score += 50;

    if (keywords.some((k) => k === q || k.includes(q))) score += 40;
    if (catNames.some((c) => c.includes(q))) score += 30;
    if (tool.popular) score += 8;
    if (tool.featured) score += 4;

    scored.push({ tool, score });
  }

  return scored.sort((a, b) => b.score - a.score || a.tool.name.localeCompare(b.tool.name)).map((s) => s.tool);
}

export function loadRecentSearches(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_SEARCHES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string').slice(0, 6) : [];
  } catch {
    return [];
  }
}

export function saveRecentSearch(term: string): string[] {
  const clean = term.trim();
  if (!clean || clean.length < 2) return loadRecentSearches();
  const next = [clean, ...loadRecentSearches().filter((s) => s.toLowerCase() !== clean.toLowerCase())].slice(0, 6);
  try {
    localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

interface UniversalSearchBarProps {
  variant?: 'hero' | 'modal';
  autoFocus?: boolean;
  onNavigate?: () => void;
}

export const UniversalSearchBar: React.FC<UniversalSearchBarProps> = ({
  variant = 'hero',
  autoFocus = false,
  onNavigate,
}) => {
  const { t, language, tools, categories } = useApp();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [recentSearches, setRecentSearches] = useState<string[]>(loadRecentSearches);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (autoFocus) {
      inputRef.current?.focus();
    }
  }, [autoFocus]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const matchedTools = useMemo(
    () => searchTools(query, tools, categories, language).slice(0, variant === 'modal' ? 10 : 8),
    [query, tools, categories, language, variant],
  );

  const matchedCategories = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return categories
      .filter((c) => `${c.name} ${c.nameBn} ${c.description}`.toLowerCase().includes(q))
      .slice(0, 3);
  }, [query, categories]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  const flatTargets = useMemo(() => {
    const list: Array<{ type: 'category' | 'tool'; path: string; label: string }> = [];
    for (const c of matchedCategories) {
      list.push({ type: 'category', path: `/category/${c.slug}`, label: c.name });
    }
    for (const tool of matchedTools) {
      list.push({ type: 'tool', path: `/tool/${tool.slug}`, label: tool.name });
    }
    return list;
  }, [matchedCategories, matchedTools]);

  const goToResult = (path: string, recordTerm?: string) => {
    if (recordTerm) {
      setRecentSearches(saveRecentSearch(recordTerm));
    }
    setOpen(false);
    onNavigate?.();
    navigate(path);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open) setOpen(true);
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (flatTargets.length > 0) setActiveIndex((prev) => (prev + 1) % flatTargets.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (flatTargets.length > 0) setActiveIndex((prev) => (prev - 1 + flatTargets.length) % flatTargets.length);
    } else if (e.key === 'Enter') {
      if (flatTargets[activeIndex]) {
        e.preventDefault();
        goToResult(flatTargets[activeIndex].path, query);
      }
    } else if (e.key === 'Escape') {
      setOpen(false);
      onNavigate?.();
    }
  };

  const showSuggestionsPanel =
    variant === 'modal' || (open && (query.trim().length > 0 || recentSearches.length > 0));

  const fallbackSuggestions = ['Image to PDF', 'Compress', 'Photo size', 'Invoice', 'JSON', 'QR'];

  return (
    <div ref={containerRef} className="relative w-full">
      <div className="relative group">
        <Search className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 dark:text-slate-500 group-focus-within:text-violet-600 dark:group-focus-within:text-violet-400 transition-colors" />
        <input
          ref={inputRef}
          type="search"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onKeyDown={handleKeyDown}
          placeholder={t('searchPlaceholder')}
          aria-label={t('searchPlaceholder')}
          className="w-full rounded-xl border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#131221]/90 pl-11 pr-10 py-3.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-violet-500 dark:focus:border-violet-400/70 focus:ring-2 focus:ring-violet-500/15 focus:outline-none shadow-sm dark:shadow-[0_6px_24px_rgba(0,0,0,0.3)] transition-all"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              inputRef.current?.focus();
            }}
            aria-label="Clear search"
            className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {showSuggestionsPanel && (
        <div
          className={`${
            variant === 'modal'
              ? 'mt-3 max-h-[60vh] overflow-y-auto divide-y divide-slate-100 dark:divide-white/[0.06]'
              : 'absolute left-0 right-0 z-30 mt-2 max-h-[420px] overflow-y-auto rounded-xl border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#131221]/95 backdrop-blur-xl shadow-xl divide-y divide-slate-100 dark:divide-white/[0.06]'
          }`}
        >
          {!query.trim() ? (
            <div className="p-4 space-y-3">
              {recentSearches.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
                    <span className="inline-flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5" />
                      Recent Searches
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        localStorage.removeItem(RECENT_SEARCHES_KEY);
                        setRecentSearches([]);
                      }}
                      className="text-[11px] hover:underline"
                    >
                      Clear
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {recentSearches.map((term) => (
                      <button
                        key={term}
                        type="button"
                        onClick={() => {
                          setQuery(term);
                          inputRef.current?.focus();
                        }}
                        className="rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 px-2.5 py-1 text-xs text-slate-700 dark:text-slate-200 hover:border-blue-500"
                      >
                        {term}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Try searching</div>
                <div className="flex flex-wrap gap-2">
                  {fallbackSuggestions.map((term) => (
                    <button
                      key={term}
                      type="button"
                      onClick={() => {
                        setQuery(term);
                        inputRef.current?.focus();
                      }}
                      className="rounded-md border border-slate-200 dark:border-slate-800 px-2.5 py-1 text-xs text-slate-600 dark:text-slate-300 hover:border-blue-500 hover:text-blue-600 dark:hover:text-blue-400"
                    >
                      {term}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : matchedTools.length === 0 && matchedCategories.length === 0 ? (
            <div className="p-5 space-y-3 text-sm">
              <p className="text-slate-600 dark:text-slate-300">
                No tools found matching &ldquo;<span className="font-medium">{query}</span>&rdquo;.
              </p>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="text-slate-500">Suggested searches:</span>
                {fallbackSuggestions.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setQuery(s)}
                    className="rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1 hover:border-blue-500 hover:text-blue-600 dark:hover:text-blue-400"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <>
              {matchedCategories.length > 0 && (
                <div className="p-2 space-y-1">
                  <div className="px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Categories
                  </div>
                  {matchedCategories.map((cat, idx) => {
                    const accent = getCategoryAccentStyle(cat.slug);
                    const isFocused = activeIndex === idx;
                    return (
                      <button
                        key={cat.slug}
                        type="button"
                        onClick={() => goToResult(`/category/${cat.slug}`, query)}
                        className={`w-full flex items-center justify-between gap-3 rounded-lg px-3 py-2 text-left transition-colors ${
                          isFocused
                            ? 'bg-blue-50 dark:bg-blue-950/50'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className={`flex h-8 w-8 items-center justify-center rounded-lg shrink-0 ${accent.iconBg} ${accent.iconText}`}>
                            <CategoryIcon iconName={cat.iconName} className="w-4 h-4" />
                          </span>
                          <div className="min-w-0">
                            <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                              {language === 'bn' ? cat.nameBn : cat.name}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                              Category · {tools.filter((tl) => getToolCategories(tl).includes(cat.slug)).length} tools
                            </div>
                          </div>
                        </div>
                        <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
                      </button>
                    );
                  })}
                </div>
              )}

              {matchedTools.length > 0 && (
                <div className="p-2 space-y-1">
                  <div className="px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Tools ({matchedTools.length})
                  </div>
                  {matchedTools.map((tool, idx) => {
                    const globalIdx = matchedCategories.length + idx;
                    const isFocused = activeIndex === globalIdx;
                    const accent = getCategoryAccentStyle(tool.category);
                    const primaryCat = categories.find((c) => c.slug === tool.category);
                    return (
                      <button
                        key={tool.slug}
                        type="button"
                        onClick={() => goToResult(`/tool/${tool.slug}`, query)}
                        className={`w-full flex items-center justify-between gap-3 rounded-lg px-3 py-2 text-left transition-colors ${
                          isFocused
                            ? 'bg-blue-50 dark:bg-blue-950/50'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className={`flex h-8 w-8 items-center justify-center rounded-lg shrink-0 ${accent.iconBg} ${accent.iconText}`}>
                            <ToolIcon tool={tool} className="w-4 h-4" />
                          </span>
                          <div className="min-w-0">
                            <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                              {language === 'bn' ? tool.nameBn : tool.name}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                              {primaryCat ? (language === 'bn' ? primaryCat.nameBn : primaryCat.name) : tool.category}
                              {' · '}
                              {language === 'bn' ? tool.descriptionBn : tool.description}
                            </div>
                          </div>
                        </div>
                        <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="px-4 py-2.5 flex items-center justify-between text-xs bg-slate-50/70 dark:bg-slate-950/50">
                <span className="text-slate-500">Use ↑↓ arrows & Enter to open</span>
                <Link
                  to="/tools"
                  onClick={() => {
                    setOpen(false);
                    onNavigate?.();
                  }}
                  className="font-medium text-blue-600 dark:text-blue-400 hover:underline"
                >
                  View all {tools.length} tools
                </Link>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};
