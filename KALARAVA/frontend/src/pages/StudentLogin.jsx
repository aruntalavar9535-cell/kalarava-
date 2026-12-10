import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, GraduationCap } from 'lucide-react';
import Navbar from '../components/Navbar';
import { authService } from '../services/authService';
import { useAuth } from '../context/AuthContext';

export default function StudentLogin() {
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
      const data = await authService.studentLogin({ email, password });
      setSession(data.token, data.user);
      notify(`Welcome back, ${data.user.fullName}!`, 'success');
      navigate('/student/dashboard');
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to log in. Check your credentials and server.');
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
          <span className="portal-icon student center-icon"><GraduationCap size={24} /></span>
          <h1>Student Login</h1>
          <p>Sign in to view events, register, and manage your passes</p>
        </div>
        <form onSubmit={handleSubmit}>
          <label>
            Student Email
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="student@kalarava.edu"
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
                placeholder="Enter your password"
              />
              <button type="button" onClick={() => setShow((v) => !v)} aria-label="Toggle password">
                {show ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </label>
          {error && <div className="form-error">{error}</div>}
          <button className="btn btn-primary btn-block auth-submit" disabled={busy}>
            {busy ? 'Signing in…' : 'Student Login'}
          </button>
        </form>
        <p className="auth-switch">
          New student? <Link to="/register">Register here</Link> · <Link to="/admin/login">Admin Login</Link>
        </p>
      </main>
    </div>
  );
}
