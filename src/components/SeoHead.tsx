import React, { useEffect } from 'react';
import { SeoConfig, SEO_BRAND, buildCanonicalUrl } from '../lib/seo';

function upsertMeta(attr: 'name' | 'property', key: string, content: string): void {
  const selector = `meta[${attr}="${key}"]`;
  let el = document.head.querySelector<HTMLMetaElement>(selector);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertCanonical(href: string | null | undefined): void {
  const existing = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!href) {
    existing?.remove();
    return;
  }
  if (existing) {
    existing.setAttribute('href', href);
    return;
  }
  const link = document.createElement('link');
  link.setAttribute('rel', 'canonical');
  link.setAttribute('href', href);
  document.head.appendChild(link);
}

function upsertStructuredData(data: Record<string, unknown> | null | undefined): void {
  const id = 'ec-seo-jsonld';
  const existing = document.getElementById(id) as HTMLScriptElement | null;
  if (!data) {
    existing?.remove();
    return;
  }
  const json = JSON.stringify(data);
  if (existing) {
    existing.textContent = json;
    return;
  }
  const script = document.createElement('script');
  script.id = id;
  script.type = 'application/ld+json';
  script.textContent = json;
  document.head.appendChild(script);
}

export const SeoHead: React.FC<SeoConfig> = ({
  title,
  description,
  canonicalPath,
  robots = 'index, follow',
  ogType = 'website',
  structuredData,
}) => {
  const canonicalUrl = canonicalPath ? buildCanonicalUrl(canonicalPath) : null;
  const serializedSchema = structuredData ? JSON.stringify(structuredData) : '';

  useEffect(() => {
    document.title = title;

    upsertMeta('name', 'description', description);
    upsertMeta('name', 'robots', robots);

    upsertMeta('property', 'og:site_name', SEO_BRAND);
    upsertMeta('property', 'og:type', ogType);
    upsertMeta('property', 'og:title', title);
    upsertMeta('property', 'og:description', description);
    if (canonicalUrl) {
      upsertMeta('property', 'og:url', canonicalUrl);
    } else {
      document.head.querySelector('meta[property="og:url"]')?.remove();
    }

    upsertMeta('name', 'twitter:card', 'summary_large_image');
    upsertMeta('name', 'twitter:title', title);
    upsertMeta('name', 'twitter:description', description);

    upsertCanonical(canonicalUrl);
    upsertStructuredData(serializedSchema ? (JSON.parse(serializedSchema) as Record<string, unknown>) : null);
  }, [title, description, robots, ogType, canonicalUrl, serializedSchema]);

  return null;
};
