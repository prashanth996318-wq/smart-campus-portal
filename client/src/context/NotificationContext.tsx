import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/context/ToastContext';
import { tokenStorage } from '@/utils/storage';
import {
  notificationService,
  type NotificationCategory,
  type NotificationItem,
} from '@/services/notificationService';

interface QrCheckInSocketPayload {
  sessionId: string;
  totalCheckIns: number;
  checkIn?: {
    _id: string;
    student: { _id: string; name: string; email: string };
    method: 'qr_camera' | 'session_code';
    checkedInAt: string;
  };
}

interface NotificationContextValue {
  notifications: NotificationItem[];
  unreadCount: number;
  loading: boolean;
  error: string | null;
  realtimeConnected: boolean;
  lastQrCheckIn: QrCheckInSocketPayload | null;
  categoryFilter: NotificationCategory | 'all';
  setCategoryFilter: (cat: NotificationCategory | 'all') => void;
  refreshNotifications: () => Promise<void>;
  markAsRead: (id: string) => Promise<void>;
  markAllAsRead: () => Promise<void>;
  deleteNotification: (id: string) => Promise<void>;
}

const NotificationContext = createContext<NotificationContextValue | null>(null);

const resolveSocketBaseUrl = (): string => {
  const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000/api/v1';
  return apiUrl.replace(/\/api\/v1\/?$/, '');
};

export function NotificationProvider({ children }: { children: React.ReactNode }) {
  const { user, isAuthenticated } = useAuth();
  const toast = useToast();

  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [realtimeConnected, setRealtimeConnected] = useState(false);
  const [lastQrCheckIn, setLastQrCheckIn] = useState<QrCheckInSocketPayload | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<NotificationCategory | 'all'>('all');

  const socketRef = useRef<Socket | null>(null);

  const refreshNotifications = useCallback(async () => {
    if (!isAuthenticated) return;
    setLoading(true);
    setError(null);
    try {
      const res = await notificationService.list({
        limit: 25,
        ...(categoryFilter !== 'all' ? { category: categoryFilter } : {}),
      });
      setNotifications(res.data || []);
      setUnreadCount(res.unreadCount ?? 0);
    } catch {
      setError('Unable to load notifications.');
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, categoryFilter]);

  useEffect(() => {
    if (!isAuthenticated || !user) {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
      setNotifications([]);
      setUnreadCount(0);
      setRealtimeConnected(false);
      return;
    }

    refreshNotifications();

    const token = tokenStorage.getAccessToken();
    if (!token) return;

    const socket = io(resolveSocketBaseUrl(), {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 8,
      reconnectionDelay: 2000,
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      setRealtimeConnected(true);
      // Recover any missed notifications while disconnected
      refreshNotifications();
    });

    socket.on('disconnect', () => {
      setRealtimeConnected(false);
    });

    socket.on('connect_error', () => {
      setRealtimeConnected(false);
    });

    socket.on(
      'notification:new',
      (payload: { notification?: NotificationItem; unreadCount?: number }) => {
        if (payload?.notification) {
          const incoming = payload.notification;
          setNotifications((prev) => {
            if (prev.some((n) => n._id === incoming._id)) return prev;
            return [incoming, ...prev].slice(0, 30);
          });
          if (incoming.severity === 'absent' || incoming.severity === 'warning') {
            toast.error(incoming.title, incoming.message);
          } else {
            toast.info(incoming.title, incoming.message);
          }
        }
        if (typeof payload?.unreadCount === 'number') {
          setUnreadCount(payload.unreadCount);
        }
      }
    );

    socket.on('qr-session:checkin', (payload: QrCheckInSocketPayload) => {
      if (payload?.sessionId) {
        setLastQrCheckIn(payload);
      }
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
      setRealtimeConnected(false);
    };
  }, [isAuthenticated, user, refreshNotifications, toast]);

  // Authenticated polling fallback when real-time connection is unavailable
  useEffect(() => {
    if (!isAuthenticated || realtimeConnected) return;
    const timer = window.setInterval(async () => {
      try {
        const count = await notificationService.getUnreadCount();
        setUnreadCount((prev) => {
          if (count !== prev) {
            refreshNotifications();
          }
          return count;
        });
      } catch {
        // Silent fallback retry
      }
    }, 20000);
    return () => window.clearInterval(timer);
  }, [isAuthenticated, realtimeConnected, refreshNotifications]);

  const markAsRead = useCallback(async (id: string) => {
    const res = await notificationService.markAsRead(id);
    setNotifications((prev) =>
      prev.map((n) => (n._id === id ? { ...n, isRead: true, readAt: res.data.readAt } : n))
    );
    setUnreadCount(res.unreadCount);
  }, []);

  const markAllAsRead = useCallback(async () => {
    await notificationService.markAllAsRead();
    const nowIso = new Date().toISOString();
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true, readAt: nowIso })));
    setUnreadCount(0);
  }, []);

  const deleteNotification = useCallback(async (id: string) => {
    const res = await notificationService.remove(id);
    setNotifications((prev) => prev.filter((n) => n._id !== id));
    setUnreadCount(res.unreadCount);
  }, []);

  return (
    <NotificationContext.Provider
      value={{
        notifications,
        unreadCount,
        loading,
        error,
        realtimeConnected,
        lastQrCheckIn,
        categoryFilter,
        setCategoryFilter,
        refreshNotifications,
        markAsRead,
        markAllAsRead,
        deleteNotification,
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotifications() {
  const ctx = useContext(NotificationContext);
  if (!ctx) {
    throw new Error('useNotifications must be used within NotificationProvider');
  }
  return ctx;
}
