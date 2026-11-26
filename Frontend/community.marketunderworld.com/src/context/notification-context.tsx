
"use client"

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { useAuth } from '@/context/auth-context';
import { feed, type FeedItem } from '@/lib/api/notifications';

export type NotificationType =
  | 'class' | 'payment' | 'order' | 'message' | 'achievement' | 'forum' | 'system' | 'account'
  | 'booking' | 'application' | 'verification' | 'gig' | 'education' | 'bounty' | 'kyc' | 'escrow' | 'arbiter';

export interface Notification {
  id: string;
  type: NotificationType;
  title: string;
  body: string;
  read: boolean;
  pinned: boolean;
  timestamp: Date;
  actionUrl?: string;
  actionLabel?: string;
  source?: {
    name: string;
    avatar?: string;
    role?: string;
  };
  metadata?: any;
  demo?: boolean;
}

export interface Toast {
  id: string;
  type: 'success' | 'error' | 'warning' | 'info' | 'achievement' | 'payment' | 'class';
  title: string;
  message: string;
  duration?: number;
  action?: {
    label: string;
    onClick: () => void;
  };
}

interface NotificationContextType {
  notifications: Notification[];
  unreadCount: number;
  addNotification: (n: Omit<Notification, 'id' | 'read' | 'pinned' | 'timestamp'>) => void;
  markAsRead: (id: string) => void;
  markAllAsRead: () => void;
  deleteNotification: (id: string) => void;
  clearAll: () => void;
  togglePin: (id: string) => void;
  toasts: Toast[];
  addToast: (t: Omit<Toast, 'id'>) => void;
  removeToast: (id: string) => void;
}

const NotificationContext = createContext<NotificationContextType | undefined>(undefined);

// Notifications come from the server feed (community-service) while signed in. Anything raised
// locally through addNotification is kept alongside it until the page reloads.
const POLL_MS = 60_000;

const fromFeed = (i: FeedItem): Notification => ({
  id: i.id,
  type: i.type as NotificationType,
  title: i.title,
  body: i.body,
  read: i.read,
  pinned: false,
  timestamp: new Date(i.createdAt),
  actionUrl: i.url ?? undefined,
  actionLabel: i.url ? 'Open' : undefined,
  metadata: { server: true },
});

const DEFAULT_DEMO_NOTIFICATIONS: Notification[] = [
  {
    id: 'notif-arbiter-1',
    type: 'arbiter',
    title: '🛡️ Neutral Arbiter @arbiter_dan Verified Inspection',
    body: 'Three-party escrow session #ESC-YT-901 active: 15-minute live YouTube inspection verified for Unfiltered Fame (63.2K Subs).',
    read: false,
    pinned: true,
    timestamp: new Date(Date.now() - 3 * 60 * 1000),
    actionUrl: '/marketplace/social-media/listings/201-youtube-63k-unfiltered-fame-factsgalaxy',
    actionLabel: 'View Inspection',
    source: { name: 'Escrow Arbiter @arbiter_dan', role: 'Super Admin Mediator' },
  },
  {
    id: 'notif-vendor-1',
    type: 'order',
    title: '📹 Vendor @factogalaxy Dispatched Studio Invite',
    body: 'Google YouTube Studio Viewer Role invitation ready for dispatch to your Gmail for 15-minute live inspection.',
    read: false,
    pinned: false,
    timestamp: new Date(Date.now() - 12 * 60 * 1000),
    actionUrl: '/marketplace/social-media/listings/201-youtube-63k-unfiltered-fame-factsgalaxy',
    actionLabel: 'Open Studio',
    source: { name: '@factogalaxy', role: 'Verified Channel Seller' },
  },
  {
    id: 'notif-escrow-1',
    type: 'escrow',
    title: '🔒 Escrow Vault Deposit Confirmed',
    body: '$890.00 locked in multi-sig trust escrow. Funds remain frozen during the 7-day Google Primary Owner transfer period.',
    read: false,
    pinned: false,
    timestamp: new Date(Date.now() - 45 * 60 * 1000),
    actionUrl: '/marketplace/social-media/admin?tab=orders',
    actionLabel: 'Escrow Vault',
    source: { name: 'Hell Road Escrow Trust', role: 'Automated Multi-Sig' },
  },
  {
    id: 'notif-trial-1',
    type: 'message',
    title: '⚡ 15-Minute Trial Sandbox Initialized',
    body: 'Claude Pro Sonnet 3.5 test account ready with Artifacts preview quota. Test response times risk-free.',
    read: true,
    pinned: false,
    timestamp: new Date(Date.now() - 2 * 3600 * 1000),
    actionUrl: '/marketplace/social-media/listings/106-claude-ai-monthly-subscription-for-sale',
    actionLabel: 'Test Account',
    source: { name: '@shami', role: 'AI Verified Vendor' },
  },
];

