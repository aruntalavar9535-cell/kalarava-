import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, ShieldCheck } from 'lucide-react';
import Navbar from '../components/Navbar';
import { authService } from '../services/authService';
import { useAuth } from '../context/AuthContext';

export default function AdminLogin() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const { setSession, notify } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const data = await authService.adminLogin({ email, password });
      setSession(data.token, data.user);
      notify('Admin session started.', 'success');
      navigate('/admin/dashboard');
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to log in as admin.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-page">
      <Navbar />
      <div className="auth-bg" />
      <main className="auth-card">
        <Link to="/" className="back-link">← Back to home</Link>
        <div className="auth-heading">
          <span className="portal-icon admin center-icon"><ShieldCheck size={24} /></span>
          <h1>Admin Login</h1>
          <p>Authorized college event administrators only</p>
        </div>
        <form onSubmit={handleSubmit}>
          <label>
            Admin Email
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@kalarava.edu"
            />
          </label>
          <label>
            Password
            <div className="password-input">
              <input
                type={show ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter admin password"
              />
              <button type="button" onClick={() => setShow((v) => !v)} aria-label="Toggle password">
                {show ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </label>
          {error && <div className="form-error">{error}</div>}
          <button className="btn btn-primary btn-block auth-submit" disabled={busy}>
            {busy ? 'Verifying…' : 'Secure Admin Login'}
          </button>
        </form>
        <p className="auth-switch">
          Student portal? <Link to="/student/login">Student Login</Link>
        </p>
      </main>
    </div>
  );
}
