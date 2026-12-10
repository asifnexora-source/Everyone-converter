export type Language = 'en' | 'bn';
export type ThemePreference = 'light' | 'dark' | 'system';

export type CategorySlug =
  | 'image-tools'
  | 'pdf-tools'
  | 'document-studio'
  | 'qr-barcode-studio'
  | 'file-converter'
  | 'text-tools'
  | 'calculator-hub'
  | 'design-studio'
  | 'developer-tools'
  | 'daily-utilities'
  | 'education-tools'
  | 'business-tools'
  | 'ai-tools';

export type ToolEngineType =
  | 'image'
  | 'pdf'
  | 'document'
  | 'qr'
  | 'text'
  | 'calculator'
  | 'file';

export interface CategoryMeta {
  slug: CategorySlug;
  name: string;
  nameBn: string;
  description: string;
  descriptionBn: string;
  iconName: string;
  planned?: boolean;
}

export interface ToolMeta {
  slug: string;
  category: CategorySlug;
  secondaryCategories?: CategorySlug[];
  aliases?: string[];
  name: string;
  nameBn: string;
  description: string;
  descriptionBn: string;
  keywords: string[];
  engine: ToolEngineType;
  popular?: boolean;
  featured?: boolean;
  recentlyAdded?: boolean;
  updated?: boolean;
  relatedSlugs: string[];
  localOnly: boolean;
  enabled?: boolean;
}

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  avatar?: string;
  role: 'user' | 'admin';
  exp: number;
}

export interface LocalHistoryEntry {
  id: string;
  toolSlug: string;
  toolName: string;
  summary: string;
  timestamp: string;
}

export interface AnnouncementItem {
  id: string;
  title: string;
  message: string;
  type: 'info' | 'warning' | 'success';
  active: boolean;
  createdAt: string;
}

export interface SiteSettings {
  siteName: string;
  tagline: string;
  maintenanceMode: boolean;
  maintenanceMessage: string;
  showPopularSection: boolean;
  showRecentlyAddedSection: boolean;
  showFeaturedSection: boolean;
  showCategoriesSection: boolean;
  heroTitle: string;
  heroSubtitle: string;
  enableGuestMode: boolean;
  enableOptionalLogin: boolean;
  enableFeedback: boolean;
  privacyStrictLocalProcessing: boolean;
  maxClientFileSizeMb: number;
  dataRetentionNotice: string;
}

export interface PublicPlatformConfig {
  siteSettings: SiteSettings;
  announcements: AnnouncementItem[];
  toolOverrides: Record<
    string,
    {
      slug: string;
      enabled: boolean;
      featured?: boolean;
      popular?: boolean;
      recentlyAdded?: boolean;
      customName?: string;
      customDescription?: string;
      customCategory?: string;
    }
  >;
  customTools: Array<{
    slug: string;
    name: string;
    nameBn: string;
    description: string;
    descriptionBn: string;
    category: string;
    enabled: boolean;
    featured: boolean;
    popular: boolean;
    recentlyAdded: boolean;
    createdAt: string;
  }>;
  categoryOverrides: Record<
    string,
    {
      slug: string;
      enabled: boolean;
      customName?: string;
      customDescription?: string;
    }
  >;
  authConfigured: boolean;
}
