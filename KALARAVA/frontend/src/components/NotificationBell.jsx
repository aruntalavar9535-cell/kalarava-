import React from 'react';
import { Bell } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useSocket } from '../context/SocketContext';
import { useAuth } from '../context/AuthContext';

export default function NotificationBell() {
  const { unreadCount, connected } = useSocket();
  const { user } = useAuth();

  if (!user || user.role !== 'student') return null;

  return (
    <Link to="/student/notifications" className="notif-bell" title={connected ? 'Live notifications active' : 'Notifications'}>
      <Bell size={18} />
      {unreadCount > 0 && <span className="notif-badge">{unreadCount > 99 ? '99+' : unreadCount}</span>}
      {connected && <span className="live-dot" title="Connected" />}
    </Link>
  );
}
