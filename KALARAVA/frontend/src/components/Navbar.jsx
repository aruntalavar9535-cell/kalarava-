import React, { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { Menu, X, LogOut } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import NotificationBell from './NotificationBell';

export default function Navbar({ transparent = false }) {
  const { user, logout } = useAuth();
  const [mobile, setMobile] = useState(false);
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    setMobile(false);
    navigate('/');
  };

  const dashLink = user?.role === 'admin' ? '/admin/dashboard' : '/student/dashboard';

  return (
    <header className={`topbar${transparent ? ' topbar-glass' : ''}`}>
      <Link to="/" className="brand" onClick={() => setMobile(false)}>
        <span className="brand-mark">K</span>
        <span>KALARAVA</span>
      </Link>

      <button
        type="button"
        className="mobile-menu"
        onClick={() => setMobile((v) => !v)}
        aria-label="Toggle menu"
      >
        {mobile ? <X size={22} /> : <Menu size={22} />}
      </button>

      <nav className={mobile ? 'nav-links show' : 'nav-links'}>
        <NavLink to="/" onClick={() => setMobile(false)}>Home</NavLink>
        <NavLink to="/events" onClick={() => setMobile(false)}>Events</NavLink>
        <NavLink to="/live-scores" onClick={() => setMobile(false)}>Live Scores</NavLink>
        {user ? (
          <NavLink to={dashLink} onClick={() => setMobile(false)}>Dashboard</NavLink>
        ) : (
          <>
            <NavLink to="/student/login" onClick={() => setMobile(false)}>Student Login</NavLink>
            <NavLink to="/admin/login" onClick={() => setMobile(false)}>Admin Login</NavLink>
          </>
        )}
      </nav>

      <div className="header-actions">
        {user ? (
          <>
            <NotificationBell />
            <Link to={dashLink} className="header-user">
              <span className="avatar">{user.fullName?.[0] || 'U'}</span>
              <span>
                {user.fullName}
                <small>{user.role}</small>
              </span>
            </Link>
            <button type="button" className="btn btn-outline btn-small" onClick={handleLogout}>
              <LogOut size={14} /> Logout
            </button>
          </>
        ) : (
          <>
            <Link className="btn btn-outline btn-small" to="/student/login">Login</Link>
            <Link className="btn btn-primary btn-small" to="/register">Register</Link>
          </>
        )}
      </div>
    </header>
  );
}