export function NotificationProvider({ children }: { children: React.ReactNode }) {
  const { isAuthenticated } = useAuth();
  const [notifications, setNotifications] = useState<Notification[]>(DEFAULT_DEMO_NOTIFICATIONS);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const knownIds = React.useRef<Set<string> | null>(null);

  const unreadCount = notifications.filter(n => !n.read).length;

  const addToast = useCallback((t: Omit<Toast, 'id'>) => {
    const id = Math.random().toString(36).substr(2, 9);
    setToasts(prev => [...prev, { ...t, id }].slice(-4)); // Max 4 toasts
  }, []);

  useEffect(() => {
    if (!isAuthenticated) {
      knownIds.current = null;
      setNotifications(prev => prev.filter(n => !n.metadata?.server));
      return;
    }
    let alive = true;
    const load = async () => {
      try {
        const data = await feed.list();
        if (!alive || !data) return;
        const items = data.items.map(fromFeed);
        // After the first load, announce anything that arrived since the last poll.
        if (knownIds.current) {
          for (const n of items) {
            if (!n.read && !knownIds.current.has(n.id)) addToast({ type: 'info', title: n.title, message: n.body, duration: 6000 });
          }
        }
        knownIds.current = new Set(items.map(n => n.id));
        setNotifications(prev => [...prev.filter(n => !n.metadata?.server), ...items]);
      } catch { /* a missed poll is harmless; try again next tick */ }
    };
    load();
    const timer = setInterval(load, POLL_MS);
    return () => { alive = false; clearInterval(timer); };
  }, [isAuthenticated, addToast]);

  const addNotification = useCallback((n: Omit<Notification, 'id' | 'read' | 'pinned' | 'timestamp'>) => {
    const newNotif: Notification = {
      ...n,
      id: Math.random().toString(36).substr(2, 9),
      read: false,
      pinned: false,
      timestamp: new Date()
    };
    setNotifications(prev => [newNotif, ...prev]);
  }, []);

  const isServer = (id: string) => notifications.find(n => n.id === id)?.metadata?.server === true;

  const markAsRead = (id: string) => {
    setNotifications(prev => prev.map(n => n.id === id ? { ...n, read: true } : n));
    if (isServer(id)) feed.markRead(id).catch(() => {});
  };

  const markAllAsRead = () => {
    setNotifications(prev => prev.map(n => ({ ...n, read: true })));
    if (notifications.some(n => n.metadata?.server)) feed.markAllRead().catch(() => {});
  };

  const deleteNotification = (id: string) => {
    if (isServer(id)) feed.remove(id).catch(() => {});
    setNotifications(prev => prev.filter(n => n.id !== id));
  };

  const clearAll = () => {
    notifications.filter(n => n.metadata?.server).forEach(n => feed.remove(n.id).catch(() => {}));
    setNotifications([]);
  };

  const togglePin = (id: string) => {
    setNotifications(prev => prev.map(n => n.id === id ? { ...n, pinned: !n.pinned } : n));
  };

  const removeToast = (id: string) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  };

  return (
    <NotificationContext.Provider value={{ 
      notifications, 
      unreadCount, 
      addNotification, 
      markAsRead, 
      markAllAsRead, 
      deleteNotification, 
      clearAll, 
      togglePin,
      toasts,
      addToast,
      removeToast
    }}>
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotifications() {
  const context = useContext(NotificationContext);
  if (!context) throw new Error('useNotifications must be used within NotificationProvider');
  return context;
}
