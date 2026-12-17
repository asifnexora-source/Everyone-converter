import { CategoryMeta, ToolMeta } from '../types/platform';

export const SEO_BRAND = 'Everyone Converter';
export const SEO_ORIGIN = 'https://everyone-converter.netlify.app';

export interface SeoConfig {
  title: string;
  description: string;
  canonicalPath?: string | null;
  robots?: 'index, follow' | 'noindex, nofollow';
  ogType?: 'website' | 'article';
  structuredData?: Record<string, unknown> | null;
}

export function buildCanonicalUrl(path: string): string {
  if (!path || path === '/') return `${SEO_ORIGIN}/`;
  const clean = path.startsWith('/') ? path : `/${path}`;
  return `${SEO_ORIGIN}${clean.replace(/\/+$/, '')}`;
}

export function buildHomeStructuredData(): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        name: SEO_BRAND,
        url: `${SEO_ORIGIN}/`,
        logo: `${SEO_ORIGIN}/pwa-512x512.png`,
      },
      {
        '@type': 'WebSite',
        name: SEO_BRAND,
        url: `${SEO_ORIGIN}/`,
        description:
          'Convert, edit, create, and calculate online with 175+ free privacy-first PDF, image, document, QR, barcode, text, and file tools.',
        potentialAction: {
          '@type': 'SearchAction',
          target: `${SEO_ORIGIN}/tools?q={search_term_string}`,
          'query-input': 'required name=search_term_string',
        },
      },
    ],
  };
}

export function buildBreadcrumbList(
  items: Array<{ name: string; path: string }>,
): Record<string, unknown> {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: item.name,
      item: buildCanonicalUrl(item.path),
    })),
  };
}

export function buildCollectionStructuredData(params: {
  name: string;
  description: string;
  path: string;
  breadcrumbs: Array<{ name: string; path: string }>;
}): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        name: params.name,
        description: params.description,
        url: buildCanonicalUrl(params.path),
        isPartOf: {
          '@type': 'WebSite',
          name: SEO_BRAND,
          url: `${SEO_ORIGIN}/`,
        },
      },
      buildBreadcrumbList(params.breadcrumbs),
    ],
  };
}

export function buildWebPageStructuredData(params: {
  type?: 'WebPage' | 'AboutPage';
  name: string;
  description: string;
  path: string;
  breadcrumbs: Array<{ name: string; path: string }>;
  includeOrganization?: boolean;
}): Record<string, unknown> {
  const graph: Array<Record<string, unknown>> = [
    {
      '@type': params.type ?? 'WebPage',
      name: params.name,
      description: params.description,
      url: buildCanonicalUrl(params.path),
      isPartOf: {
        '@type': 'WebSite',
        name: SEO_BRAND,
        url: `${SEO_ORIGIN}/`,
      },
    },
    buildBreadcrumbList(params.breadcrumbs),
  ];

  if (params.includeOrganization) {
    graph.push({
      '@type': 'Organization',
      name: SEO_BRAND,
      url: `${SEO_ORIGIN}/`,
      logo: `${SEO_ORIGIN}/pwa-512x512.png`,
    });
  }

  return {
    '@context': 'https://schema.org',
    '@graph': graph,
  };
}

export function buildToolStructuredData(
  tool: ToolMeta,
  category?: CategoryMeta,
): Record<string, unknown> {
  const toolUrl = buildCanonicalUrl(`/tool/${tool.slug}`);
  const breadcrumbs: Array<{ name: string; path: string }> = [{ name: 'Home', path: '/' }];
  if (category) {
    breadcrumbs.push({ name: category.name, path: `/category/${category.slug}` });
  }
  breadcrumbs.push({ name: tool.name, path: `/tool/${tool.slug}` });

  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebApplication',
        name: tool.name,
        description: tool.description,
        url: toolUrl,
        applicationCategory: 'UtilitiesApplication',
        operatingSystem: 'All',
        browserRequirements: 'Requires JavaScript in a modern web browser.',
        isAccessibleForFree: true,
        provider: {
          '@type': 'Organization',
          name: SEO_BRAND,
          url: `${SEO_ORIGIN}/`,
        },
      },
      buildBreadcrumbList(breadcrumbs),
    ],
  };
}
