import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../lib/supabase';
import { fetchResolvedNotificationData } from '../lib/reportsApi';
import {
  buildResolvedNotifications,
  countUnreadNotifications,
  type ResolvedNotification,
} from '../lib/notifications';
import { useAuth } from './AuthContext';

const STORAGE_KEY = 'bih_read_notifications_v1';
const MAX_STORED_READ_IDS = 200;
const POLL_INTERVAL_MS = 20_000;

interface NotificationsContextValue {
  notifications: ResolvedNotification[];
  readIds: Set<string>;
  unreadCount: number;
  loading: boolean;
  isOpen: boolean;
  openSidebar: () => void;
  closeSidebar: () => void;
  toggleSidebar: () => void;
  markAsRead: (id: string) => void;
  markAllAsRead: () => void;
  refresh: () => Promise<void>;
}

const NotificationsContext = createContext<NotificationsContextValue>({
  notifications: [],
  readIds: new Set(),
  unreadCount: 0,
  loading: false,
  isOpen: false,
  openSidebar: () => {},
  closeSidebar: () => {},
  toggleSidebar: () => {},
  markAsRead: () => {},
  markAllAsRead: () => {},
  refresh: async () => {},
});

export const useNotifications = () => useContext(NotificationsContext);

export function NotificationsProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [notifications, setNotifications] = useState<ResolvedNotification[]>([]);
  const [readIds, setReadIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [isOpen, setIsOpen] = useState(false);

  const notificationsRef = useRef<ResolvedNotification[]>([]);
  const appStateRef = useRef<string>(AppState.currentState ?? 'active');

  useEffect(() => {
    notificationsRef.current = notifications;
  }, [notifications]);

  useEffect(() => {
    let mounted = true;
    AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        if (!mounted || !raw) return;
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setReadIds(new Set(parsed.filter((v): v is string => typeof v === 'string')));
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  const persistReadIds = useCallback((next: Set<string>) => {
    const arr = Array.from(next).slice(-MAX_STORED_READ_IDS);
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(arr)).catch(() => {});
  }, []);

  const refresh = useCallback(async () => {
    try {
      const { reports, ownReportIds, historyByReportId } = await fetchResolvedNotificationData(
        user?.id ?? null
      );
      const next = buildResolvedNotifications(reports, ownReportIds, historyByReportId);
      setNotifications(next);
    } catch {
      // Keep current notifications on transient network error
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    void refresh();

    const interval = setInterval(() => {
      if (appStateRef.current === 'active') {
        void refresh();
      }
    }, POLL_INTERVAL_MS);

    const appStateSub = AppState.addEventListener('change', (nextState) => {
      const wasBackground = appStateRef.current !== 'active';
      appStateRef.current = nextState;
      if (wasBackground && nextState === 'active') {
        void refresh();
      }
    });

    const channel = supabase
      .channel('mobile-resolved-notifications')
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'reports' },
        () => {
          void refresh();
        }
      )
      .subscribe();

    return () => {
      clearInterval(interval);
      appStateSub.remove();
      void supabase.removeChannel(channel);
    };
  }, [refresh]);

  const markAsRead = useCallback(
    (id: string) => {
      setReadIds((prev) => {
        if (prev.has(id)) return prev;
        const next = new Set(prev);
        next.add(id);
        persistReadIds(next);
        return next;
      });
    },
    [persistReadIds]
  );

  const markAllAsRead = useCallback(() => {
    setReadIds((prev) => {
      const next = new Set(prev);
      for (const item of notificationsRef.current) {
        next.add(item.id);
      }
      persistReadIds(next);
      return next;
    });
  }, [persistReadIds]);

  const openSidebar = useCallback(() => setIsOpen(true), []);
  const closeSidebar = useCallback(() => setIsOpen(false), []);
  const toggleSidebar = useCallback(() => setIsOpen((prev) => !prev), []);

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
      openSidebar,
      closeSidebar,
      toggleSidebar,
      markAsRead,
      markAllAsRead,
      refresh,
    }),
    [
      notifications,
      readIds,
      unreadCount,
      loading,
      isOpen,
      openSidebar,
      closeSidebar,
      toggleSidebar,
      markAsRead,
      markAllAsRead,
      refresh,
    ]
  );

  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>;
}
