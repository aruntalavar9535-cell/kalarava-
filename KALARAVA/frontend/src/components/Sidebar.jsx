import React, { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, CalendarDays, CalendarCheck, Bell, CreditCard, UserRound,
  LogOut, PlusCircle, ClipboardList, Users, BarChart3, Menu, X, Layers, Radio,
  QrCode, Award, MessageSquareText, Building2
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import NotificationBell from './NotificationBell';

const STUDENT_ITEMS = [
  { to: '/student/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/events', label: 'All Events', icon: CalendarDays },
  { to: '/live-scores', label: 'Live Scores', icon: Radio },
  { to: '/student/my-events', label: 'My Events & QR', icon: CalendarCheck },
  { to: '/student/certificates', label: 'My Certificates', icon: Award },
  { to: '/student/feedback', label: 'My Feedback', icon: MessageSquareText },
  { to: '/student/notifications', label: 'Notifications', icon: Bell },
  { to: '/student/payments', label: 'Payment History', icon: CreditCard },
  { to: '/student/profile', label: 'My Profile', icon: UserRound },
];

const ADMIN_ITEMS = [
  { to: '/admin/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/admin/add-event', label: 'Add Event', icon: PlusCircle },
  { to: '/admin/manage-events', label: 'Manage Events', icon: Layers },
  { to: '/admin/qr-scanner', label: 'QR Attendance', icon: QrCode },
  { to: '/admin/certificates', label: 'Certificates', icon: Award },
  { to: '/admin/live-scores', label: 'Live Sports Scores', icon: Radio },
  { to: '/admin/students', label: 'Student Details', icon: Users },
  { to: '/admin/registrations', label: 'Event Registrations', icon: ClipboardList },
  { to: '/admin/payments', label: 'Payment Details', icon: CreditCard },
  { to: '/admin/notifications', label: 'Send Notifications', icon: Bell },
  { to: '/admin/feedback', label: 'Feedback Moderation', icon: MessageSquareText },
  { to: '/admin/reports', label: 'Event Analytics', icon: BarChart3 },
];

const SUPER_ADMIN_ITEMS = [
  { to: '/super-admin/colleges', label: 'Colleges & Admins', icon: Building2 },
  ...ADMIN_ITEMS,
];

export default function Sidebar({ title = 'Dashboard', children }) {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();

  const items =
    user?.role === 'super_admin'
      ? SUPER_ADMIN_ITEMS
      : user?.role === 'admin'
        ? ADMIN_ITEMS
        : STUDENT_ITEMS;

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  return (
    <div className="dashboard-layout">
      <aside className={`sidebar ${open ? 'side-open' : ''}`}>
        <div className="side-top-row">
          <Link to="/" className="brand side-brand">
            <span className="brand-mark">K</span>
            <span>KALARAVA</span>
          </Link>
          <button type="button" className="mobile-menu" onClick={() => setOpen(false)} aria-label="Close menu">
            <X size={20} />
          </button>
        </div>

        <div className="side-label">
          {user?.role === 'super_admin'
            ? 'SUPER ADMIN'
            : user?.role === 'admin'
              ? `${user?.collegeCode || 'COLLEGE'} ADMIN`
              : `${user?.collegeCode || 'STUDENT'} PORTAL`}
        </div>

        <nav className="side-nav">
          {items.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setOpen(false)}
                className={({ isActive }) => `side-link ${isActive ? 'active' : ''}`}
              >
                <Icon size={18} />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="sidebar-bottom">
          <button type="button" className="side-link logout-btn" onClick={handleLogout}>
            <LogOut size={18} />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      <main className="dash-main">
        <header className="dash-top">
          <button type="button" className="mobile-menu dash-menu" onClick={() => setOpen(true)} aria-label="Open menu">
            <Menu size={22} />
          </button>
          <span className="crumb">KALARAVA <span>/</span> {title}</span>
          <div className="dash-top-right">
            <NotificationBell />
            <div className="header-user">
              <span className="avatar">{user?.fullName?.[0] || 'U'}</span>
              <span>
                {user?.fullName}
                <small>
                  {user?.role === 'super_admin'
                    ? 'Super Admin'
                    : user?.role === 'admin'
                      ? 'Administrator'
                      : user?.usn || 'Student'}
                </small>
              </span>
            </div>
          </div>
        </header>
        <div className="dash-content">{children}</div>
      </main>
    </div>
  );
}
