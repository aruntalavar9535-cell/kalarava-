import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import Loading from './Loading';

export default function ProtectedRoute({ role, roles, children }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="page-container">
        <Loading text="Verifying session…" />
      </div>
    );
  }

  if (!user) {
    const isAdminRoute = role === 'admin' || role === 'super_admin' || roles?.includes('admin');
    return <Navigate to={isAdminRoute ? '/admin/login' : '/student/login'} replace />;
  }

  const allowed = roles || (role === 'admin' ? ['admin', 'super_admin'] : role ? [role] : null);
  if (allowed && !allowed.includes(user.role)) {
    return (
      <Navigate
        to={user.role === 'student' ? '/student/dashboard' : '/admin/dashboard'}
        replace
      />
    );
  }

  return children;
}
