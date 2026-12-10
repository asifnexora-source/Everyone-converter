import fs from 'fs';
import path from 'path';

export interface ToolOverride {
  slug: string;
  enabled: boolean;
  featured?: boolean;
  popular?: boolean;
  recentlyAdded?: boolean;
  customName?: string;
  customDescription?: string;
  customCategory?: string;
}

export interface CustomToolEntry {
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
}

export interface CategoryOverride {
  slug: string;
  enabled: boolean;
  customName?: string;
  customDescription?: string;
}

export interface Announcement {
  id: string;
  title: string;
  message: string;
  type: 'info' | 'warning' | 'success';
  active: boolean;
  createdAt: string;
}

export interface FeedbackItem {
  id: string;
  type: 'feedback' | 'bug';
  title: string;
  message: string;
  toolSlug?: string;
  userEmail?: string;
  userName?: string;
  status: 'open' | 'reviewed' | 'resolved';
  adminNote?: string;
  createdAt: string;
}

export interface AdminLog {
  id: string;
  adminEmail: string;
  action: string;
  target: string;
  details: string;
  createdAt: string;
}

export interface RegisteredUserSummary {
  id: string;
  email: string;
  name: string;
  avatar?: string;
  lastActiveAt: string;
  createdAt: string;
  preferences: {
    language: 'en' | 'bn';
    theme: 'light' | 'dark' | 'system';
    favourites: string[];
    recentTools: string[];
  };
}

export interface UserDraftEntry {
  id: string;
  toolSlug: string;
  title: string;
  data: Record<string, unknown>;
  updatedAt: string;
}

export interface PlatformStore {
  siteSettings: {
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
  };
  toolOverrides: Record<string, ToolOverride>;
  customTools: CustomToolEntry[];
  categoryOverrides: Record<string, CategoryOverride>;
  announcements: Announcement[];
  feedbacks: FeedbackItem[];
  adminLogs: AdminLog[];
  usageStats: {
    totalRuns: number;
    guestRuns: number;
    registeredRuns: number;
    byTool: Record<string, number>;
  };
  users: Record<string, RegisteredUserSummary>;
  userDrafts: Record<string, UserDraftEntry[]>;
}

const DEFAULT_STORE: PlatformStore = {
  siteSettings: {
    siteName: 'Everything Converter',
    tagline: 'All Your Digital Tools in One Place.',
    maintenanceMode: false,
    maintenanceMessage: 'Everything Converter is undergoing scheduled maintenance. Please check back shortly.',
    showPopularSection: true,
    showRecentlyAddedSection: true,
    showFeaturedSection: true,
    showCategoriesSection: true,
    heroTitle: 'All Your Digital Tools in One Place.',
    heroSubtitle:
      'Convert images, edit PDFs, design print-ready documents, generate QR codes, format files, and calculate metrics directly in your browser.',
    enableGuestMode: true,
    enableOptionalLogin: true,
    enableFeedback: true,
    privacyStrictLocalProcessing: true,
    maxClientFileSizeMb: 50,
    dataRetentionNotice:
      'Files processed by browser tools stay on your device and are never uploaded or stored on our servers.',
  },
  toolOverrides: {},
  customTools: [],
  categoryOverrides: {},
  announcements: [],
  feedbacks: [],
  adminLogs: [],
  usageStats: {
    totalRuns: 0,
    guestRuns: 0,
    registeredRuns: 0,
    byTool: {},
  },
  users: {},
  userDrafts: {},
};

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.resolve(DATA_DIR, 'platform-store.json');

let memoryStore: PlatformStore | null = null;

function cloneDefault(): PlatformStore {
  return JSON.parse(JSON.stringify(DEFAULT_STORE)) as PlatformStore;
}

export function readStore(): PlatformStore {
  if (memoryStore) {
    return memoryStore;
  }
  try {
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<PlatformStore>;
      memoryStore = {
        ...cloneDefault(),
        ...parsed,
        siteSettings: {
          ...DEFAULT_STORE.siteSettings,
          ...(parsed.siteSettings ?? {}),
        },
        usageStats: {
          ...DEFAULT_STORE.usageStats,
          ...(parsed.usageStats ?? {}),
          byTool: {
            ...(parsed.usageStats?.byTool ?? {}),
          },
        },
        userDrafts: parsed.userDrafts ?? {},
      };
      return memoryStore;
    }
  } catch {
    // Fallback cleanly to default store
  }
  memoryStore = cloneDefault();
  return memoryStore;
}

export function writeStore(next: PlatformStore): PlatformStore {
  memoryStore = next;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(STORE_PATH, JSON.stringify(next, null, 2), 'utf-8');
  } catch {
    // Read-only filesystem environments (e.g. serverless functions) keep in-memory copy
  }
  return memoryStore;
}

export function appendAdminLog(
  store: PlatformStore,
  adminEmail: string,
  action: string,
  target: string,
  details: string,
): void {
  const entry: AdminLog = {
    id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    adminEmail,
    action,
    target,
    details,
    createdAt: new Date().toISOString(),
  };
  store.adminLogs = [entry, ...store.adminLogs].slice(0, 200);
}
