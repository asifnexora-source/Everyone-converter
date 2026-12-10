import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Star } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getToolCategories } from '../data/toolRegistry';
import { ToolMeta } from '../types/platform';
import { CategoryIcon, ToolIcon, getCategoryAccentStyle } from '../utils/toolIcons';

export const ToolCard: React.FC<{ tool: ToolMeta }> = ({ tool }) => {
  const { language, favourites, toggleFavourite, categories } = useApp();
  const title = language === 'bn' ? tool.nameBn : tool.name;
  const desc = language === 'bn' ? tool.descriptionBn : tool.description;

  const toolCats = getToolCategories(tool);
  const primaryCat = categories.find((c) => c.slug === tool.category);
  const secondaryCatNames = toolCats
    .slice(1)
    .map((slug) => {
      const cat = categories.find((c) => c.slug === slug);
      return cat ? (language === 'bn' ? cat.nameBn : cat.name) : slug;
    });

  const accent = getCategoryAccentStyle(tool.category);
  const isFav = favourites.includes(tool.slug);
  const statusBadge = tool.recentlyAdded ? 'NEW' : tool.popular ? 'POPULAR' : null;

  return (
    <div className="group relative flex flex-col justify-between rounded-2xl border border-slate-200/90 dark:border-white/[0.08] bg-white dark:bg-[#131221]/90 p-5 shadow-[0_2px_10px_rgba(15,23,42,0.03)] dark:shadow-[0_6px_24px_rgba(0,0,0,0.28)] hover:border-violet-400/50 dark:hover:border-violet-400/35 hover:bg-slate-50/40 dark:hover:bg-[#18172B] hover:-translate-y-0.5 hover:shadow-md dark:hover:shadow-[0_14px_34px_rgba(0,0,0,0.45)] transition-all duration-200 motion-reduce:transition-none motion-reduce:hover:translate-y-0">
      <div>
        <div className="flex items-start justify-between gap-2">
          <span
            className={`flex h-10 w-10 items-center justify-center rounded-xl shrink-0 transition-transform duration-200 group-hover:scale-105 motion-reduce:transform-none ${accent.iconBg} ${accent.iconText}`}
          >
            <ToolIcon tool={tool} className="w-[18px] h-[18px]" />
          </span>

          <div className="flex items-center gap-1.5 flex-wrap justify-end min-w-0">
            <span
              className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold tracking-wider uppercase whitespace-nowrap ${accent.badgeBg} ${accent.badgeText}`}
            >
              {primaryCat && <CategoryIcon iconName={primaryCat.iconName} className="w-2.5 h-2.5 shrink-0" />}
              <span>{accent.shortLabel}</span>
            </span>

            {statusBadge && (
              <span
                className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-semibold tracking-wider uppercase whitespace-nowrap ${
                  statusBadge === 'NEW'
                    ? 'bg-violet-50 dark:bg-violet-500/20 border-violet-200 dark:border-violet-400/35 text-violet-700 dark:text-violet-200'
                    : 'bg-amber-50 dark:bg-amber-500/15 border-amber-200 dark:border-amber-400/30 text-amber-700 dark:text-amber-300'
                }`}
              >
                {statusBadge}
              </span>
            )}

            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                toggleFavourite(tool.slug);
              }}
              aria-label={isFav ? 'Remove from favourites' : 'Add to favourites'}
              className={`rounded-md p-1 transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 ${
                isFav
                  ? 'text-amber-500 hover:bg-amber-50 dark:hover:bg-amber-500/15'
                  : 'text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06]'
              }`}
            >
              <Star className="w-3.5 h-3.5" fill={isFav ? 'currentColor' : 'none'} />
            </button>
          </div>
        </div>

        <Link
          to={`/tool/${tool.slug}`}
          className="mt-4 block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 rounded-lg"
        >
          <h3 className="text-[15px] font-semibold tracking-tight text-slate-900 dark:text-white group-hover:text-violet-600 dark:group-hover:text-violet-300 transition-colors leading-snug">
            {title}
          </h3>
          <p className="mt-1.5 text-[13px] text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed">
            {desc}
          </p>
        </Link>
      </div>

      <Link
        to={`/tool/${tool.slug}`}
        tabIndex={-1}
        aria-hidden="true"
        className="mt-5 pt-3 border-t border-slate-100 dark:border-white/[0.06] flex items-center justify-between gap-2 text-[11px]"
      >
        <span className="text-slate-500 dark:text-slate-500 truncate">
          {tool.localOnly ? 'Local' : 'Hybrid'}
          {secondaryCatNames.length > 0 && ` · ${secondaryCatNames[0]}`}
        </span>
        <ArrowRight className="w-4 h-4 text-slate-400 dark:text-slate-500 group-hover:text-violet-600 dark:group-hover:text-violet-300 group-hover:translate-x-0.5 transition-all motion-reduce:transform-none shrink-0" />
      </Link>
    </div>
  );
};
