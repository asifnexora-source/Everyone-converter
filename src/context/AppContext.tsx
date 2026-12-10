import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { CATEGORIES, CORE_TOOLS } from '../data/toolRegistry';
import { TRANSLATIONS } from '../i18n/translations';
import { apiFetch, setMemoryAuthToken } from '../lib/apiClient';
import { addHistoryEntry, clearAllLocalData, getGuestPref, getHistoryEntries, setGuestPref } from '../lib/indexedDb';
import {
  AuthUser,
  CategoryMeta,
  Language,
  LocalHistoryEntry,
  PublicPlatformConfig,
  ThemePreference,
  ToolMeta,
} from '../types/platform';

interface AppContextValue {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: (key: string, vars?: Record<string, string | number>) => string;
  theme: ThemePreference;
  setTheme: (theme: ThemePreference) => void;
  resolvedTheme: 'light' | 'dark';
  user: AuthUser | null;
  authLoading: boolean;
  authConfigured: boolean;
  refreshSession: () => Promise<AuthUser | null>;
  logout: () => Promise<void>;
  favourites: string[];
  toggleFavourite: (slug: string) => void;
  recentTools: string[];
  history: LocalHistoryEntry[];
  recordToolUsage: (slug: string, summary?: string) => Promise<void>;
  clearLocalUserData: () => Promise<void>;
  publicConfig: PublicPlatformConfig | null;
  refreshPublicConfig: () => Promise<void>;
  tools: ToolMeta[];
  categories: CategoryMeta[];
}

const AppContext = createContext<AppContextValue | null>(null);

