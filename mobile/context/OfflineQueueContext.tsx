import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Directory, File as ExpoFile, Paths } from 'expo-file-system';
import { useAuth } from './AuthContext';
import { submitReport } from '../lib/reportsApi';
import {
  enqueueOfflineDraft,
  isLikelyNetworkError,
  markDraftSyncError,
  removeOfflineDraft,
  type QueuedReportDraft,
} from '../lib/offlineQueue';
import type { ReportCategoryId, ReportPriorityId } from '../constants/Categories';

const STORAGE_KEY = 'bih_offline_report_queue_v1';

interface QueueDraftInput {
  category: ReportCategoryId;
  description: string;
  priority: ReportPriorityId;
  location: { latitude: number; longitude: number };
  adresa: string | null;
  opcina: string | null;
  photos: string[];
}

interface OfflineQueueContextValue {
  drafts: QueuedReportDraft[];
  syncing: boolean;
  queueDraft: (input: QueueDraftInput) => Promise<QueuedReportDraft>;
  removeDraft: (id: string) => Promise<void>;
  syncDrafts: (onlyId?: string) => Promise<{ sent: number; failed: number }>;
}

const OfflineQueueContext = createContext<OfflineQueueContextValue>({
  drafts: [],
  syncing: false,
  queueDraft: async () => {
    throw new Error('OfflineQueueProvider not mounted');
  },
  removeDraft: async () => {},
  syncDrafts: async () => ({ sent: 0, failed: 0 }),
});

export const useOfflineQueue = () => useContext(OfflineQueueContext);

function persistPhotosForOffline(uris: string[], draftId: string): string[] {
  if (Platform.OS === 'web' || uris.length === 0) return uris;
  try {
    const dir = new Directory(Paths.document, 'offline-drafts');
    if (!dir.exists) {
      dir.create({ intermediates: true, idempotent: true });
    }
    return uris.map((uri, idx) => {
      try {
        const src = new ExpoFile(uri);
        if (!src.exists) return uri;
        const ext = uri.split('?')[0].split('.').pop()?.toLowerCase() || 'jpg';
        const dest = new ExpoFile(dir, `${draftId}-${idx}.${ext}`);
        src.copy(dest);
        return dest.uri;
      } catch {
        return uri;
      }
    });
  } catch {
    return uris;
  }
}

export function OfflineQueueProvider({ children }: { children: React.ReactNode }) {
  const { user, session, authReady, refreshSession } = useAuth();
  const [drafts, setDrafts] = useState<QueuedReportDraft[]>([]);
  const [syncing, setSyncing] = useState(false);

  const draftsRef = useRef<QueuedReportDraft[]>([]);
  const syncingRef = useRef(false);
  const appStateRef = useRef<string>(AppState.currentState ?? 'active');

  useEffect(() => {
    draftsRef.current = drafts;
  }, [drafts]);

  useEffect(() => {
    let mounted = true;
    AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        if (!mounted || !raw) return;
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setDrafts(parsed as QueuedReportDraft[]);
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  const persistQueue = useCallback(async (next: QueuedReportDraft[]) => {
    draftsRef.current = next;
    setDrafts(next);
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).catch(() => {});
  }, []);

  const queueDraft = useCallback(
    async (input: QueueDraftInput): Promise<QueuedReportDraft> => {
      const id = `draft-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const safePhotos = persistPhotosForOffline(input.photos, id);
      const draft: QueuedReportDraft = {
        id,
        category: input.category,
        description: input.description.trim(),
        priority: input.priority,
        location: input.location,
        adresa: input.adresa,
        opcina: input.opcina,
        photos: safePhotos,
        createdAt: new Date().toISOString(),
        lastError: null,
      };
      const next = enqueueOfflineDraft(draftsRef.current, draft);
      await persistQueue(next);
      return draft;
    },
    [persistQueue]
  );

  const removeDraft = useCallback(
    async (id: string) => {
      const next = removeOfflineDraft(draftsRef.current, id);
      await persistQueue(next);
    },
    [persistQueue]
  );

  const syncDrafts = useCallback(
    async (onlyId?: string): Promise<{ sent: number; failed: number }> => {
      if (syncingRef.current || draftsRef.current.length === 0) {
        return { sent: 0, failed: 0 };
      }

      syncingRef.current = true;
      setSyncing(true);
      let sent = 0;
      let failed = 0;

      try {
        const activeUser = user ?? (await refreshSession());
        if (!activeUser) {
          return { sent: 0, failed: draftsRef.current.length };
        }

        const targets = onlyId
          ? draftsRef.current.filter((d) => d.id === onlyId)
          : [...draftsRef.current].reverse();

        let currentQueue = draftsRef.current;

        for (const draft of targets) {
          try {
            await submitReport({
              user: activeUser,
              session,
              category: draft.category,
              description: draft.description,
              priority: draft.priority,
              location: draft.location,
              adresa: draft.adresa,
              opcina: draft.opcina,
              photos: draft.photos,
            });
            currentQueue = removeOfflineDraft(currentQueue, draft.id);
            await persistQueue(currentQueue);
            sent += 1;
          } catch (err) {
            failed += 1;
            const msg = err instanceof Error ? err.message : 'Slanje nije uspjelo.';
            currentQueue = markDraftSyncError(currentQueue, draft.id, msg);
            await persistQueue(currentQueue);
            // Stop loop early if offline or server cooldown is active
            if (isLikelyNetworkError(err) || msg.toLowerCase().includes('spama')) {
              break;
            }
          }
        }
      } finally {
        syncingRef.current = false;
        setSyncing(false);
      }

      return { sent, failed };
    },
    [persistQueue, refreshSession, session, user]
  );

  // Auto-sync queued drafts on foreground return and periodically while drafts exist
  useEffect(() => {
    if (!authReady) return;

    const sub = AppState.addEventListener('change', (nextState) => {
      const wasBackground = appStateRef.current !== 'active';
      appStateRef.current = nextState;
      if (wasBackground && nextState === 'active' && draftsRef.current.length > 0) {
        void syncDrafts();
      }
    });

    const interval = setInterval(() => {
      if (appStateRef.current === 'active' && draftsRef.current.length > 0) {
        void syncDrafts();
      }
    }, 30_000);

    return () => {
      sub.remove();
      clearInterval(interval);
    };
  }, [authReady, syncDrafts]);

  const value = useMemo(
    () => ({ drafts, syncing, queueDraft, removeDraft, syncDrafts }),
    [drafts, syncing, queueDraft, removeDraft, syncDrafts]
  );

  return <OfflineQueueContext.Provider value={value}>{children}</OfflineQueueContext.Provider>;
}
