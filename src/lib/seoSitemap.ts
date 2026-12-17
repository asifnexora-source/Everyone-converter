import { CATEGORIES, CORE_TOOLS } from '../data/toolRegistry';

export const PRODUCTION_BASE_URL = 'https://everyone-converter.netlify.app';

export interface SitemapEntry {
  loc: string;
  changefreq: 'daily' | 'weekly' | 'monthly';
  priority: string;
}

const SLUG_PATTERN = /^[a-z0-9-]+$/;

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function getIndexableSitemapEntries(): SitemapEntry[] {
  const entries: SitemapEntry[] = [];
  const seen = new Set<string>();

  const pushEntry = (path: string, changefreq: SitemapEntry['changefreq'], priority: string) => {
    const loc = `${PRODUCTION_BASE_URL}${path}`;
    if (seen.has(loc)) return;
    seen.add(loc);
    entries.push({ loc, changefreq, priority });
  };

  // Static public indexable routes
  pushEntry('/', 'daily', '1.0');
  pushEntry('/tools', 'daily', '0.9');
  pushEntry('/categories', 'weekly', '0.9');
  pushEntry('/popular', 'weekly', '0.8');
  pushEntry('/about', 'monthly', '0.6');
  pushEntry('/privacy', 'monthly', '0.4');
  pushEntry('/terms', 'monthly', '0.4');

  // Verified category routes
  for (const cat of CATEGORIES) {
    if (!SLUG_PATTERN.test(cat.slug)) continue;
    pushEntry(`/category/${cat.slug}`, 'weekly', '0.8');
  }

  // Verified tool routes
  for (const tool of CORE_TOOLS) {
    if (!SLUG_PATTERN.test(tool.slug)) continue;
    pushEntry(`/tool/${tool.slug}`, 'weekly', '0.7');
  }

  return entries;
}

export function buildSitemapXml(): string {
  const entries = getIndexableSitemapEntries();
  const urlNodes = entries
    .map(
      (entry) =>
        `  <url>\n    <loc>${escapeXml(entry.loc)}</loc>\n    <changefreq>${entry.changefreq}</changefreq>\n    <priority>${entry.priority}</priority>\n  </url>`,
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urlNodes}\n</urlset>\n`;
}