function resolveSystemTheme(): 'light' | 'dark' {
  if (typeof window === 'undefined') return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [language, setLanguageState] = useState<Language>(() => {
    try {
      return localStorage.getItem('ec_lang') === 'bn' ? 'bn' : 'en';
    } catch {
      return 'en';
    }
  });

  const [theme, setThemeState] = useState<ThemePreference>(() => {
    try {
      const saved = localStorage.getItem('ec_theme');
      if (saved === 'light' || saved === 'dark' || saved === 'system') return saved;
    } catch {
      // ignore
    }
    return 'dark';
  });

  const [systemTheme, setSystemTheme] = useState<'light' | 'dark'>(resolveSystemTheme);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authConfigured, setAuthConfigured] = useState(false);
  const [favourites, setFavourites] = useState<string[]>([]);
  const [recentTools, setRecentTools] = useState<string[]>([]);
  const [history, setHistory] = useState<LocalHistoryEntry[]>([]);
  const [publicConfig, setPublicConfig] = useState<PublicPlatformConfig | null>(null);

  const resolvedTheme: 'light' | 'dark' = theme === 'system' ? systemTheme : theme;

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = (e: MediaQueryListEvent) => setSystemTheme(e.matches ? 'dark' : 'light');
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (resolvedTheme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [resolvedTheme]);

  const refreshPublicConfig = useCallback(async () => {
    try {
      const cfg = await apiFetch<PublicPlatformConfig>('/api/public/config');
      setPublicConfig(cfg);
      setAuthConfigured(Boolean(cfg.authConfigured));
    } catch {
      // Offline or local-only fallback
    }
  }, []);

  const refreshSession = useCallback(async (): Promise<AuthUser | null> => {
    try {
      const data = await apiFetch<{ authenticated: boolean; user: AuthUser | null }>('/api/auth/session');
      if (data.authenticated && data.user) {
        setUser(data.user);
        return data.user;
      }
      setUser(null);
      return null;
    } catch {
      setUser(null);
      return null;
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshPublicConfig();
    void refreshSession();
    void (async () => {
      const [favs, recents, hist] = await Promise.all([
        getGuestPref<string[]>('favourites', []),
        getGuestPref<string[]>('recentTools', []),
        getHistoryEntries(40),
      ]);
      setFavourites(favs);
      setRecentTools(recents);
      setHistory(hist);
    })();
  }, [refreshPublicConfig, refreshSession]);

  // Sync user preferences when authenticated
  useEffect(() => {
    if (!user) return;
    void (async () => {
      try {
        const res = await apiFetch<{
          preferences: {
            language: Language;
            theme: ThemePreference;
            favourites: string[];
            recentTools: string[];
          };
        }>('/api/user/preferences');
        if (res.preferences) {
          if (res.preferences.favourites.length > 0) setFavourites(res.preferences.favourites);
          if (res.preferences.recentTools.length > 0) setRecentTools(res.preferences.recentTools);
        }
      } catch {
        // Ignore preference sync error
      }
    })();
  }, [user]);

  const setLanguage = useCallback(
    (lang: Language) => {
      setLanguageState(lang);
      try {
        localStorage.setItem('ec_lang', lang);
      } catch {
        // ignore
      }
      if (user) {
        void apiFetch('/api/user/preferences', {
          method: 'PUT',
          body: JSON.stringify({ language: lang, theme, favourites, recentTools }),
        }).catch(() => undefined);
      }
    },
    [user, theme, favourites, recentTools],
  );

  const setTheme = useCallback(
    (nextTheme: ThemePreference) => {
      setThemeState(nextTheme);
      try {
        localStorage.setItem('ec_theme', nextTheme);
      } catch {
        // ignore
      }
      if (user) {
        void apiFetch('/api/user/preferences', {
          method: 'PUT',
          body: JSON.stringify({ language, theme: nextTheme, favourites, recentTools }),
        }).catch(() => undefined);
      }
    },
    [user, language, favourites, recentTools],
  );

  const toggleFavourite = useCallback(
    (slug: string) => {
      setFavourites((prev) => {
        const next = prev.includes(slug) ? prev.filter((s) => s !== slug) : [slug, ...prev];
        void setGuestPref('favourites', next);
        if (user) {
          void apiFetch('/api/user/preferences', {
            method: 'PUT',
            body: JSON.stringify({ language, theme, favourites: next, recentTools }),
          }).catch(() => undefined);
        }
        return next;
      });
    },
    [user, language, theme, recentTools],
  );

  const tools = useMemo<ToolMeta[]>(() => {
    const overrides = publicConfig?.toolOverrides ?? {};
    const merged = CORE_TOOLS.map((tool) => {
      const ov = overrides[tool.slug];
      if (!ov) return { ...tool, enabled: true };
      return {
        ...tool,
        enabled: ov.enabled,
        featured: ov.featured ?? tool.featured,
        popular: ov.popular ?? tool.popular,
        recentlyAdded: ov.recentlyAdded ?? tool.recentlyAdded,
        name: ov.customName || tool.name,
        description: ov.customDescription || tool.description,
      };
    }).filter((t) => t.enabled !== false);
    return merged;
  }, [publicConfig]);

  const categories = useMemo<CategoryMeta[]>(() => {
    const overrides = publicConfig?.categoryOverrides ?? {};
    return CATEGORIES.map((cat) => {
      const ov = overrides[cat.slug];
      if (!ov) return cat;
      return {
        ...cat,
        name: ov.customName || cat.name,
        description: ov.customDescription || cat.description,
      };
    }).filter((cat) => overrides[cat.slug]?.enabled !== false);
  }, [publicConfig]);

  const recordToolUsage = useCallback(
    async (slug: string, summary = 'Completed task') => {
      const tool = CORE_TOOLS.find((item) => item.slug === slug);
      const toolName = tool ? (language === 'bn' ? tool.nameBn : tool.name) : slug;
      const entry = await addHistoryEntry({ toolSlug: slug, toolName, summary });
      setHistory((prev) => [entry, ...prev].slice(0, 40));

      setRecentTools((prev) => {
        const next = [slug, ...prev.filter((s) => s !== slug)].slice(0, 20);
        void setGuestPref('recentTools', next);
        if (user) {
          void apiFetch('/api/user/preferences', {
            method: 'PUT',
            body: JSON.stringify({ language, theme, favourites, recentTools: next }),
          }).catch(() => undefined);
        }
        return next;
      });

      void apiFetch('/api/telemetry/usage', {
        method: 'POST',
        body: JSON.stringify({ toolSlug: slug }),
      }).catch(() => undefined);
    },
    [language, user, theme, favourites],
  );

  const clearLocalUserData = useCallback(async () => {
    await clearAllLocalData();
    setFavourites([]);
    setRecentTools([]);
    setHistory([]);
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setMemoryAuthToken(null);
    setUser(null);
  }, []);

  const t = useCallback(
    (key: string, vars?: Record<string, string | number>): string => {
      const dict = TRANSLATIONS[language] || TRANSLATIONS.en;
      let str = dict[key] ?? TRANSLATIONS.en[key] ?? key;
      if (vars) {
        for (const [k, v] of Object.entries(vars)) {
          str = str.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v));
        }
      }
      return str;
    },
    [language],
  );

  const value: AppContextValue = {
    language,
    setLanguage,
    t,
    theme,
    setTheme,
    resolvedTheme,
    user,
    authLoading,
    authConfigured,
    refreshSession,
    logout,
    favourites,
    toggleFavourite,
    recentTools,
    history,
    recordToolUsage,
    clearLocalUserData,
    publicConfig,
    refreshPublicConfig,
    tools,
    categories,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
