import { LocalHistoryEntry } from '../types/platform';

const DB_NAME = 'everything_converter_db';
const DB_VERSION = 2;
const STORE_HISTORY = 'tool_history';
const STORE_PREFS = 'guest_prefs';
const STORE_DRAFTS = 'document_drafts';

export interface LocalDocumentDraft {
  id: string;
  toolSlug: string;
  title: string;
  data: Record<string, unknown>;
  updatedAt: string;
}

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_HISTORY)) {
          db.createObjectStore(STORE_HISTORY, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_PREFS)) {
          db.createObjectStore(STORE_PREFS, { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains(STORE_DRAFTS)) {
          db.createObjectStore(STORE_DRAFTS, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function getGuestPref<T>(key: string, fallback: T): Promise<T> {
  const db = await openDb();
  if (!db) return fallback;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_PREFS, 'readonly');
      const req = tx.objectStore(STORE_PREFS).get(key);
      req.onsuccess = () => {
        const val = req.result as { key: string; value: T } | undefined;
        resolve(val ? val.value : fallback);
      };
      req.onerror = () => resolve(fallback);
    } catch {
      resolve(fallback);
    }
  });
}

export async function setGuestPref<T>(key: string, value: T): Promise<void> {
  const db = await openDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_PREFS, 'readwrite');
      tx.objectStore(STORE_PREFS).put({ key, value });
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function addHistoryEntry(entry: Omit<LocalHistoryEntry, 'id' | 'timestamp'>): Promise<LocalHistoryEntry> {
  const full: LocalHistoryEntry = {
    ...entry,
    id: `hist_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
  };
  const db = await openDb();
  if (!db) return full;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_HISTORY, 'readwrite');
      tx.objectStore(STORE_HISTORY).put(full);
      tx.oncomplete = () => resolve(full);
      tx.onerror = () => resolve(full);
    } catch {
      resolve(full);
    }
  });
}

export async function getHistoryEntries(limit = 40): Promise<LocalHistoryEntry[]> {
  const db = await openDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_HISTORY, 'readonly');
      const req = tx.objectStore(STORE_HISTORY).getAll();
      req.onsuccess = () => {
        const all = (req.result as LocalHistoryEntry[]) || [];
        all.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
        resolve(all.slice(0, limit));
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function saveLocalDraft(
  draft: Omit<LocalDocumentDraft, 'id' | 'updatedAt'> & { id?: string },
): Promise<LocalDocumentDraft> {
  const entry: LocalDocumentDraft = {
    id: draft.id || `draft_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    toolSlug: draft.toolSlug,
    title: draft.title,
    data: draft.data,
    updatedAt: new Date().toISOString(),
  };
  const db = await openDb();
  if (!db) {
    try {
      const existing = JSON.parse(localStorage.getItem('ec_local_drafts') || '[]') as LocalDocumentDraft[];
      const next = [entry, ...existing.filter((d) => d.id !== entry.id)].slice(0, 50);
      localStorage.setItem('ec_local_drafts', JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
    return entry;
  }
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_DRAFTS, 'readwrite');
      tx.objectStore(STORE_DRAFTS).put(entry);
      tx.oncomplete = () => resolve(entry);
      tx.onerror = () => resolve(entry);
    } catch {
      resolve(entry);
    }
  });
}

export async function getLocalDrafts(toolSlug?: string): Promise<LocalDocumentDraft[]> {
  const db = await openDb();
  if (!db) {
    try {
      const existing = JSON.parse(localStorage.getItem('ec_local_drafts') || '[]') as LocalDocumentDraft[];
      return (toolSlug ? existing.filter((d) => d.toolSlug === toolSlug) : existing).sort((a, b) =>
        b.updatedAt.localeCompare(a.updatedAt),
      );
    } catch {
      return [];
    }
  }
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_DRAFTS, 'readonly');
      const req = tx.objectStore(STORE_DRAFTS).getAll();
      req.onsuccess = () => {
        const all = ((req.result as LocalDocumentDraft[]) || []).filter((d) => !toolSlug || d.toolSlug === toolSlug);
        all.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
        resolve(all);
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function deleteLocalDraft(id: string): Promise<void> {
  const db = await openDb();
  if (!db) {
    try {
      const existing = JSON.parse(localStorage.getItem('ec_local_drafts') || '[]') as LocalDocumentDraft[];
      localStorage.setItem('ec_local_drafts', JSON.stringify(existing.filter((d) => d.id !== id)));
    } catch {
      // ignore
    }
    return;
  }
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_DRAFTS, 'readwrite');
      tx.objectStore(STORE_DRAFTS).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function clearAllLocalData(): Promise<void> {
  try {
    localStorage.removeItem('ec_local_drafts');
  } catch {
    // ignore
  }
  const db = await openDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction([STORE_HISTORY, STORE_PREFS, STORE_DRAFTS], 'readwrite');
      tx.objectStore(STORE_HISTORY).clear();
      tx.objectStore(STORE_PREFS).clear();
      tx.objectStore(STORE_DRAFTS).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}
