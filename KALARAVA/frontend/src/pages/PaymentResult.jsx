import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  CheckCircle2,
  XCircle,
  Clock,
  Download,
  RotateCw,
  ShieldCheck,
  AlertTriangle,
  Undo2,
} from 'lucide-react';
import Sidebar from '../components/Sidebar';
import Loading from '../components/Loading';
import { resolveAssetUrl } from '../services/api';
import { openRazorpayCheckout, paymentService } from '../services/paymentService';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';

const STATUS_BADGE = {
  Paid: { label: 'SUCCESSFUL', className: 'status', color: '#168349' },
  Pending: { label: 'PENDING', className: 'status', color: '#d97706' },
  Failed: { label: 'FAILED', className: 'status cancelled', color: '#b42335' },
  'Under Review': { label: 'UNDER REVIEW', className: 'status cancelled', color: '#c2410c' },
  Refunded: { label: 'REFUNDED', className: 'status', color: '#4338ca' },
};

export default function PaymentResult({ mode = 'details' }) {
  const { paymentId } = useParams();
  const navigate = useNavigate();
  const { user, notify } = useAuth();
  const { lastPaymentEvent } = useSocket();

  const [payment, setPayment] = useState(null);
  const [auditLogs, setAuditLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const loadStatus = () => {
    setLoading(true);
    paymentService
      .getPaymentStatus(paymentId)
      .then((res) => {
        setPayment(res.payment);
        setAuditLogs(res.auditLogs || []);
      })
      .catch(() => setPayment(null))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadStatus();
  }, [paymentId]);

  useEffect(() => {
    if (lastPaymentEvent?.payment?.id === Number(paymentId)) {
      loadStatus();
    }
  }, [lastPaymentEvent, paymentId]);

  const handleRetry = async () => {
    if (!payment) return;
    setBusy(true);
    try {
      await openRazorpayCheckout({
        orderPayload: { retryPaymentId: payment.id },
        description: payment.event?.eventName || 'Retry Fee Payment',
        prefill: { name: user.fullName, email: user.email, contact: user.phone || '' },
        onVerified: (verified) => {
          notify(verified.message, 'success');
          navigate(`/payment/success/${verified.payment?.id}`);
        },
        onFailed: (pid, reason) => {
          notify(reason || 'Verification failed.', 'error');
          if (pid) navigate(`/payment/failure/${pid}`);
        },
        onError: (msg) => notify(msg || 'Could not retry payment.', 'error'),
      });
    } finally {
      setBusy(false);
    }
  };

  const handleDownload = async () => {
    try {
      await paymentService.downloadReceiptPdf(payment.id, `KALARAVA-Receipt-${payment.id}.pdf`);
      notify('Downloading PDF receipt…', 'success');
    } catch {
      notify('Could not download receipt PDF.', 'error');
    }
  };

  const status =
    payment?.paymentStatus ||
    (mode === 'success'
      ? 'Paid'
      : mode === 'failure'
        ? 'Failed'
        : mode === 'review'
          ? 'Under Review'
          : 'Pending');

  const meta = STATUS_BADGE[status] || STATUS_BADGE.Pending;

  return (
    <Sidebar title="Payment Status & Receipt">
      {loading ? (
        <Loading text="Checking live transaction & AI verification status…" />
      ) : !payment ? (
        <section className="panel form-panel empty-state">
          <XCircle size={40} color="#b42335" />
          <h3>Transaction Not Found</h3>
          <Link to={user?.role === 'student' ? '/student/payments' : '/admin/payments'} className="btn btn-primary btn-small">
            Back to Payments
          </Link>
        </section>
      ) : (
        <div className="detail-page" style={{ margin: '0 auto' }}>
          <section
            className="panel form-panel"
            style={{
              textAlign: 'center',
              padding: 30,
              borderTop: `4px solid ${meta.color}`,
            }}
          >
            {status === 'Paid' ? (
              <CheckCircle2 size={56} color="#168349" style={{ margin: '0 auto 10px' }} />
            ) : status === 'Failed' ? (
              <XCircle size={56} color="#b42335" style={{ margin: '0 auto 10px' }} />
            ) : status === 'Under Review' ? (
              <AlertTriangle size={56} color="#c2410c" style={{ margin: '0 auto 10px' }} />
            ) : status === 'Refunded' ? (
              <Undo2 size={56} color="#4338ca" style={{ margin: '0 auto 10px' }} />
            ) : (
              <Clock size={56} color="#d97706" style={{ margin: '0 auto 10px' }} />
            )}

            {status === 'Paid' && (
              <div
                style={{
                  display: 'inline-block',
                  background: '#dcfce7',
                  color: '#166534',
                  fontWeight: 800,
                  padding: '6px 16px',
                  borderRadius: 999,
                  fontSize: 13,
                  letterSpacing: 0.6,
                  marginBottom: 8,
                }}
              >
                {payment.paymentType === 'event' ? 'JOIN SUCCESSFUL' : 'ACCOUNT ACTIVATED'}
              </div>
            )}

            <h1 style={{ margin: '6px 0 4px', color: meta.color }}>
              {status === 'Paid'
                ? 'SUCCESSFUL — Payment Verified & Joined'
                : status === 'Under Review'
                  ? 'UNDER REVIEW — AI Flagged for Admin Check'
                  : status === 'Refunded'
                    ? 'REFUNDED — Payment Returned'
                    : status === 'Failed'
                      ? 'FAILED — Payment Unsuccessful'
                      : 'PENDING — Awaiting Verified Confirmation'}
            </h1>
            <p className="muted-note">
              {status === 'Paid'
                ? 'Verified via server-side payment confirmation. Your event seat and QR pass are active!'
                : status === 'Under Review'
                  ? payment.aiSummary || 'Our AI fraud check flagged anomalies for manual admin review.'
                  : payment.failureReason || 'This screen refreshes automatically in real time when payment is confirmed.'}
            </p>

            {status === 'Paid' && payment.registration?.qrCodeDataUrl && (
              <div
                style={{
                  margin: '18px auto 0',
                  maxWidth: 340,
                  padding: 16,
                  borderRadius: 12,
                  background: '#f0fdf4',
                  border: '1px solid #86efac',
                }}
              >
                <strong style={{ display: 'block', color: '#166534', marginBottom: 8 }}>
                  Confirmation QR Code · {payment.registration.registrationId}
                </strong>
                <img
                  src={payment.registration.qrCodeDataUrl}
                  alt={`QR Pass ${payment.registration.registrationId}`}
                  style={{ width: 170, height: 170, borderRadius: 8, background: '#fff', padding: 6 }}
                />
                <small style={{ display: 'block', marginTop: 6, color: '#15803d' }}>
                  Show this QR code at the event venue for attendance check-in
                </small>
              </div>
            )}

            <div className="pass-body" style={{ textAlign: 'left', maxWidth: 580, margin: '18px auto 0' }}>
              <div className="pass-row"><span>Payment Status</span><span className={meta.className}>{meta.label}</span></div>
              {payment.registration?.registrationId && (
                <div className="pass-row">
                  <span>Registration ID</span>
                  <strong>{payment.registration.registrationId} ({payment.registration.registrationStatus})</strong>
                </div>
              )}
              <div className="pass-row"><span>Transaction / UTR ID</span><code>{payment.razorpayPaymentId || payment.utrNumber || payment.razorpayOrderId}</code></div>
              <div className="pass-row"><span>Order Reference</span><code>{payment.razorpayOrderId}</code></div>
              <div className="pass-row"><span>Student</span><strong>{payment.student?.fullName} ({payment.student?.usn})</strong></div>
              <div className="pass-row"><span>Purpose / Event</span><strong>{payment.event?.eventName || 'Student Registration Fee'}</strong></div>
              <div className="pass-row"><span>Amount</span><strong>₹{payment.amount} {payment.currency}</strong></div>
              <div className="pass-row"><span>Payment Method</span><strong>{payment.paymentMethod}</strong></div>
              <div className="pass-row">
                <span>AI Fraud Risk Check</span>
                <strong>
                  {payment.aiRiskLevel || 'Low'} Risk ({payment.aiRiskScore ?? 0}/100) · {payment.aiDecision || 'Safe'}
                </strong>
              </div>
              <div className="pass-row"><span>Date</span><strong>{new Date(payment.paymentDate).toLocaleString('en-IN')}</strong></div>
              {payment.verifiedAt && (
                <div className="pass-row"><span>Verified At</span><strong>{new Date(payment.verifiedAt).toLocaleString('en-IN')}</strong></div>
              )}
              {payment.refundedAt && (
                <div className="pass-row"><span>Refunded At</span><strong>{new Date(payment.refundedAt).toLocaleString('en-IN')}</strong></div>
              )}
            </div>

            {payment.aiFlags?.length > 0 && (
              <div className="setup-guide-box" style={{ textAlign: 'left', maxWidth: 580, margin: '14px auto 0' }}>
                <h4>AI Fraud Analysis Signals</h4>
                <ul style={{ margin: '6px 0 0 18px' }}>
                  {payment.aiFlags.map((flag, idx) => (
                    <li key={idx}>{flag}</li>
                  ))}
                </ul>
              </div>
            )}

            {payment.proofImageUrl && (
              <div style={{ marginTop: 14 }}>
                <small className="muted-note" style={{ display: 'block', marginBottom: 6 }}>Uploaded Payment Receipt</small>
                <img
                  src={resolveAssetUrl(payment.proofImageUrl)}
                  alt="Submitted Payment Receipt"
                  style={{ maxWidth: 240, maxHeight: 200, borderRadius: 8, border: '1px solid #d9dce6' }}
                />
              </div>
            )}

            <div className="hero-cta-row" style={{ marginTop: 22, marginBottom: 0 }}>
              {status === 'Paid' && (
                <button type="button" className="btn btn-primary" onClick={handleDownload}>
                  <Download size={16} /> Download PDF Receipt
                </button>
              )}
              {status !== 'Paid' && status !== 'Refunded' && user?.role === 'student' && payment.paymentMethod === 'Razorpay' && (
                <button type="button" className="btn btn-primary" onClick={handleRetry} disabled={busy}>
                  <RotateCw size={16} /> {busy ? 'Opening Checkout…' : 'Retry Payment'}
                </button>
              )}
              <Link
                to={user?.role === 'student' ? '/student/payments' : '/admin/payments'}
                className="btn btn-outline"
              >
                Back to Payment History
              </Link>
            </div>
          </section>

          <section className="panel">
            <div className="panel-heading">
              <h2><ShieldCheck size={16} /> Security &amp; AI Audit Trail ({auditLogs.length})</h2>
            </div>
            <div className="list-stack">
              {auditLogs.map((log) => (
                <div key={log.id} className="list-item">
                  <strong>{log.eventType}</strong>
                  <p>{log.details}</p>
                  <small>{new Date(log.createdAt).toLocaleString('en-IN')} · {log.actorRole || 'system'}</small>
                </div>
              ))}
              {!auditLogs.length && <div className="table-empty">No audit log entries recorded.</div>}
            </div>
          </section>
        </div>
      )}
    </Sidebar>
  );
}
