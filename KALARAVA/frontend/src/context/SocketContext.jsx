import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { io } from 'socket.io-client';
import api from '../services/api';
import { useAuth } from './AuthContext';

const SocketContext = createContext(null);

export function SocketProvider({ children }) {
  const { user, token, notify } = useAuth();
  const [notifications, setNotifications] = useState([]);
  const [connected, setConnected] = useState(false);
  const [lastScoreEvent, setLastScoreEvent] = useState(null);
  const [lastPaymentEvent, setLastPaymentEvent] = useState(null);

  const refreshNotifications = async () => {
    if (!token || !user || user.role !== 'student') {
      setNotifications([]);
      return;
    }
    try {
      const { data } = await api.get('/notifications');
      setNotifications(Array.isArray(data) ? data : []);
    } catch {
      // ignore if offline
    }
  };

  useEffect(() => {
    if (token && user?.role === 'student') {
      refreshNotifications();
    } else {
      setNotifications([]);
    }

    const socketUrl = import.meta.env.DEV
      ? `${window.location.protocol}//${window.location.hostname}:5000`
      : (import.meta.env.VITE_API_URL || 'http://localhost:5000').replace(/\/api\/?$/, '');

    const socket = io(socketUrl, {
      auth: token ? { token } : {},
      transports: ['polling', 'websocket'],
    });

    socket.on('connect', () => setConnected(true));
    socket.on('disconnect', () => setConnected(false));

    socket.on('notification:new', (notif) => {
      if (user?.role !== 'student') return;
      setNotifications((prev) => [notif, ...prev.filter((p) => p._id !== notif._id)]);
      notify(notif.title || notif.message, 'info');
    });

    socket.on('sports:score-update', (payload) => {
      setLastScoreEvent({ ...payload, receivedAt: Date.now() });
    });

    socket.on('payment:verified', (payload) => {
      setLastPaymentEvent({ type: 'verified', ...payload, receivedAt: Date.now() });
    });

    socket.on('payment:failed', (payload) => {
      setLastPaymentEvent({ type: 'failed', ...payload, receivedAt: Date.now() });
    });

    socket.on('payment:under_review', (payload) => {
      setLastPaymentEvent({ type: 'under_review', ...payload, receivedAt: Date.now() });
    });

    socket.on('payment:pending', (payload) => {
      setLastPaymentEvent({ type: 'pending', ...payload, receivedAt: Date.now() });
    });

    socket.on('payment:refunded', (payload) => {
      setLastPaymentEvent({ type: 'refunded', ...payload, receivedAt: Date.now() });
    });

    return () => {
      socket.disconnect();
    };
  }, [token, user?._id]);

  const markRead = async (id) => {
    try {
      await api.put(`/notifications/${id}/read`);
      setNotifications((prev) =>
        prev.map((n) => (n._id === id ? { ...n, isRead: true } : n))
      );
    } catch {
      // ignore
    }
  };

  const markAllRead = async () => {
    try {
      await api.put('/notifications/read-all');
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    } catch {
      // ignore
    }
  };

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.isRead).length,
    [notifications]
  );

  const value = useMemo(
    () => ({
      notifications,
      unreadCount,
      connected,
      lastScoreEvent,
      lastPaymentEvent,
      refreshNotifications,
      markRead,
      markAllRead,
    }),
    [notifications, unreadCount, connected, lastScoreEvent, lastPaymentEvent]
  );

  return <SocketContext.Provider value={value}>{children}</SocketContext.Provider>;
}

export const useSocket = () => useContext(SocketContext);
