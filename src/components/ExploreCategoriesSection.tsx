import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getToolCategories } from '../data/toolRegistry';
import { CategoryIcon, getCategoryAccentStyle } from '../utils/toolIcons';

export const ExploreCategoriesSection: React.FC = () => {
  const { t, language, categories, tools } = useApp();
  const scrollRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);

  const categoryCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const cat of categories) {
      counts.set(cat.slug, 0);
    }
    for (const tool of tools) {
      for (const slug of getToolCategories(tool)) {
        counts.set(slug, (counts.get(slug) ?? 0) + 1);
      }
    }
    return counts;
  }, [categories, tools]);

  const updateScrollButtons = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const { scrollLeft, scrollWidth, clientWidth } = el;
    setCanScrollLeft(scrollLeft > 4);
    setCanScrollRight(scrollLeft + clientWidth < scrollWidth - 4);
  }, []);

  useEffect(() => {
    updateScrollButtons();
    const el = scrollRef.current;
    if (!el) return;

    el.addEventListener('scroll', updateScrollButtons, { passive: true });
    let resizeObserver: ResizeObserver | undefined;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(updateScrollButtons);
      resizeObserver.observe(el);
    } else {
      window.addEventListener('resize', updateScrollButtons);
    }

    return () => {
      el.removeEventListener('scroll', updateScrollButtons);
      if (resizeObserver) {
        resizeObserver.disconnect();
      } else {
        window.removeEventListener('resize', updateScrollButtons);
      }
    };
  }, [updateScrollButtons, categories.length]);

  const scrollByStep = useCallback((direction: -1 | 1) => {
    const el = scrollRef.current;
    if (!el) return;
    const step = Math.max(240, Math.round(el.clientWidth * 0.72));
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollBy({
      left: direction * step,
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
    });
  }, []);

  return (
    <section
      id="categories"
      aria-labelledby="explore-categories-heading"
      className="mx-auto max-w-[1400px] px-4 sm:px-6 space-y-5 scroll-mt-20"
    >
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h2
            id="explore-categories-heading"
            className="text-2xl sm:text-[26px] font-bold tracking-tight text-slate-900 dark:text-white font-display"
          >
            {t('toolCategories')}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            {t('exploreCategoriesSubtitle')}
          </p>
        </div>

        <div className="flex items-center gap-3 self-start sm:self-auto shrink-0">
          <div className="hidden md:flex items-center gap-1.5" role="group" aria-label="Scroll categories">
            <button
              type="button"
              onClick={() => scrollByStep(-1)}
              disabled={!canScrollLeft}
              aria-label="Scroll categories left"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#131221] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.08] disabled:opacity-35 disabled:pointer-events-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => scrollByStep(1)}
              disabled={!canScrollRight}
              aria-label="Scroll categories right"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#131221] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.08] disabled:opacity-35 disabled:pointer-events-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <Link
            to="/categories"
            className="inline-flex items-center gap-1 text-sm font-medium text-violet-600 dark:text-violet-300 hover:underline whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 rounded-md px-1 py-0.5"
          >
            <span>
              {language === 'bn' ? `সব ${categories.length}টি দেখুন` : `View all ${categories.length}`}
            </span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      {/* Horizontal Scroll Track with Subtle Edge Fade Indicators */}
      <div className="relative">
        {canScrollLeft && (
          <div
            aria-hidden="true"
            className="hidden md:block pointer-events-none absolute inset-y-0 left-0 z-10 w-8 bg-gradient-to-r from-[#F8F9FC] dark:from-[#090912] to-transparent"
          />
        )}
        {canScrollRight && (
          <div
            aria-hidden="true"
            className="hidden md:block pointer-events-none absolute inset-y-0 right-0 z-10 w-10 bg-gradient-to-l from-[#F8F9FC] dark:from-[#090912] to-transparent"
          />
        )}

        <div
          ref={scrollRef}
          tabIndex={0}
          role="region"
          aria-label="Tool categories carousel"
          className="flex flex-nowrap items-stretch gap-4 overflow-x-auto no-scrollbar scroll-smooth snap-x snap-mandatory py-1.5 -my-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 rounded-2xl"
        >
          {categories.map((cat) => {
            const count = categoryCounts.get(cat.slug) ?? 0;
            const accent = getCategoryAccentStyle(cat.slug);
            const title = language === 'bn' ? cat.nameBn : cat.name;
            const desc = language === 'bn' ? cat.descriptionBn : cat.description;

            return (
              <Link
                key={cat.slug}
                to={`/category/${cat.slug}`}
                className="group snap-start shrink-0 w-[205px] sm:w-[214px] min-h-[244px] flex flex-col justify-between rounded-2xl border border-slate-200/90 dark:border-white/[0.08] bg-white dark:bg-[#131221]/90 p-5 shadow-[0_2px_10px_rgba(15,23,42,0.03)] dark:shadow-[0_6px_24px_rgba(0,0,0,0.28)] hover:shadow-md dark:hover:shadow-[0_14px_34px_rgba(0,0,0,0.45)] hover:border-violet-400/50 dark:hover:border-violet-400/35 hover:bg-slate-50/40 dark:hover:bg-[#18172B] hover:-translate-y-0.5 transition-all duration-200 motion-reduce:transition-none motion-reduce:hover:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#090912]"
              >
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <span
                      className={`flex h-11 w-11 items-center justify-center rounded-xl transition-transform duration-200 group-hover:scale-105 motion-reduce:transform-none ${accent.iconBg} ${accent.iconText}`}
                    >
                      <CategoryIcon iconName={cat.iconName} className="w-5 h-5" />
                    </span>
                  </div>

                  <h3 className="mt-4 text-base font-semibold tracking-tight text-slate-900 dark:text-white group-hover:text-violet-600 dark:group-hover:text-violet-300 transition-colors leading-snug">
                    {title}
                  </h3>

                  <p className="mt-1.5 text-xs sm:text-[13px] text-slate-600 dark:text-slate-400 line-clamp-3 leading-relaxed">
                    {desc}
                  </p>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 dark:border-white/[0.06] flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                    {count} {t('activeToolsCount')}
                  </span>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-violet-600 dark:text-violet-300 whitespace-nowrap">
                    <span>{language === 'bn' ? 'দেখুন' : 'Explore'}</span>
                    <ArrowRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transform-none" />
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
};
