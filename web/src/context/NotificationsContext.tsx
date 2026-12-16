import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { supabase } from '../lib/supabase';
import {
  fetchResolvedNotificationData,
  REPORTS_UPDATED_EVENT,
} from '../lib/reportsApi';
import {
  buildResolvedNotifications,
  countUnreadNotifications,
  findNewlyResolved,
  type ResolvedNotification,
} from '../lib/notifications';
import { useAuth } from './AuthContext';

const STORAGE_KEY = 'bih_read_notifications_v1';
const MAX_STORED_READ_IDS = 200;
const POLL_INTERVAL_MS = 20_000;

function loadStoredReadIds(): Set<string> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return new Set(parsed.filter((v): v is string => typeof v === 'string'));
    }
  } catch {
    // ignore corrupted storage
  }
  return new Set();
}

function saveStoredReadIds(ids: Set<string>): void {
  try {
    const arr = Array.from(ids).slice(-MAX_STORED_READ_IDS);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(arr));
  } catch {
    // ignore quota errors
  }
}

interface NotificationsContextValue {
  notifications: ResolvedNotification[];
  readIds: Set<string>;
  unreadCount: number;
  loading: boolean;
  isOpen: boolean;
  toasts: ResolvedNotification[];
  openSidebar: () => void;
  closeSidebar: () => void;
  toggleSidebar: () => void;
  markAsRead: (id: string) => void;
  markAllAsRead: () => void;
  dismissToast: (id: string) => void;
  refresh: () => Promise<void>;
}

const NotificationsContext = createContext<NotificationsContextValue>({
  notifications: [],
  readIds: new Set(),
  unreadCount: 0,
  loading: false,
  isOpen: false,
  toasts: [],
  openSidebar: () => {},
  closeSidebar: () => {},
  toggleSidebar: () => {},
  markAsRead: () => {},
  markAllAsRead: () => {},
  dismissToast: () => {},
  refresh: async () => {},
});

export const useNotifications = () => useContext(NotificationsContext);

export function NotificationsProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [notifications, setNotifications] = useState<ResolvedNotification[]>([]);
  const [readIds, setReadIds] = useState<Set<string>>(() => loadStoredReadIds());
  const [loading, setLoading] = useState(true);
  const [isOpen, setIsOpen] = useState(false);
  const [toasts, setToasts] = useState<ResolvedNotification[]>([]);

  const hydratedRef = useRef(false);
  const prevItemsRef = useRef<ResolvedNotification[]>([]);
  const readIdsRef = useRef<Set<string>>(readIds);
  const isOpenRef = useRef(isOpen);

  useEffect(() => {
    readIdsRef.current = readIds;
  }, [readIds]);

  useEffect(() => {
    isOpenRef.current = isOpen;
  }, [isOpen]);

  const refresh = useCallback(async () => {
    try {
      const { reports, ownReportIds, historyByReportId } = await fetchResolvedNotificationData(
        user?.id ?? null
      );
      const next = buildResolvedNotifications(reports, ownReportIds, historyByReportId);

      if (hydratedRef.current) {
        const newly = findNewlyResolved(prevItemsRef.current, next, readIdsRef.current);
        if (newly.length > 0) {
          const modalOpen =
            isOpenRef.current ||
            Boolean(document.querySelector('dialog:modal, dialog[open].modal-open'));
          if (!modalOpen) {
            setToasts((prev) => {
              const seen = new Set(prev.map((t) => t.id));
              const additions = newly.filter((item) => !seen.has(item.id));
              return [...additions, ...prev].slice(0, 3);
            });
          }
        }
      } else {
        hydratedRef.current = true;
      }

      prevItemsRef.current = next;
      setNotifications(next);
    } catch {
      // Keep previous list quietly on transient network hiccup
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    void refresh();

    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void refresh();
      }
    }, POLL_INTERVAL_MS);

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void refresh();
      }
    };
    const onReportsUpdated = () => {
      void refresh();
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener(REPORTS_UPDATED_EVENT, onReportsUpdated);

    const channel = supabase
      .channel('web-resolved-notifications')
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'reports' },
        () => {
          void refresh();
        }
      )
      .subscribe();

    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener(REPORTS_UPDATED_EVENT, onReportsUpdated);
      void supabase.removeChannel(channel);
    };
  }, [refresh]);

  const markAsRead = useCallback((id: string) => {
    setReadIds((prev) => {
      if (prev.has(id)) return prev;
      const next = new Set(prev);
      next.add(id);
      saveStoredReadIds(next);
      return next;
    });
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const markAllAsRead = useCallback(() => {
    setReadIds((prev) => {
      const next = new Set(prev);
      for (const item of prevItemsRef.current) {
        next.add(item.id);
      }
      saveStoredReadIds(next);
      return next;
    });
    setToasts([]);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const openSidebar = useCallback(() => {
    setIsOpen(true);
    setToasts([]);
  }, []);

  const closeSidebar = useCallback(() => {
    setIsOpen(false);
  }, []);

  const toggleSidebar = useCallback(() => {
    setIsOpen((prev) => {
      if (!prev) setToasts([]);
      return !prev;
    });
  }, []);

  const unreadCount = useMemo(
    () => countUnreadNotifications(notifications, readIds),
    [notifications, readIds]
  );

  const value = useMemo(
    () => ({
      notifications,
      readIds,
      unreadCount,
      loading,
      isOpen,
      toasts,
      openSidebar,
      closeSidebar,
      toggleSidebar,
      markAsRead,
      markAllAsRead,
      dismissToast,
      refresh,
    }),
    [
      notifications,
      readIds,
      unreadCount,
      loading,
      isOpen,
      toasts,
      openSidebar,
      closeSidebar,
      toggleSidebar,
      markAsRead,
      markAllAsRead,
      dismissToast,
      refresh,
    ]
  );

  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>;
}
