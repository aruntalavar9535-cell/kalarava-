import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, UserPlus } from 'lucide-react';
import Navbar from '../components/Navbar';
import { authService } from '../services/authService';
import { eventService } from '../services/eventService';
import { openRazorpayCheckout, paymentService } from '../services/paymentService';
import { useAuth } from '../context/AuthContext';

const DEFAULT_DEPARTMENTS = ['CSE', 'ETC', 'MECH', 'CIVIL', 'EE'];

export default function Register() {
  const [form, setForm] = useState({
    fullName: '',
    usn: '',
    email: '',
    password: '',
    confirmPassword: '',
    collegeId: '1',
    department: 'CSE',
    semester: '5',
    phone: '',
  });
  const [departments, setDepartments] = useState(DEFAULT_DEPARTMENTS);
  const [colleges, setColleges] = useState([{ id: 1, collegeCode: 'GECR', collegeName: 'Government Engineering College, Ramanagara' }]);
  const [show, setShow] = useState(false);
  const [regFeeInfo, setRegFeeInfo] = useState({ studentRegistrationFee: 0, razorpayConfigured: false });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const { setSession, updateUser, notify } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    eventService
      .getMeta()
      .then((meta) => {
        if (meta.departments?.length) {
          setDepartments(meta.departments.map((d) => d.departmentCode));
        }
        if (meta.colleges?.length) {
          setColleges(meta.colleges);
          setForm((prev) => ({ ...prev, collegeId: String(meta.colleges[0].id) }));
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    paymentService
      .getSettings(form.collegeId)
      .then((cfg) => {
        if (cfg) {
          setRegFeeInfo({
            studentRegistrationFee: Number(cfg.studentRegistrationFee || 0),
            razorpayConfigured: Boolean(cfg.razorpayConfigured),
          });
        }
      })
      .catch(() => {});
  }, [form.collegeId]);

  const setField = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (form.password !== form.confirmPassword) {
      setError('Password and Confirm Password do not match.');
      return;
    }
    setBusy(true);
    try {
      const data = await authService.registerStudent({
        ...form,
        semester: Number(form.semester),
      });
      setSession(data.token, data.user);

      if (data.requiresPayment && Number(data.registrationFee) > 0) {
        notify(`Account created! Completing ₹${data.registrationFee} registration fee…`, 'info');
        await openRazorpayCheckout({
          orderPayload: { paymentType: 'registration' },
          description: 'KALARAVA Student Registration Fee',
          prefill: {
            name: data.user.fullName,
            email: data.user.email,
            contact: data.user.phone,
          },
          onVerified: (verifiedRes) => {
            authService
              .getMe()
              .then((r) => r?.user && updateUser(r.user))
              .catch(() => {});
            notify(verifiedRes.message || 'Registration payment verified!', 'success');
            navigate(`/payment/success/${verifiedRes.payment?._id || ''}`);
          },
          onFailed: (paymentId, reason) => {
            notify(reason || 'Payment failed. You can retry from My Payments.', 'error');
            if (paymentId) navigate(`/payment/failure/${paymentId}`);
            else navigate('/student/payments');
          },
          onDismiss: () => {
            notify('Registration account saved. Complete registration payment from My Payments.', 'info');
            navigate('/student/payments');
          },
          onNotConfigured: () => {
            notify('Account created! Complete registration fee in My Payments.', 'info');
            navigate('/student/payments');
          },
          onError: (msg) => {
            notify(msg || 'Could not launch payment checkout.', 'error');
            navigate('/student/payments');
          },
        });
        return;
      }

      notify('Registration complete! Welcome to KALARAVA.', 'success');
      navigate('/student/dashboard');
    } catch (err) {
      setError(err.response?.data?.message || 'Registration failed. Please check your details.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-page">
      <Navbar />
      <div className="auth-bg" />
      <main className="auth-card auth-card-wide">
        <Link to="/" className="back-link">← Back to home</Link>
        <div className="auth-heading">
          <span className="portal-icon reg center-icon"><UserPlus size={24} /></span>
          <h1>Student Registration</h1>
          <p>Create your KALARAVA student account to participate in events</p>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="form-row">
            <label>
              Full Name
              <input
                required
                value={form.fullName}
                onChange={(e) => setField('fullName', e.target.value)}
                placeholder="Ambadas Verma"
              />
            </label>
            <label>
              USN
              <input
                required
                value={form.usn}
                onChange={(e) => setField('usn', e.target.value.toUpperCase())}
                placeholder="GECR24CS001"
              />
            </label>
          </div>

          <div className="form-row">
            <label>
              Email Address
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setField('email', e.target.value)}
                placeholder="student@college.edu"
              />
            </label>
            <label>
              Phone Number
              <input
                required
                value={form.phone}
                onChange={(e) => setField('phone', e.target.value)}
                placeholder="9876543210"
              />
            </label>
          </div>

          <label>
            College
            <select value={form.collegeId} onChange={(e) => setField('collegeId', e.target.value)}>
              {colleges.map((c) => (
                <option key={c.id} value={String(c.id)}>
                  {c.collegeName} ({c.collegeCode})
                </option>
              ))}
            </select>
          </label>

          <div className="form-row">
            <label>
              Department
              <select
                value={form.department}
                onChange={(e) => setField('department', e.target.value)}
              >
                {departments.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </label>
            <label>
              Semester
              <select
                value={form.semester}
                onChange={(e) => setField('semester', e.target.value)}
              >
                {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
                  <option key={s} value={String(s)}>Semester {s}</option>
                ))}
              </select>
            </label>
          </div>

          <div className="form-row">
            <label>
              Password
              <div className="password-input">
                <input
                  type={show ? 'text' : 'password'}
                  required
                  minLength={8}
                  value={form.password}
                  onChange={(e) => setField('password', e.target.value)}
                  placeholder="Min 8 characters"
                />
                <button type="button" onClick={() => setShow((v) => !v)} aria-label="Show password">
                  {show ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </label>
            <label>
              Confirm Password
              <input
                type={show ? 'text' : 'password'}
                required
                minLength={8}
                value={form.confirmPassword}
                onChange={(e) => setField('confirmPassword', e.target.value)}
                placeholder="Re-enter password"
              />
            </label>
          </div>

          {regFeeInfo.studentRegistrationFee > 0 && (
            <div className="reg-status-box" style={{ marginBottom: 12 }}>
              <div>
                <strong>Student Registration Fee: ₹{regFeeInfo.studentRegistrationFee}</strong>
                <span>
                  After creating your account, you will proceed to secure Razorpay checkout (or Admin UPI).
                </span>
              </div>
            </div>
          )}

          {error && <div className="form-error">{error}</div>}
          <button className="btn btn-primary btn-block auth-submit" disabled={busy}>
            {busy
              ? 'Creating Account…'
              : regFeeInfo.studentRegistrationFee > 0
                ? `Register & Pay ₹${regFeeInfo.studentRegistrationFee}`
                : 'Register as Student'}
          </button>
        </form>

        <p className="auth-switch">
          Already registered? <Link to="/student/login">Student Login</Link>
        </p>
      </main>
    </div>
  );
}
