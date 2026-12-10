import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  CreditCard,
  Info,
  Phone,
  Check,
  X,
  Download,
  RefreshCw,
  Search,
  Users,
  IndianRupee,
  Clock,
  AlertTriangle,
  ShieldCheck,
  FileSpreadsheet,
  ExternalLink,
} from 'lucide-react';
import Sidebar from '../components/Sidebar';
import Loading from '../components/Loading';
import PaymentModal from '../components/PaymentModal';
import { formatDate } from '../components/EventCard';
import { resolveAssetUrl } from '../services/api';
import { openRazorpayCheckout, paymentService } from '../services/paymentService';
import { eventService } from '../services/eventService';
import { authService } from '../services/authService';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';

export default function Payments() {
  const navigate = useNavigate();
  const { user, notify, updateUser } = useAuth();
  const { lastPaymentEvent } = useSocket();
  const isAdmin = user?.role === 'admin' || user?.role === 'super_admin';

  const [payments, setPayments] = useState([]);
  const [summary, setSummary] = useState(null);
  const [eventWiseRevenue, setEventWiseRevenue] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [eventsList, setEventsList] = useState([]);

  const [filters, setFilters] = useState({
    search: '',
    status: 'All',
    eventId: '',
    from: '',
    to: '',
  });

  const [settings, setSettings] = useState({
    studentRegistrationFee: 0,
    adminPhone: '',
    upiId: '',
    accountName: 'KALARAVA Admin',
    instructions: '',
    qrCodeUrl: '',
    razorpayConfigured: false,
  });

  const [loading, setLoading] = useState(true);
  const [savingSettings, setSavingSettings] = useState(false);
  const [qrCodeFile, setQrCodeFile] = useState(null);
  const [removeQrCode, setRemoveQrCode] = useState(false);
  const [payBusyId, setPayBusyId] = useState('');
  const [regModalPayOpen, setRegModalPayOpen] = useState(false);
  const [showUpiForm, setShowUpiForm] = useState(false);
  const [utrInput, setUtrInput] = useState('');

  const loadData = useCallback(
    async (activeFilters = filters) => {
      setLoading(true);
      try {
        const cfgPromise = paymentService.getSettings().catch(() => null);
        if (isAdmin) {
          const cleanParams = {};
          if (activeFilters.search.trim()) cleanParams.search = activeFilters.search.trim();
          if (activeFilters.status && activeFilters.status !== 'All') {
            cleanParams.status = activeFilters.status;
          }
          if (activeFilters.eventId) cleanParams.eventId = activeFilters.eventId;
          if (activeFilters.from) cleanParams.from = activeFilters.from;
          if (activeFilters.to) cleanParams.to = activeFilters.to;

          const [cfg, adminRes, evList] = await Promise.all([
            cfgPromise,
            paymentService.getAdminTransactions(cleanParams).catch(() => null),
            eventService.listEvents().catch(() => []),
          ]);
          if (cfg) setSettings((prev) => ({ ...prev, ...cfg }));
          if (adminRes) {
            setSummary(adminRes.summary || null);
            setEventWiseRevenue(adminRes.eventWiseRevenue || []);
            setPayments(adminRes.transactions || []);
            setAuditLogs(adminRes.auditLogs || []);
          }
          setEventsList(Array.isArray(evList) ? evList : []);
        } else {
          const [cfg, histRes] = await Promise.all([
            cfgPromise,
            paymentService.getHistory().catch(() => ({ payments: [] })),
          ]);
          if (cfg) setSettings((prev) => ({ ...prev, ...cfg }));
          setPayments(Array.isArray(histRes?.payments) ? histRes.payments : []);
        }
      } finally {
        setLoading(false);
      }
    },
    [isAdmin, filters]
  );

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin]);

  // Real-time Socket.IO dashboard synchronization
  useEffect(() => {
    if (!lastPaymentEvent) return;
    loadData();
    if (!isAdmin && lastPaymentEvent.payment?.paymentType === 'registration') {
      authService
        .getMe()
        .then((res) => {
          if (res?.user) updateUser(res.user);
        })
        .catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastPaymentEvent]);

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const fd = new FormData();
      fd.append('studentRegistrationFee', String(Number(settings.studentRegistrationFee || 0)));
      fd.append('adminPhone', settings.adminPhone || '');
      fd.append('upiId', settings.upiId || '');
      fd.append('accountName', settings.accountName || 'KALARAVA Admin');
      fd.append('instructions', settings.instructions || '');
      if (qrCodeFile) fd.append('qrCode', qrCodeFile);
      if (removeQrCode) fd.append('removeQrCode', 'true');

      const res = await paymentService.updateSettings(fd);
      if (res.settings) {
        setSettings((prev) => ({ ...prev, ...res.settings }));
      }
      setQrCodeFile(null);
      setRemoveQrCode(false);
      notify(res.message || 'Payment settings saved!', 'success');
    } catch (err) {
      notify(err.response?.data?.message || 'Could not save payment settings.', 'error');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleVerifyManual = async (id, action) => {
    try {
      const res = await paymentService.verifyManualPayment(id, action);
      notify(res.message, action === 'approve' ? 'success' : 'info');
      loadData();
    } catch (err) {
      notify(err.response?.data?.message || 'Could not update payment.', 'error');
    }
  };

  const handleRefund = async (id) => {
    if (!confirm('Mark this transaction as Refunded?')) return;
    try {
      const res = await paymentService.refundPayment(id);
      notify(res.message || 'Marked as Refunded.', 'info');
      loadData();
    } catch (err) {
      notify(err.response?.data?.message || 'Could not refund transaction.', 'error');
    }
  };

  const handleDownloadReceipt = async (paymentId) => {
    try {
      await paymentService.downloadReceiptPdf(paymentId);
      notify('Payment receipt PDF downloaded.', 'success');
    } catch {
      notify('Receipt is available for verified Paid transactions only.', 'error');
    }
  };

  const handleExportCsv = () => {
    if (!payments.length) {
      notify('No transactions to export.', 'info');
      return;
    }
    const headers = [
      'Payment ID',
      'Type',
      'Student Name',
      'USN',
      'Event',
      'Registration ID',
      'Order / UTR ID',
      'Transaction ID',
      'Method',
      'Amount (INR)',
      'Status',
      'Verification Source',
      'Date',
    ];
    const escapeCsv = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const rows = payments.map((p) => [
      p._id,
      p.paymentType === 'registration' ? 'Student Registration' : 'Event Fee',
      p.student?.fullName || '',
      p.student?.usn || '',
      p.event?.eventName || 'Student Registration Fee',
      p.registration?.registrationId || '',
      p.utrNumber || p.razorpayOrderId || '',
      p.razorpayPaymentId || '',
      p.paymentMethod || 'Razorpay',
      p.amount,
      p.paymentStatus,
      p.verificationSource || '',
      formatDate(p.paymentDate || p.createdAt),
    ]);
    const csv = [headers, ...rows].map((row) => row.map(escapeCsv).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kalarava-payments-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleStudentCheckout = async (orderPayload, busyKey, label) => {
    setPayBusyId(busyKey);
    try {
      await openRazorpayCheckout({
        orderPayload,
        description: label,
        prefill: {
          name: user?.fullName,
          email: user?.email,
          contact: user?.phone,
        },
        onVerified: (verifiedRes) => {
          notify(verifiedRes.message || 'Payment verified!', 'success');
          if (orderPayload.paymentType === 'registration') {
            authService
              .getMe()
              .then((r) => r?.user && updateUser(r.user))
              .catch(() => {});
          }
          navigate(`/payment/success/${verifiedRes.payment?._id || ''}`);
        },
        onFailed: (paymentId, reason) => {
          notify(reason || 'Payment failed.', 'error');
          if (paymentId) {
            navigate(`/payment/failure/${paymentId}`);
          } else {
            loadData();
          }
        },
        onNotConfigured: (data) => {
          notify(data?.message || 'Razorpay keys not configured.', 'info');
          if (
            (settings.adminPhone || settings.upiId || settings.qrCodeUrl) &&
            orderPayload.paymentType === 'registration'
          ) {
            setShowUpiForm(true);
          }
        },
        onError: (msg) => notify(msg, 'error'),
      });
    } finally {
      setPayBusyId('');
    }
  };

  const handleSubmitRegistrationUpi = async (e) => {
    e.preventDefault();
    setPayBusyId('upi-reg');
    try {
      const res = await paymentService.submitUpiPayment({
        paymentType: 'registration',
        utrNumber: utrInput,
      });
      notify(res.message || 'UTR submitted for admin verification.', 'success');
      setShowUpiForm(false);
      setUtrInput('');
      loadData();
    } catch (err) {
      notify(err.response?.data?.message || 'Could not submit UTR.', 'error');
    } finally {
      setPayBusyId('');
    }
  };

  const handleFilterSubmit = (e) => {
    e.preventDefault();
    loadData(filters);
  };

  const handleFilterReset = () => {
    const clean = { search: '', status: 'All', eventId: '', from: '', to: '' };
    setFilters(clean);
    loadData(clean);
  };

  const paidTotalStudent = payments
    .filter((p) => p.paymentStatus === 'Paid')
    .reduce((sum, p) => sum + Number(p.amount || 0), 0);

  return (
    <Sidebar title={isAdmin ? 'Payment Dashboard' : 'Payment History'}>
      <div className="dash-title">
        <div>
          <h1>{isAdmin ? 'Admin Payment Management' : 'My Payment & Registration Billing'}</h1>
          <p>
            {isAdmin
              ? `Real-time Razorpay & UPI payment monitoring, revenue analytics, and security audit trail`
              : `Total verified paid: ₹${paidTotalStudent} · Registration Status: ${user?.paymentStatus || 'Not Required'}`}
          </p>
        </div>
        {isAdmin && (
          <button type="button" className="btn btn-outline btn-small" onClick={handleExportCsv}>
            <FileSpreadsheet size={15} /> Export CSV
          </button>
        )}
      </div>

      {isAdmin && summary && (
        <div className="stat-grid four" style={{ marginBottom: 18 }}>
          <div className="stat-card">
            <span className="stat-icon purple"><Users size={20} /></span>
            <div>
              <strong>{summary.totalRegisteredStudents}</strong>
              <span>Total Registered Students</span>
            </div>
          </div>
          <div className="stat-card">
            <span className="stat-icon green"><ShieldCheck size={20} /></span>
            <div>
              <strong>{summary.totalPaidStudents}</strong>
              <span>Total Paid Students</span>
            </div>
          </div>
          <div className="stat-card">
            <span className="stat-icon gold"><Clock size={20} /></span>
            <div>
              <strong>{summary.pendingPayments}</strong>
              <span>Pending Payments</span>
            </div>
          </div>
          <div className="stat-card">
            <span className="stat-icon danger"><AlertTriangle size={20} /></span>
            <div>
              <strong>{summary.underReviewPayments ?? 0}</strong>
              <span>AI Under Review (Alerts: {summary.flaggedAlertsCount ?? 0})</span>
            </div>
          </div>
          <div className="stat-card">
            <span className="stat-icon danger"><AlertTriangle size={20} /></span>
            <div>
              <strong>{summary.failedPayments}</strong>
              <span>Failed (Refunded: {summary.refundedPayments ?? 0})</span>
            </div>
          </div>
          <div className="stat-card">
            <span className="stat-icon green"><IndianRupee size={20} /></span>
            <div>
              <strong>₹{summary.totalRevenue}</strong>
              <span>Total Revenue ({summary.paidTransactions} txns)</span>
            </div>
          </div>
          <div className="stat-card">
            <span className="stat-icon blue"><CreditCard size={20} /></span>
            <div>
              <strong>₹{summary.totalEventRevenue}</strong>
              <span>Event Revenue (Reg: ₹{summary.totalRegistrationRevenue})</span>
            </div>
          </div>
        </div>
      )}

      {isAdmin ? (
        <section className="panel form-panel">
          <div className="panel-heading">
            <h2><Phone size={16} /> Registration Fee, Razorpay Status &amp; UPI Settings</h2>
            <span className={`status ${settings.razorpayConfigured ? '' : 'cancelled'}`}>
              {settings.razorpayConfigured ? 'Razorpay Configured' : 'Razorpay Keys Needed in .env'}
            </span>
          </div>
          <form className="grid-form" onSubmit={handleSaveSettings}>
            <div className="form-row">
              <label>
                Student Registration Fee (₹, 0 = Free Signup)
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={settings.studentRegistrationFee ?? 0}
                  onChange={(e) =>
                    setSettings((p) => ({ ...p, studentRegistrationFee: e.target.value }))
                  }
                  placeholder="0"
                />
              </label>
              <label>
                Admin Payment Phone Number (GPay / PhonePe / Paytm)
                <input
                  required
                  value={settings.adminPhone}
                  onChange={(e) => setSettings((p) => ({ ...p, adminPhone: e.target.value }))}
                  placeholder="e.g. 9876543210"
                />
              </label>
            </div>
            <div className="form-row">
              <label>
                UPI ID (Optional)
                <input
                  value={settings.upiId}
                  onChange={(e) => setSettings((p) => ({ ...p, upiId: e.target.value }))}
                  placeholder="e.g. admin@okicici"
                />
              </label>
              <label>
                Account / Receiver Name
                <input
                  value={settings.accountName}
                  onChange={(e) => setSettings((p) => ({ ...p, accountName: e.target.value }))}
                  placeholder="KALARAVA Admin"
                />
              </label>
            </div>
            <div className="form-row">
              <label style={{ gridColumn: '1 / -1' }}>
                Instructions for Students
                <input
                  value={settings.instructions}
                  onChange={(e) => setSettings((p) => ({ ...p, instructions: e.target.value }))}
                  placeholder="Send fee via UPI and submit UTR..."
                />
              </label>
            </div>
            <div className="form-row">
              <label style={{ gridColumn: '1 / -1' }}>
                Admin Payment QR Code Image (PhonePe / GPay / Paytm / UPI Scanner)
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => {
                    setQrCodeFile(e.target.files?.[0] || null);
                    setRemoveQrCode(false);
                  }}
                />
                {settings.qrCodeUrl && !removeQrCode && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 10 }}>
                    <img
                      src={resolveAssetUrl(settings.qrCodeUrl)}
                      alt="Admin Payment QR Code"
                      style={{ width: 120, height: 120, objectFit: 'contain', borderRadius: 10, border: '1px solid #d9dce6', background: '#fff', padding: 4 }}
                    />
                    <button
                      type="button"
                      className="btn btn-outline btn-small"
                      onClick={() => {
                        setQrCodeFile(null);
                        setRemoveQrCode(true);
                      }}
                    >
                      Remove QR Code
                    </button>
                  </div>
                )}
              </label>
            </div>
            <div className="modal-actions">
              <button type="submit" className="btn btn-primary btn-small" disabled={savingSettings}>
                {savingSettings ? 'Saving…' : 'Save Payment Settings'}
              </button>
            </div>
          </form>
        </section>
      ) : (
        <>
          <div className="reg-status-box" style={{ marginBottom: 18 }}>
            <div>
              <strong>
                Student Registration Status:{' '}
                <span className={`status ${user?.paymentStatus === 'Paid' || user?.paymentStatus === 'Not Required' ? '' : 'cancelled'}`}>
                  {user?.paymentStatus || 'Not Required'}
                </span>
              </strong>
              <span>
                Account: <b>{user?.registrationStatus || 'Active'}</b>
                {Number(settings.studentRegistrationFee) > 0
                  ? ` · Registration Fee: ₹${settings.studentRegistrationFee}`
                  : ' · Registration Fee: Free'}
              </span>
            </div>
            {Number(settings.studentRegistrationFee) > 0 && user?.paymentStatus !== 'Paid' && (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-primary btn-small"
                  disabled={payBusyId === 'reg-fee'}
                  onClick={() =>
                    handleStudentCheckout(
                      { paymentType: 'registration' },
                      'reg-fee',
                      'Student Account Registration Fee'
                    )
                  }
                >
                  {payBusyId === 'reg-fee'
                    ? 'Opening Checkout…'
                    : `Pay Registration Fee ₹${settings.studentRegistrationFee}`}
                </button>
                {(settings.adminPhone || settings.upiId || settings.qrCodeUrl || settings.razorpayConfigured) && (
                  <button
                    type="button"
                    className="btn btn-outline btn-small"
                    onClick={() => setRegModalPayOpen(true)}
                  >
                    Smart UPI QR / GPay / PhonePe
                  </button>
                )}
              </div>
            )}
          </div>

          {showUpiForm && (settings.adminPhone || settings.upiId || settings.qrCodeUrl) && (
            <section className="panel form-panel" style={{ marginBottom: 18 }}>
              <div className="panel-heading">
                <h2>Submit UPI / UTR for Registration Fee (₹{settings.studentRegistrationFee})</h2>
              </div>
              <p className="muted" style={{ marginBottom: 10 }}>
                {settings.adminPhone ? <>Pay ₹{settings.studentRegistrationFee} to <b>{settings.adminPhone}</b></> : `Pay ₹${settings.studentRegistrationFee}`}
                {settings.upiId ? ` (${settings.upiId})` : ''} and submit your UTR below:
              </p>
              {settings.qrCodeUrl && (
                <div style={{ marginBottom: 12 }}>
                  <img
                    src={resolveAssetUrl(settings.qrCodeUrl)}
                    alt="Admin Payment QR Code"
                    style={{ maxWidth: 180, borderRadius: 10, border: '1px solid #d9dce6', background: '#fff', padding: 6 }}
                  />
                </div>
              )}
              <form className="form-row" onSubmit={handleSubmitRegistrationUpi}>
                <input
                  required
                  minLength={6}
                  placeholder="Enter 12-digit UTR / Transaction Reference"
                  value={utrInput}
                  onChange={(e) => setUtrInput(e.target.value)}
                />
                <button type="submit" className="btn btn-primary btn-small" disabled={payBusyId === 'upi-reg'}>
                  {payBusyId === 'upi-reg' ? 'Submitting…' : 'Submit UTR'}
                </button>
              </form>
            </section>
          )}

          {(settings.adminPhone || settings.upiId || settings.qrCodeUrl) && (
            <div className="reg-status-box" style={{ marginBottom: 18 }}>
              <div>
                <strong>
                  <Phone size={16} />{' '}
                  {settings.adminPhone
                    ? `Admin Payment Number: ${settings.adminPhone}`
                    : 'Admin UPI & QR Code Payment'}
                </strong>
                <span>
                  Receiver: <b>{settings.accountName}</b>
                  {settings.upiId ? ` · UPI ID: ${settings.upiId}` : ''}
                </span>
              </div>
              {settings.qrCodeUrl && (
                <img
                  src={resolveAssetUrl(settings.qrCodeUrl)}
                  alt="Admin Payment QR Code"
                  style={{ width: 96, height: 96, objectFit: 'contain', borderRadius: 8, border: '1px solid #d9dce6', background: '#fff', padding: 4 }}
                />
              )}
            </div>
          )}

          {!settings.razorpayConfigured && (
            <div className="setup-guide-box" style={{ marginBottom: 18 }}>
              <h4><Info size={16} /> Payment Options</h4>
              <p>
                {settings.adminPhone
                  ? `You can pay fees to Admin Number ${settings.adminPhone} and submit your UTR ID. `
                  : ''}
                Razorpay online checkout activates automatically once test keys are added in <code>backend/.env</code>.
              </p>
            </div>
          )}
        </>
      )}

      {isAdmin && (
        <section className="panel" style={{ marginBottom: 18 }}>
          <div className="panel-heading">
            <h2><Search size={16} /> Search &amp; Filter Transactions</h2>
          </div>
          <form className="grid-form" onSubmit={handleFilterSubmit}>
            <div className="form-row">
              <label>
                Search Student (Name / USN / Order / Payment / UTR ID)
                <input
                  value={filters.search}
                  onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))}
                  placeholder="e.g. 1MS23CS001 or Arun or order_..."
                />
              </label>
              <label>
                Payment Status
                <select
                  value={filters.status}
                  onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value }))}
                >
                  <option value="All">All Statuses</option>
                  <option value="Paid">SUCCESSFUL (Paid)</option>
                  <option value="Pending">PENDING</option>
                  <option value="Under Review">UNDER REVIEW (AI Flagged)</option>
                  <option value="Failed">FAILED</option>
                  <option value="Refunded">REFUNDED</option>
                </select>
              </label>
            </div>
            <div className="form-row">
              <label>
                Filter by Event
                <select
                  value={filters.eventId}
                  onChange={(e) => setFilters((f) => ({ ...f, eventId: e.target.value }))}
                >
                  <option value="">All Events</option>
                  {eventsList.map((ev) => (
                    <option key={ev._id} value={ev._id}>
                      {ev.eventName} (₹{ev.registrationFee})
                    </option>
                  ))}
                </select>
              </label>
              <label>
                From Date
                <input
                  type="date"
                  value={filters.from}
                  onChange={(e) => setFilters((f) => ({ ...f, from: e.target.value }))}
                />
              </label>
              <label>
                To Date
                <input
                  type="date"
                  value={filters.to}
                  onChange={(e) => setFilters((f) => ({ ...f, to: e.target.value }))}
                />
              </label>
            </div>
            <div className="modal-actions">
              <button type="submit" className="btn btn-primary btn-small">
                <Search size={14} /> Apply Filters
              </button>
              <button type="button" className="btn btn-outline btn-small" onClick={handleFilterReset}>
                Reset
              </button>
            </div>
          </form>
        </section>
      )}

      {loading ? (
        <Loading text="Loading payment records…" />
      ) : (
        <>
          {isAdmin &&
            payments.some((p) => p.paymentStatus === 'Under Review' || p.aiRiskLevel === 'High' || p.aiRiskLevel === 'Medium') && (
              <section className="panel" style={{ marginBottom: 18, borderLeft: '4px solid #c2410c' }}>
                <div className="panel-heading">
                  <h2><AlertTriangle size={16} /> AI Fraud Analysis Alerts</h2>
                </div>
                <div className="list-stack">
                  {payments
                    .filter((p) => p.paymentStatus === 'Under Review' || p.aiRiskLevel !== 'Low')
                    .map((p) => (
                      <div key={`ai-${p._id}`} className="list-item" style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
                        <div>
                          <strong>
                            {p.student?.fullName} ({p.student?.usn}) · ₹{p.amount} ·{' '}
                            <span style={{ color: '#c2410c' }}>
                              AI {p.aiRiskLevel} Risk ({p.aiRiskScore}/100)
                            </span>
                          </strong>
                          <p style={{ margin: '4px 0' }}>{p.aiSummary || 'Flagged for admin verification.'}</p>
                          <small>
                            Ref: <code>{p.utrNumber || p.razorpayPaymentId || p.razorpayOrderId}</code>
                            {p.aiFlags?.length > 0 && ` · Signals: ${p.aiFlags.join(' | ')}`}
                          </small>
                        </div>
                        <div className="table-actions">
                          <Link to={`/payment/review/${p._id}`} className="mini-link">Review</Link>
                          {p.utrNumber && ['Pending', 'Under Review'].includes(p.paymentStatus) && (
                            <>
                              <button type="button" className="mini-link btn-like" onClick={() => handleVerifyManual(p._id, 'approve')}>
                                <Check size={13} /> Verify &amp; Approve
                              </button>
                              <button type="button" className="icon-btn danger" onClick={() => handleVerifyManual(p._id, 'reject')} title="Reject">
                                <X size={13} />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    ))}
                </div>
              </section>
            )}

          <section className="panel">
            <div className="panel-heading">
              <h2><CreditCard size={16} /> Transactions ({payments.length})</h2>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    {isAdmin && <th>Student</th>}
                    <th>Purpose / Event</th>
                    <th>Method</th>
                    <th>Order / Transaction / UTR</th>
                    <th>Amount</th>
                    <th>Status</th>
                    <th>Date</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {payments.map((p) => (
                    <tr key={p._id}>
                      {isAdmin && (
                        <td>
                          <strong>{p.student?.fullName}</strong>
                          <small className="table-sub">{p.student?.usn}</small>
                        </td>
                      )}
                      <td>
                        <strong>
                          {p.paymentType === 'registration'
                            ? 'Student Registration Fee'
                            : p.event?.eventName || 'Event Fee'}
                        </strong>
                        <small className="table-sub">
                          {p.registration?.registrationId || (p.paymentType === 'registration' ? 'REG-FEE' : '')}
                        </small>
                      </td>
                      <td>
                        {p.paymentMethod || 'Razorpay'}
                        {p.verificationSource && (
                          <small className="table-sub">{p.verificationSource}</small>
                        )}
                      </td>
                      <td>
                        <code>{p.razorpayPaymentId || p.utrNumber || p.razorpayOrderId}</code>
                        {p.razorpayOrderId && p.razorpayPaymentId && (
                          <small className="table-sub">{p.razorpayOrderId}</small>
                        )}
                      </td>
                      <td>
                        <strong>₹{p.amount}</strong> {p.currency}
                      </td>
                      <td>
                        <span
                          className={`status ${
                            p.paymentStatus === 'Paid' ? '' : 'cancelled'
                          }`}
                        >
                          {p.paymentStatus === 'Paid' ? 'SUCCESSFUL' : p.paymentStatus.toUpperCase()}
                        </span>
                        {p.aiRiskLevel && p.aiRiskLevel !== 'Low' && (
                          <small className="table-sub" style={{ color: '#c2410c' }}>
                            AI {p.aiRiskLevel} ({p.aiRiskScore}/100)
                          </small>
                        )}
                        {p.failureReason && (
                          <small className="table-sub" style={{ color: '#e11d48' }}>
                            {p.failureReason}
                          </small>
                        )}
                      </td>
                      <td>{formatDate(p.verifiedAt || p.paymentDate || p.createdAt)}</td>
                      <td>
                        <div className="table-actions">
                          <Link
                            to={`/payment/transaction/${p._id}`}
                            className="mini-link"
                            title="View Full Transaction Details"
                          >
                            <ExternalLink size={13} /> Details
                          </Link>

                          {p.paymentStatus === 'Paid' && (
                            <button
                              type="button"
                              className="mini-link btn-like"
                              onClick={() => handleDownloadReceipt(p._id)}
                              title="Download PDF Receipt"
                            >
                              <Download size={13} /> Receipt
                            </button>
                          )}

                          {!isAdmin &&
                            (p.paymentStatus === 'Failed' ||
                              (p.paymentStatus === 'Pending' && !p.utrNumber)) && (
                              <button
                                type="button"
                                className="mini-link btn-like"
                                disabled={payBusyId === `retry-${p._id}`}
                                onClick={() =>
                                  handleStudentCheckout(
                                    { retryPaymentId: p._id },
                                    `retry-${p._id}`,
                                    p.event?.eventName || 'Retry Payment'
                                  )
                                }
                                title="Retry Payment via Razorpay"
                              >
                                <RefreshCw size={13} />{' '}
                                {payBusyId === `retry-${p._id}` ? 'Opening…' : 'Retry'}
                              </button>
                            )}

                          {isAdmin && p.paymentStatus === 'Paid' && (
                            <button
                              type="button"
                              className="mini-link btn-like"
                              onClick={() => handleRefund(p._id)}
                              title="Mark as Refunded"
                            >
                              Refund
                            </button>
                          )}

                          {isAdmin &&
                            ['Pending', 'Under Review'].includes(p.paymentStatus) &&
                            p.utrNumber && (
                            <>
                              <button
                                type="button"
                                className="mini-link btn-like"
                                onClick={() => handleVerifyManual(p._id, 'approve')}
                                title="Verify & Approve UPI Submission"
                              >
                                <Check size={13} /> Approve
                              </button>
                              <button
                                type="button"
                                className="icon-btn danger"
                                onClick={() => handleVerifyManual(p._id, 'reject')}
                                title="Reject UPI Submission"
                              >
                                <X size={13} />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!payments.length && (
                <div className="table-empty">No payment transactions match the current filter.</div>
              )}
            </div>
          </section>

          {isAdmin && eventWiseRevenue.length > 0 && (
            <section className="panel" style={{ marginTop: 18 }}>
              <div className="panel-heading">
                <h2><IndianRupee size={16} /> Event-wise Revenue Breakdown</h2>
              </div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Event</th>
                      <th>Fee</th>
                      <th>Verified Paid Registrations</th>
                      <th>Total Revenue</th>
                    </tr>
                  </thead>
                  <tbody>
                    {eventWiseRevenue.map((ev) => (
                      <tr key={ev.eventId}>
                        <td><strong>{ev.eventName}</strong></td>
                        <td>{ev.fee > 0 ? `₹${ev.fee}` : 'Free'}</td>
                        <td>{ev.paidCount}</td>
                        <td><strong>₹{ev.revenue}</strong></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {isAdmin && auditLogs.length > 0 && (
            <section className="panel" style={{ marginTop: 18 }}>
              <div className="panel-heading">
                <h2><ShieldCheck size={16} /> Security &amp; Payment Audit Logs (Latest 25)</h2>
              </div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Time</th>
                      <th>Event Type</th>
                      <th>Payment ID</th>
                      <th>Actor</th>
                      <th>IP</th>
                      <th>Details</th>
                    </tr>
                  </thead>
                  <tbody>
                    {auditLogs.map((log) => (
                      <tr key={log.id}>
                        <td>{formatDate(log.createdAt)}</td>
                        <td><code>{log.eventType}</code></td>
                        <td>{log.paymentId ? `#${log.paymentId}` : '—'}</td>
                        <td>{log.actorRole || 'system'}</td>
                        <td><code>{log.ipAddress || '—'}</code></td>
                        <td>{log.details}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </>
      )}
      <PaymentModal
        open={regModalPayOpen}
        onClose={() => setRegModalPayOpen(false)}
        paymentType="registration"
        eventName="Student Account Registration Fee"
        amount={Number(settings.studentRegistrationFee || 0)}
        settings={settings}
        onCompleted={() => loadData()}
      />
    </Sidebar>
  );
}
