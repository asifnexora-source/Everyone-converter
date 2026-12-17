import React, { useCallback, useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import {
  Activity,
  AlertCircle,
  Bell,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  MessageSquare,
  Plus,
  Search,
  Settings,
  Shield,
  Trash2,
  Wrench,
} from 'lucide-react';
import { SeoHead } from '../components/SeoHead';
import { CATEGORIES, CORE_TOOLS } from '../data/toolRegistry';
import { useApp } from '../context/AppContext';
import { apiFetch } from '../lib/apiClient';
import { SEO_BRAND } from '../lib/seo';
import { AnnouncementItem, SiteSettings } from '../types/platform';

interface AdminOverviewData {
  totalRegisteredUsers: number;
  activeUsers: number;
  usageStats: {
    totalRuns: number;
    guestRuns: number;
    registeredRuns: number;
    byTool: Record<string, number>;
  };
  popularTools: Array<{ slug: string; count: number }>;
  siteSettings: SiteSettings;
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
    }
  >;
  customTools: Array<{
    slug: string;
    name: string;
    description: string;
    category: string;
    enabled: boolean;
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
  announcements: AnnouncementItem[];
  feedbacks: Array<{
    id: string;
    type: 'feedback' | 'bug';
    title: string;
    message: string;
    userEmail?: string;
    status: 'open' | 'reviewed' | 'resolved';
    adminNote?: string;
    createdAt: string;
  }>;
  adminLogs: Array<{
    id: string;
    adminEmail: string;
    action: string;
    target: string;
    details: string;
    createdAt: string;
  }>;
}

type AdminSection =
  | 'overview'
  | 'tools'
  | 'categories'
  | 'homepage'
  | 'announcements'
  | 'feedback'
  | 'logs';

export const AdminDashboardPage: React.FC = () => {
  const { user, authLoading, logout, refreshPublicConfig } = useApp();
  const [section, setSection] = useState<AdminSection>('overview');
  const [data, setData] = useState<AdminOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Search & filters
  const [toolSearch, setToolSearch] = useState('');
  const [fbFilter, setFbFilter] = useState<'all' | 'feedback' | 'bug'>('all');

  // Editable settings draft
  const [settingsDraft, setSettingsDraft] = useState<SiteSettings | null>(null);

  // Add New Tool form
  const [newToolName, setNewToolName] = useState('');
  const [newToolSlug, setNewToolSlug] = useState('');
  const [newToolCat, setNewToolCat] = useState('image-tools');
  const [newToolDesc, setNewToolDesc] = useState('');

  // Announcement form
  const [annTitle, setAnnTitle] = useState('');
  const [annMsg, setAnnMsg] = useState('');
  const [annType, setAnnType] = useState<'info' | 'warning' | 'success'>('info');

  // Destructive confirmation dialog
  const [confirmAction, setConfirmAction] = useState<{
    title: string;
    message: string;
    onConfirm: () => Promise<void>;
  } | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<AdminOverviewData>('/api/admin/overview');
      setData(res);
      setSettingsDraft(res.siteSettings);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load admin console.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user?.role === 'admin') {
      void loadOverview();
    }
  }, [user, loadOverview]);

  if (authLoading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-16 text-sm text-slate-500">
        <SeoHead
          title={`Admin Console — ${SEO_BRAND}`}
          description={`Administrative workspace for ${SEO_BRAND}.`}
          canonicalPath="/admin"
          robots="noindex, nofollow"
          structuredData={null}
        />
        Verifying session...
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (user.role !== 'admin') {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center space-y-3">
        <SeoHead
          title={`Admin Console — ${SEO_BRAND}`}
          description={`Administrative workspace for ${SEO_BRAND}.`}
          canonicalPath="/admin"
          robots="noindex, nofollow"
          structuredData={null}
        />
        <Shield className="mx-auto h-10 w-10 text-red-600" />
        <h1 className="text-xl font-bold">Access Denied</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Administrator privileges verified by the server are required to access this workspace.
        </p>
      </div>
    );
  }

  const toggleTool = async (slug: string, currentEnabled: boolean) => {
    setNotice(null);
    try {
      await apiFetch(`/api/admin/tools/${slug}`, {
        method: 'PUT',
        body: JSON.stringify({ enabled: !currentEnabled }),
      });
      await Promise.all([loadOverview(), refreshPublicConfig()]);
      setNotice(`Updated tool status for ${slug}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update tool.');
    }
  };

  const editToolMetadata = async (slug: string, customName: string, customDescription: string) => {
    try {
      await apiFetch(`/api/admin/tools/${slug}`, {
        method: 'PUT',
        body: JSON.stringify({ customName, customDescription }),
      });
      await Promise.all([loadOverview(), refreshPublicConfig()]);
      setNotice(`Saved tool metadata for ${slug}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save tool.');
    }
  };

  const createCustomTool = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/tools', {
        method: 'POST',
        body: JSON.stringify({
          name: newToolName,
          slug: newToolSlug || newToolName.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
          category: newToolCat,
          description: newToolDesc,
        }),
      });
      setNewToolName('');
      setNewToolSlug('');
      setNewToolDesc('');
      await Promise.all([loadOverview(), refreshPublicConfig()]);
      setNotice('Custom tool entry added to registry.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add tool.');
    }
  };

  const toggleCategory = async (slug: string, currentEnabled: boolean) => {
    try {
      await apiFetch(`/api/admin/categories/${slug}`, {
        method: 'PUT',
        body: JSON.stringify({ enabled: !currentEnabled }),
      });
      await Promise.all([loadOverview(), refreshPublicConfig()]);
      setNotice(`Updated category ${slug}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update category.');
    }
  };

  const saveSiteSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settingsDraft) return;
    try {
      await apiFetch('/api/admin/site-settings', {
        method: 'PUT',
        body: JSON.stringify(settingsDraft),
      });
      await Promise.all([loadOverview(), refreshPublicConfig()]);
      setNotice('Website, homepage, privacy, and maintenance settings saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save settings.');
    }
  };

  const createAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/announcements', {
        method: 'POST',
        body: JSON.stringify({ title: annTitle, message: annMsg, type: annType }),
      });
      setAnnTitle('');
      setAnnMsg('');
      await Promise.all([loadOverview(), refreshPublicConfig()]);
      setNotice('Announcement published.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create announcement.');
    }
  };

  const updateFeedbackStatus = async (id: string, status: 'open' | 'reviewed' | 'resolved') => {
    try {
      await apiFetch(`/api/admin/feedback/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update feedback.');
    }
  };

  const navItems: Array<{ id: AdminSection; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'overview', label: 'Overview & Analytics', icon: LayoutDashboard },
    { id: 'tools', label: 'Tool Management', icon: Wrench },
    { id: 'categories', label: 'Categories', icon: FolderKanban },
    { id: 'homepage', label: 'Site, Privacy & Maintenance', icon: Settings },
    { id: 'announcements', label: 'Announcements', icon: Bell },
    { id: 'feedback', label: 'Feedback & Bug Reports', icon: MessageSquare },
    { id: 'logs', label: 'Activity Logs', icon: Activity },
  ];

  const filteredCoreTools = CORE_TOOLS.filter((item) => {
    if (!toolSearch.trim()) return true;
    const q = toolSearch.toLowerCase();
    return item.name.toLowerCase().includes(q) || item.slug.includes(q);
  });

  const filteredFeedbacks = (data?.feedbacks || []).filter((f) =>
    fbFilter === 'all' ? true : f.type === fbFilter,
  );

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-8">
      <SeoHead
        title={`Admin Console — ${SEO_BRAND}`}
        description={`Administrative workspace for ${SEO_BRAND}.`}
        canonicalPath="/admin"
        robots="noindex, nofollow"
        structuredData={null}
      />
      <div className="flex flex-col lg:flex-row gap-6">
        {/* Admin Sidebar */}
        <aside className="lg:w-64 shrink-0 space-y-2">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1">
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 px-2 pb-2">
              Admin Console · {user.email}
            </div>
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors text-left ${
                  section === item.id
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <item.icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            ))}
            <div className="pt-3 mt-3 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => void logout()}
                className="w-full flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
              >
                <LogOut className="w-4 h-4" />
                Sign Out
              </button>
            </div>
          </div>
        </aside>

        {/* Main Admin Content */}
        <div className="flex-1 space-y-6 min-w-0">
          {error && (
            <div className="flex items-start gap-2 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-800 dark:text-red-200">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {notice && (
            <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-xs font-medium text-emerald-800 dark:text-emerald-200">
              {notice}
            </div>
          )}

          {loading || !data ? (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 space-y-3">
              <div className="h-5 w-48 bg-slate-200 dark:bg-slate-800 rounded animate-pulse" />
              <div className="h-24 w-full bg-slate-100 dark:bg-slate-800/60 rounded animate-pulse" />
            </div>
          ) : (
            <>
              {section === 'overview' && (
                <div className="space-y-6">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    {[
                      ['Total Registered Users', data.totalRegisteredUsers],
                      ['Active Users (7d)', data.activeUsers],
                      ['Guest Usage Runs', data.usageStats.guestRuns],
                      ['Total Tool Runs', data.usageStats.totalRuns],
                    ].map(([label, val]) => (
                      <div key={String(label)} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
                        <div className="text-xs text-slate-500">{label}</div>
                        <div className="mt-1 text-2xl font-bold font-mono tabular-nums">{val}</div>
                      </div>
                    ))}
                  </div>

                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
                    <h2 className="text-base font-semibold">Most Popular Tools (Usage Telemetry)</h2>
                    {data.popularTools.length === 0 ? (
                      <p className="text-sm text-slate-500">No tool runs recorded yet.</p>
                    ) : (
                      <table className="w-full text-left text-sm">
                        <thead className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                          <tr>
                            <th className="py-2">Tool Slug</th>
                            <th className="py-2 text-right">Total Runs</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {data.popularTools.map((pt) => (
                            <tr key={pt.slug}>
                              <td className="py-2 font-mono text-xs">{pt.slug}</td>
                              <td className="py-2 text-right font-mono tabular-nums">{pt.count}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                </div>
              )}

              {section === 'tools' && (
                <div className="space-y-6">
                  {/* Add Custom Tool Form */}
                  <form onSubmit={(e) => void createCustomTool(e)} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
                    <h2 className="text-sm font-semibold flex items-center gap-1.5">
                      <Plus className="w-4 h-4" /> Add Custom Tool Registry Entry
                    </h2>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <input type="text" required placeholder="Tool Name" value={newToolName} onChange={(e) => setNewToolName(e.target.value)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs" />
                      <input type="text" placeholder="Slug (optional)" value={newToolSlug} onChange={(e) => setNewToolSlug(e.target.value)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono" />
                      <select value={newToolCat} onChange={(e) => setNewToolCat(e.target.value)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs">
                        {CATEGORIES.map((c) => (
                          <option key={c.slug} value={c.slug}>{c.name}</option>
                        ))}
                      </select>
                    </div>
                    <div className="flex gap-3">
                      <input type="text" required placeholder="Short description" value={newToolDesc} onChange={(e) => setNewToolDesc(e.target.value)} className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs" />
                      <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white">Add Entry</button>
                    </div>
                  </form>

                  {data.customTools.length > 0 && (
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
                      <h3 className="text-sm font-semibold">Custom Registry Entries</h3>
                      {data.customTools.map((ct) => (
                        <div key={ct.slug} className="flex items-center justify-between text-xs py-2 border-b border-slate-100 dark:border-slate-800">
                          <div>
                            <span className="font-semibold">{ct.name}</span> ({ct.slug}) — {ct.description}
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmAction({
                                title: 'Delete Custom Tool',
                                message: `Remove custom tool "${ct.name}" permanently?`,
                                onConfirm: async () => {
                                  await apiFetch(`/api/admin/tools/${ct.slug}`, { method: 'DELETE' });
                                  await Promise.all([loadOverview(), refreshPublicConfig()]);
                                },
                              })
                            }
                            className="text-red-600 hover:underline inline-flex items-center gap-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" /> Delete
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                      <h2 className="text-base font-semibold">Core Tools ({filteredCoreTools.length})</h2>
                      <div className="relative w-full sm:w-64">
                        <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
                        <input
                          type="search"
                          value={toolSearch}
                          onChange={(e) => setToolSearch(e.target.value)}
                          placeholder="Filter tools..."
                          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 pl-8 pr-3 py-1.5 text-xs"
                        />
                      </div>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                          <tr>
                            <th className="py-2">Tool</th>
                            <th className="py-2">Category</th>
                            <th className="py-2 text-right">Runs</th>
                            <th className="py-2 text-right">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {filteredCoreTools.map((tool) => {
                            const ov = data.toolOverrides[tool.slug];
                            const enabled = ov ? ov.enabled : true;
                            const runs = data.usageStats.byTool[tool.slug] || 0;
                            return (
                              <tr key={tool.slug}>
                                <td className="py-2.5 pr-4">
                                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                                    {ov?.customName || tool.name}
                                  </div>
                                  <div className="text-slate-500 truncate max-w-md">
                                    {ov?.customDescription || tool.description}
                                  </div>
                                </td>
                                <td className="py-2.5 font-mono">{tool.category}</td>
                                <td className="py-2.5 text-right font-mono tabular-nums">{runs}</td>
                                <td className="py-2.5 text-right space-x-2 whitespace-nowrap">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const nextName = ov?.customName || tool.name;
                                      const nextDesc = ov?.customDescription || tool.description;
                                      void editToolMetadata(tool.slug, nextName, nextDesc);
                                    }}
                                    className="text-blue-600 hover:underline"
                                  >
                                    Sync
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void toggleTool(tool.slug, enabled)}
                                    className={`rounded px-2.5 py-1 font-medium ${
                                      enabled
                                        ? 'bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                                        : 'bg-red-50 dark:bg-red-950 text-red-700 dark:text-red-300'
                                    }`}
                                  >
                                    {enabled ? 'Enabled' : 'Disabled'}
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {section === 'categories' && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
                  <h2 className="text-base font-semibold">Category Management</h2>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                    {CATEGORIES.map((cat) => {
                      const ov = data.categoryOverrides[cat.slug];
                      const enabled = ov ? ov.enabled : true;
                      return (
                        <div key={cat.slug} className="py-3 flex items-center justify-between gap-4">
                          <div>
                            <div className="font-semibold">{cat.name}</div>
                            <div className="text-xs text-slate-500">{cat.description}</div>
                          </div>
                          <button
                            type="button"
                            onClick={() => void toggleCategory(cat.slug, enabled)}
                            className={`rounded-lg px-3 py-1.5 text-xs font-medium shrink-0 ${
                              enabled
                                ? 'bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                                : 'bg-red-50 dark:bg-red-950 text-red-700 dark:text-red-300'
                            }`}
                          >
                            {enabled ? 'Visible' : 'Hidden'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {section === 'homepage' && settingsDraft && (
                <form onSubmit={(e) => void saveSiteSettings(e)} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-6">
                  <h2 className="text-base font-semibold">Website, Homepage, Feature, Privacy & Maintenance Settings</h2>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium mb-1">Site Name</label>
                      <input type="text" value={settingsDraft.siteName} onChange={(e) => setSettingsDraft({ ...settingsDraft, siteName: e.target.value })} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm" />
                    </div>
                    <div>
                      <label className="block text-xs font-medium mb-1">Max Client File Size (MB)</label>
                      <input type="number" min={5} max={200} value={settingsDraft.maxClientFileSizeMb} onChange={(e) => setSettingsDraft({ ...settingsDraft, maxClientFileSizeMb: Number(e.target.value) })} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm tabular-nums" />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium mb-1">Homepage Hero Title</label>
                      <input type="text" value={settingsDraft.heroTitle} onChange={(e) => setSettingsDraft({ ...settingsDraft, heroTitle: e.target.value })} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm" />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium mb-1">Homepage Hero Subtitle</label>
                      <textarea rows={2} value={settingsDraft.heroSubtitle} onChange={(e) => setSettingsDraft({ ...settingsDraft, heroSubtitle: e.target.value })} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 p-3 text-sm" />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium mb-1">Maintenance Banner Message</label>
                      <input type="text" value={settingsDraft.maintenanceMessage} onChange={(e) => setSettingsDraft({ ...settingsDraft, maintenanceMessage: e.target.value })} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm" />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium mb-1">Privacy Data Retention Notice</label>
                      <input type="text" value={settingsDraft.dataRetentionNotice} onChange={(e) => setSettingsDraft({ ...settingsDraft, dataRetentionNotice: e.target.value })} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm" />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs pt-2">
                    {[
                      ['maintenanceMode', 'Maintenance Mode Active'],
                      ['showPopularSection', 'Show Popular Tools on Home'],
                      ['showCategoriesSection', 'Show Categories on Home'],
                      ['showFeaturedSection', 'Show Featured Tools on Home'],
                      ['showRecentlyAddedSection', 'Show Recently Added on Home'],
                      ['enableGuestMode', 'Enable Guest Mode'],
                      ['enableOptionalLogin', 'Enable Optional Google Login'],
                      ['enableFeedback', 'Enable User Feedback Form'],
                      ['privacyStrictLocalProcessing', 'Strict Local Processing Mode'],
                    ].map(([key, label]) => (
                      <label key={key} className="inline-flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={Boolean(settingsDraft[key as keyof SiteSettings])}
                          onChange={(e) =>
                            setSettingsDraft({ ...settingsDraft, [key]: e.target.checked })
                          }
                        />
                        <span>{label}</span>
                      </label>
                    ))}
                  </div>

                  <button type="submit" className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-700">
                    Save All Configuration
                  </button>
                </form>
              )}

              {section === 'announcements' && (
                <div className="space-y-6">
                  <form onSubmit={(e) => void createAnnouncement(e)} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
                    <h2 className="text-base font-semibold">Publish Announcement Banner</h2>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <input type="text" required placeholder="Title" value={annTitle} onChange={(e) => setAnnTitle(e.target.value)} className="sm:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm" />
                      <select value={annType} onChange={(e) => setAnnType(e.target.value as 'info' | 'warning' | 'success')} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm">
                        <option value="info">Info</option>
                        <option value="success">Success</option>
                        <option value="warning">Warning</option>
                      </select>
                    </div>
                    <textarea rows={2} required placeholder="Announcement message..." value={annMsg} onChange={(e) => setAnnMsg(e.target.value)} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 p-3 text-sm" />
                    <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">Publish</button>
                  </form>

                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
                    <h3 className="text-sm font-semibold">Active Announcements ({data.announcements.length})</h3>
                    {data.announcements.length === 0 ? (
                      <p className="text-sm text-slate-500">No announcements published.</p>
                    ) : (
                      data.announcements.map((a) => (
                        <div key={a.id} className="flex items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 py-2.5 text-sm">
                          <div>
                            <div className="font-semibold">{a.title}</div>
                            <div className="text-xs text-slate-500">{a.message}</div>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmAction({
                                title: 'Delete Announcement',
                                message: `Remove announcement "${a.title}"?`,
                                onConfirm: async () => {
                                  await apiFetch(`/api/admin/announcements/${a.id}`, { method: 'DELETE' });
                                  await Promise.all([loadOverview(), refreshPublicConfig()]);
                                },
                              })
                            }
                            className="text-xs text-red-600 hover:underline shrink-0"
                          >
                            Delete
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {section === 'feedback' && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="text-base font-semibold">User Feedback & Bug Reports</h2>
                    <div className="flex gap-2">
                      {(['all', 'feedback', 'bug'] as const).map((f) => (
                        <button
                          key={f}
                          type="button"
                          onClick={() => setFbFilter(f)}
                          className={`rounded-lg px-3 py-1.5 text-xs font-medium capitalize ${
                            fbFilter === f ? 'bg-blue-600 text-white' : 'border border-slate-300 dark:border-slate-700'
                          }`}
                        >
                          {f}
                        </button>
                      ))}
                    </div>
                  </div>
                  {filteredFeedbacks.length === 0 ? (
                    <p className="text-sm text-slate-500">No submissions match this filter.</p>
                  ) : (
                    <div className="space-y-3">
                      {filteredFeedbacks.map((fb) => (
                        <div key={fb.id} className="rounded-lg border border-slate-200 dark:border-slate-800 p-4 space-y-2 text-sm">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-semibold">
                              [{fb.type.toUpperCase()}] {fb.title}
                            </span>
                            <select
                              value={fb.status}
                              onChange={(e) =>
                                void updateFeedbackStatus(fb.id, e.target.value as 'open' | 'reviewed' | 'resolved')
                              }
                              className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-xs"
                            >
                              <option value="open">Open</option>
                              <option value="reviewed">Reviewed</option>
                              <option value="resolved">Resolved</option>
                            </select>
                          </div>
                          <p className="text-xs text-slate-600 dark:text-slate-300">{fb.message}</p>
                          <div className="text-xs text-slate-400">
                            {fb.userEmail || 'Guest'} · {new Date(fb.createdAt).toLocaleString()}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {section === 'logs' && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
                  <h2 className="text-base font-semibold">Admin Activity Audit Logs</h2>
                  {data.adminLogs.length === 0 ? (
                    <p className="text-sm text-slate-500">No administrative actions recorded yet.</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                          <tr>
                            <th className="py-2">Time</th>
                            <th className="py-2">Admin</th>
                            <th className="py-2">Action</th>
                            <th className="py-2">Target</th>
                            <th className="py-2">Details</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono">
                          {data.adminLogs.map((log) => (
                            <tr key={log.id}>
                              <td className="py-2 pr-3 tabular-nums">{new Date(log.createdAt).toLocaleString()}</td>
                              <td className="py-2 pr-3">{log.adminEmail}</td>
                              <td className="py-2 pr-3">{log.action}</td>
                              <td className="py-2 pr-3">{log.target}</td>
                              <td className="py-2">{log.details}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Confirmation Modal for Destructive Actions */}
      {confirmAction && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div className="w-full max-w-sm rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4 shadow-lg">
            <h3 className="text-base font-bold">{confirmAction.title}</h3>
            <p className="text-sm text-slate-600 dark:text-slate-300">{confirmAction.message}</p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-1.5 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const fn = confirmAction.onConfirm;
                  setConfirmAction(null);
                  void fn();
                }}
                className="rounded-lg bg-red-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-red-700"
              >
                Confirm Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
