import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  CreditCard,
  Loader2,
  Phone,
  QrCode,
  ShieldAlert,
  Smartphone,
  Upload,
  X,
} from 'lucide-react';
import { resolveAssetUrl } from '../services/api';
import { openRazorpayCheckout, paymentService } from '../services/paymentService';
import { useAuth } from '../context/AuthContext';

const UPI_APPS = [
  { id: 'Google Pay', label: 'Google Pay' },
  { id: 'PhonePe', label: 'PhonePe' },
  { id: 'Paytm', label: 'Paytm' },
  { id: 'Any UPI App', label: 'BHIM / Any UPI App' },
];

export default function PaymentModal({
  open,
  onClose,
  registration,
  paymentType = 'event',
  eventName = 'Event Registration',
  amount = 0,
  settings = null,
  onCompleted,
}) {
  const navigate = useNavigate();
  const { user, notify } = useAuth();

  const [tab, setTab] = useState(settings?.razorpayConfigured ? 'gateway' : 'upi');
  const [selectedApp, setSelectedApp] = useState('Google Pay');
  const [intentData, setIntentData] = useState(null);
  const [intentLoading, setIntentLoading] = useState(false);

  const [utrNumber, setUtrNumber] = useState('');
  const [reportedAmount, setReportedAmount] = useState('');
  const [proofFile, setProofFile] = useState(null);
  const [verifying, setVerifying] = useState(false);

  useEffect(() => {
    if (!open) return;
    setUtrNumber('');
    setReportedAmount(amount ? String(amount) : '');
    setProofFile(null);
    setTab(settings?.razorpayConfigured ? 'gateway' : 'upi');

    const canCreateIntent = Boolean(
      settings?.upiId || settings?.adminPhone || settings?.qrCodeUrl
    );
    if (canCreateIntent && (paymentType === 'registration' || registration?._id)) {
      setIntentLoading(true);
      paymentService
        .createUpiIntent({
          registrationId: registration?._id,
          paymentType,
          upiApp: selectedApp,
        })
        .then((res) => setIntentData(res))
        .catch(() => setIntentData(null))
        .finally(() => setIntentLoading(false));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, registration?._id, paymentType]);

  if (!open) return null;

  const handleRazorpay = async () => {
    setVerifying(true);
    try {
      await openRazorpayCheckout({
        orderPayload:
          paymentType === 'registration'
            ? { paymentType: 'registration' }
            : { registrationId: registration?._id },
        description: eventName,
        prefill: {
          name: user?.fullName,
          email: user?.email,
          contact: user?.phone || '',
        },
        onVerified: (res) => {
          notify(res.message || 'Payment verified! Join Successful.', 'success');
          onCompleted?.(res.payment);
          onClose?.();
          navigate(`/payment/success/${res.payment?._id || ''}`);
        },
        onFailed: (paymentId, reason) => {
          notify(reason || 'Payment failed.', 'error');
          onClose?.();
          if (paymentId) navigate(`/payment/failure/${paymentId}`);
        },
        onNotConfigured: (data) => {
          notify(data?.message || 'Razorpay keys missing in .env; use UPI QR / UTR tab.', 'info');
          setTab('upi');
        },
        onError: (msg) => notify(msg || 'Could not initiate gateway checkout.', 'error'),
      });
    } finally {
      setVerifying(false);
    }
  };

  const handleUpiSubmit = async (e) => {
    e.preventDefault();
    setVerifying(true);
    try {
      const fd = new FormData();
      if (registration?._id) fd.append('registrationId', String(registration._id));
      fd.append('paymentType', paymentType);
      fd.append('utrNumber', utrNumber.trim().toUpperCase());
      fd.append('upiApp', selectedApp);
      if (reportedAmount !== '') fd.append('reportedAmount', String(reportedAmount));
      if (intentData?.payment?._id) fd.append('paymentId', String(intentData.payment._id));
      if (proofFile) fd.append('proofImage', proofFile);

      const res = await paymentService.submitUpiPayment(fd);
      const saved = res.payment;
      notify(res.message, saved?.paymentStatus === 'Under Review' ? 'info' : 'success');
      onCompleted?.(saved);
      onClose?.();
      if (saved?.paymentStatus === 'Under Review') {
        navigate(`/payment/review/${saved._id}`);
      } else {
        navigate(`/payment/transaction/${saved._id}`);
      }
    } catch (err) {
      notify(err.response?.data?.message || 'Could not submit payment reference.', 'error');
    } finally {
      setVerifying(false);
    }
  };

  const qrToDisplay = intentData?.qrCodeDataUrl || (settings?.qrCodeUrl ? resolveAssetUrl(settings.qrCodeUrl) : '');
  const hasUpiConfigured = Boolean(settings?.adminPhone || settings?.upiId || settings?.qrCodeUrl || intentData);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="event-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 660 }}>
        <div className="modal-heading">
          <div>
            <h2>Smart Secure Payment — ₹{amount}</h2>
            <small className="muted-note">{eventName}</small>
          </div>
          <button type="button" className="icon-btn" onClick={onClose}><X size={16} /></button>
        </div>

        <div className="reg-status-box" style={{ marginBottom: 14 }}>
          <div>
            <strong>Payable Amount: ₹{amount} INR</strong>
            <span>
              {registration?.registrationId ? `Reg Ref: ${registration.registrationId}` : 'Student Registration'}
              {intentData?.payment?.razorpayOrderId ? ` · Order Ref: ${intentData.payment.razorpayOrderId}` : ''}
            </span>
          </div>
          <span className="status" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <ShieldAlert size={13} /> AI Fraud Protected
          </span>
        </div>

        <div style={{ display: 'flex', gap: 8, marginBottom: 14, flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`btn btn-small ${tab === 'gateway' ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => setTab('gateway')}
          >
            <CreditCard size={14} /> Razorpay (GPay / PhonePe / Cards)
          </button>
          <button
            type="button"
            className={`btn btn-small ${tab === 'upi' ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => setTab('upi')}
          >
            <QrCode size={14} /> UPI QR Code &amp; Transaction ID
          </button>
        </div>

        {verifying && (
          <div className="setup-guide-box" style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
            <Loader2 size={20} style={{ animation: 'spin 1s linear infinite' }} />
            <div>
              <strong>Verifying Transaction &amp; Running AI Fraud Analysis…</strong>
              <p className="muted-note" style={{ margin: 0 }}>
                Checking transaction reference, amount consistency, duplicate UTRs, and gateway signature.
              </p>
            </div>
          </div>
        )}

        {tab === 'gateway' ? (
          <div className="setup-guide-box">
            <h4>Instant Gateway Verification (Recommended)</h4>
            <p>
              Supports <strong>Google Pay, PhonePe, Paytm, BHIM UPI, Cards, Net Banking, and Wallets</strong>.
              Verified server-side via cryptographic signature &amp; webhook — automatically confirms{' '}
              <strong>JOIN SUCCESSFUL</strong> with your Registration QR Pass.
            </p>
            <div className="modal-actions">
              <button
                type="button"
                className="btn btn-primary"
                disabled={verifying}
                onClick={handleRazorpay}
              >
                {verifying ? 'Opening Gateway…' : `Pay ₹${amount} via Razorpay`}
              </button>
            </div>
          </div>
        ) : !hasUpiConfigured ? (
          <div className="setup-guide-box">
            <h4>Admin UPI / QR Details Not Configured</h4>
            <p>
              Ask an administrator to configure UPI ID, Admin Mobile Number, or Payment QR Code under{' '}
              <strong>Admin → Payment Dashboard</strong>, or configure Razorpay keys in <code>backend/.env</code>.
            </p>
          </div>
        ) : (
          <form className="grid-form" onSubmit={handleUpiSubmit}>
            <div>
              <strong style={{ display: 'block', marginBottom: 6 }}>1. Select UPI App</strong>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {UPI_APPS.map((app) => (
                  <button
                    key={app.id}
                    type="button"
                    className={`btn btn-small ${selectedApp === app.id ? 'btn-primary' : 'btn-outline'}`}
                    onClick={() => setSelectedApp(app.id)}
                  >
                    <Smartphone size={13} /> {app.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="setup-guide-box" style={{ display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
              {intentLoading ? (
                <p className="muted-note">Generating unique dynamic event payment QR…</p>
              ) : (
                qrToDisplay && (
                  <div style={{ textAlign: 'center' }}>
                    <img
                      src={qrToDisplay}
                      alt="Event Payment QR Code"
                      style={{ width: 165, height: 165, objectFit: 'contain', borderRadius: 10, border: '1px solid #d9dce6', background: '#fff', padding: 6 }}
                    />
                    <small style={{ display: 'block', marginTop: 4 }}>Scan QR to pay ₹{amount}</small>
                  </div>
                )
              )}
              <div style={{ flex: 1, minWidth: 220 }}>
                <p style={{ margin: '0 0 6px' }}>
                  Receiver: <strong>{settings?.accountName || intentData?.accountName || 'KALARAVA Admin'}</strong>
                </p>
                {(settings?.upiId || intentData?.upiId) && (
                  <p style={{ margin: '0 0 6px' }}>
                    UPI ID: <code>{settings?.upiId || intentData?.upiId}</code>
                  </p>
                )}
                {(settings?.adminPhone || intentData?.adminPhone) && (
                  <p style={{ margin: '0 0 8px' }}>
                    <Phone size={14} /> Mobile: <strong>{settings?.adminPhone || intentData?.adminPhone}</strong>
                  </p>
                )}
                {intentData?.upiUri && (
                  <a href={intentData.upiUri} className="btn btn-outline btn-small">
                    Open in {selectedApp}
                  </a>
                )}
              </div>
            </div>

            <div className="form-row">
              <label>
                2. Enter UPI / UTR Transaction ID *
                <input
                  required
                  minLength={6}
                  value={utrNumber}
                  onChange={(e) => setUtrNumber(e.target.value)}
                  placeholder="12-digit UTR / Reference ID"
                />
              </label>
              <label>
                Amount Paid (₹)
                <input
                  type="number"
                  min="1"
                  step="0.01"
                  value={reportedAmount}
                  onChange={(e) => setReportedAmount(e.target.value)}
                />
              </label>
            </div>

            <label>
              Payment Receipt Screenshot (optional · PNG/JPG/WEBP)
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Upload size={15} />
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => setProofFile(e.target.files?.[0] || null)}
                />
              </div>
              <small className="muted-note">
                Note: Payments are never approved solely from screenshots; AI analyzes risk &amp; Admin/Gateway verification confirms your spot.
              </small>
            </label>

            <div className="modal-actions">
              <button type="button" className="btn btn-outline" onClick={onClose}>Cancel</button>
              <button type="submit" className="btn btn-primary" disabled={verifying}>
                <CheckCircle2 size={15} /> {verifying ? 'Analyzing & Submitting…' : 'Submit for Smart Verification'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
