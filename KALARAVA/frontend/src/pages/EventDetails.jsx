import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  CalendarDays, Clock, MapPin, Users, IndianRupee, CheckCircle2,
  AlertCircle, Star, Ticket, Phone, X
} from 'lucide-react';
import Navbar from '../components/Navbar';
import Loading from '../components/Loading';
import Footer from '../components/Footer';
import SocialShare from '../components/SocialShare';
import TeamMembersEditor from '../components/TeamMembersEditor';
import PaymentModal from '../components/PaymentModal';
import { formatDate } from '../components/EventCard';
import { resolveAssetUrl } from '../services/api';
import { eventService } from '../services/eventService';
import { paymentService, openRazorpayCheckout } from '../services/paymentService';
import { advancedService } from '../services/advancedService';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';

const FALLBACK_IMAGE =
  'https://images.unsplash.com/photo-1519389950473-47ba0277781c?auto=format&fit=crop&w=1000&q=80';

export default function EventDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, notify } = useAuth();
  const { refreshNotifications, lastPaymentEvent } = useSocket();

  const [event, setEvent] = useState(null);
  const [myReg, setMyReg] = useState(null);
  const [feedbackData, setFeedbackData] = useState({ averageRating: 0, totalReviews: 0, reviews: [] });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [setupGuide, setSetupGuide] = useState(null);
  const [paySettings, setPaySettings] = useState(null);
  const [utrNumber, setUtrNumber] = useState('');
  const [regModalOpen, setRegModalOpen] = useState(false);
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [participationMode, setParticipationMode] = useState('Solo');
  const [teamName, setTeamName] = useState(user?.teamName || '');
  const [teamLogoFile, setTeamLogoFile] = useState(null);
  const [teamMembers, setTeamMembers] = useState(
    Array.isArray(user?.teamMembers) ? user.teamMembers : []
  );
  const [rating, setRating] = useState(5);
  const [comments, setComments] = useState('');

  const loadData = async () => {
    setLoading(true);
    try {
      const [ev, fb, cfg] = await Promise.all([
        eventService.getEvent(id),
        advancedService.getEventFeedback(id).catch(() => ({ averageRating: 0, totalReviews: 0, reviews: [] })),
        paymentService.getSettings().catch(() => null),
      ]);
      setEvent(ev);
      const isSoloOnly = ev?.soloAllowed && !ev?.teamAllowed;
      const isTeamOnly = ev?.teamAllowed && !ev?.soloAllowed;
      if (isTeamOnly || ev?.participationType === 'Team') {
        setParticipationMode('Team');
      } else if (isSoloOnly || ev?.participationType === 'Solo') {
        setParticipationMode('Solo');
      }
      setFeedbackData(fb && Array.isArray(fb.reviews) ? fb : { averageRating: 0, totalReviews: 0, reviews: [] });
      if (cfg) setPaySettings(cfg);

      if (user?.role === 'student') {
        const mine = await eventService.getMyEvents().catch(() => []);
        const found = mine.find(
          (r) => String(r.event?._id || r.event) === String(id) && r.registrationStatus !== 'Cancelled'
        );
        setMyReg(found || null);
      }
    } catch {
      setEvent(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [id, user?._id]);

  useEffect(() => {
    if (lastPaymentEvent) loadData();
  }, [lastPaymentEvent]);

  const startRazorpayCheckout = async (registration) => {
    setSetupGuide(null);
    await openRazorpayCheckout({
      orderPayload: { registrationId: registration._id },
      description: `Event Registration: ${event?.eventName || 'Event Fee'}`,
      prefill: {
        name: user.fullName,
        email: user.email,
        contact: user.phone || '',
      },
      onVerified: (verified) => {
        setMyReg(verified.registration || myReg);
        notify(verified.message || 'Payment verified!', 'success');
        refreshNotifications();
        navigate(`/payment/success/${verified.payment?._id || ''}`);
      },
      onFailed: (paymentId, reason) => {
        notify(reason || 'Payment failed.', 'error');
        if (paymentId) navigate(`/payment/failure/${paymentId}`);
      },
      onNotConfigured: (data) => {
        if (data?.setupSteps) setSetupGuide(data.setupSteps);
        notify(data?.message || 'Razorpay test keys are not configured.', 'info');
      },
      onError: (msg) => notify(msg || 'Could not initiate Razorpay checkout.', 'error'),
    });
  };

  const soloAllowed = event
    ? (event.soloAllowed !== undefined ? Boolean(event.soloAllowed) : event.participationType !== 'Team')
    : true;
  const teamAllowed = event
    ? (event.teamAllowed !== undefined ? Boolean(event.teamAllowed) : event.participationType !== 'Solo')
    : true;
  const minTeamMembers = Math.max(2, Number(event?.minTeamMembers || 2));
  const maxTeamMembers = Math.max(minTeamMembers, Number(event?.maxTeamMembers || 5));

  const handleJoin = async (e) => {
    if (e?.preventDefault) e.preventDefault();
    if (!user) {
      navigate('/student/login');
      return;
    }
    if (user.role !== 'student') {
      notify('Only student accounts can join events.', 'error');
      return;
    }

    const activeMode = !teamAllowed ? 'Solo' : !soloAllowed ? 'Team' : participationMode;

    const cleanedMembers = (teamMembers || []).filter(
      (m) => String(m?.name || '').trim() || String(m?.usn || '').trim()
    );

    if (activeMode === 'Team') {
      if (!teamName.trim()) {
        notify('Please enter a Team Name for team registration.', 'error');
        return;
      }
      const totalSize = 1 + cleanedMembers.length;
      if (totalSize < minTeamMembers) {
        notify(
          `Team registration requires at least ${minTeamMembers} total members (Leader + ${minTeamMembers - 1} teammates — solo is not allowed).`,
          'error'
        );
        return;
      }
      if (totalSize > maxTeamMembers) {
        notify(`Maximum ${maxTeamMembers} total members allowed for this event.`, 'error');
        return;
      }
    }

    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('participationMode', activeMode);
      if (activeMode === 'Team') {
        fd.append('teamName', teamName.trim());
        fd.append('teamMembers', JSON.stringify(cleanedMembers));
        if (teamLogoFile) fd.append('teamLogo', teamLogoFile);
      }
      const res = await eventService.joinEvent(id, fd);
      setMyReg(res.registration);
      setRegModalOpen(false);
      if (res.requiresPayment) {
        notify(res.message, 'info');
        setPayModalOpen(true);
      } else {
        notify(res.message || 'Registered successfully!', 'success');
        refreshNotifications();
      }
      await loadData();
    } catch (err) {
      notify(err.response?.data?.message || 'Could not complete registration.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleUpiSubmit = async (e) => {
    e.preventDefault();
    if (!myReg) return;
    setBusy(true);
    try {
      const res = await paymentService.submitUpiPayment({
        registrationId: myReg._id,
        utrNumber,
      });
      notify(res.message, 'success');
      setUtrNumber('');
      await loadData();
    } catch (err) {
      notify(err.response?.data?.message || 'Could not submit UTR.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleFeedback = async (e) => {
    e.preventDefault();
    try {
      const res = await advancedService.submitFeedback(id, { rating, comments });
      notify(res.message, 'success');
      setComments('');
      const updatedFb = await advancedService.getEventFeedback(id);
      setFeedbackData(updatedFb);
    } catch (err) {
      notify(err.response?.data?.message || 'Could not submit feedback.', 'error');
    }
  };

  if (loading) {
    const activeRegFee =
    event && participationMode === 'Team' && teamAllowed && event.teamFeeMode === 'per_member'
      ? Number(event.registrationFee || 0) * (1 + (teamMembers || []).filter((m) => String(m?.name || '').trim()).length)
      : Number(event?.registrationFee || 0);

  const isMyRegLeader = myReg
    ? String(myReg.teamLeaderId || myReg.student?._id || myReg.student) === String(user?._id)
    : false;

  return (
      <>
        <Navbar />
        <main className="page-container"><Loading text="Loading event details…" /></main>
        <Footer />
      </>
    );
  }

  if (!event) {
    const activeRegFee =
    event && participationMode === 'Team' && teamAllowed && event.teamFeeMode === 'per_member'
      ? Number(event.registrationFee || 0) * (1 + (teamMembers || []).filter((m) => String(m?.name || '').trim()).length)
      : Number(event?.registrationFee || 0);

  const isMyRegLeader = myReg
    ? String(myReg.teamLeaderId || myReg.student?._id || myReg.student) === String(user?._id)
    : false;

  return (
      <>
        <Navbar />
        <main className="page-container">
          <Link to="/events" className="back-link">← Back to events</Link>
          <div className="empty-state">
            <AlertCircle size={36} />
            <h3>Event not found</h3>
            <p>This event may have been removed.</p>
          </div>
        </main>
        <Footer />
      </>
    );
  }

  const seatsLeft = Math.max(0, (event.maxParticipants || 0) - (event.registeredCount || 0));
  const pct = event.maxParticipants
    ? Math.min(100, Math.round(((event.registeredCount || 0) / event.maxParticipants) * 100))
    : 0;
  const deadlinePassed = new Date() > new Date(event.registrationDeadline);
  const canJoin = event.status === 'Registration Open' && !deadlinePassed && seatsLeft > 0;

  const activeRegFee =
    event && participationMode === 'Team' && teamAllowed && event.teamFeeMode === 'per_member'
      ? Number(event.registrationFee || 0) * (1 + (teamMembers || []).filter((m) => String(m?.name || '').trim()).length)
      : Number(event?.registrationFee || 0);

  const isMyRegLeader = myReg
    ? String(myReg.teamLeaderId || myReg.student?._id || myReg.student) === String(user?._id)
    : false;

  return (
    <>
      <Navbar />
      <main className="page-container detail-page">
        <Link to="/events" className="back-link">← Back to all events</Link>
        <img
          className="detail-image"
          src={resolveAssetUrl(event.image) || FALLBACK_IMAGE}
          alt={event.eventName}
        />

        <div className="detail-content">
          <div className="detail-badges">
            <span className="category">{event.category}</span>
            <span className="count-pill">{event.status}</span>
            {feedbackData.totalReviews > 0 && (
              <span className="star-pill">
                <Star size={13} /> {feedbackData.averageRating} ({feedbackData.totalReviews})
              </span>
            )}
          </div>

          <h1>{event.eventName}</h1>
          <p>{event.description}</p>

          <div className="detail-facts">
            <span><CalendarDays size={17} /> {formatDate(event.eventDate)}</span>
            <span><Clock size={17} /> {event.eventTime}</span>
            <span><MapPin size={17} /> {event.venue}</span>
            <span><Users size={17} /> {seatsLeft} of {event.maxParticipants} seats available</span>
            <span>
              <IndianRupee size={17} />
              {event.registrationFee > 0
                ? `Fee: ₹${event.registrationFee}${teamAllowed && event.teamFeeMode === 'per_member' ? ' / member' : ''}`
                : 'Free Registration'}
            </span>
            <span>
              <Users size={17} />
              {soloAllowed && teamAllowed
                ? `Solo or Team (${minTeamMembers}–${maxTeamMembers} members)`
                : teamAllowed
                  ? `Team Only (${minTeamMembers}–${maxTeamMembers} members)`
                  : 'Solo Only'}
            </span>
          </div>

          <div className="muted-note">
            Registration Deadline: <strong>{formatDate(event.registrationDeadline)}</strong>
          </div>

          <div className="capacity-bar">
            <div className="capacity-fill" style={{ width: `${pct}%` }} />
          </div>

          {myReg ? (
            <>
              <div className="reg-status-box">
                <div>
                  <strong>
                    <CheckCircle2 size={17} /> Registration ID: {myReg.registrationId}
                  </strong>
                  <span>
                    Status: <b>{myReg.registrationStatus}</b> · Payment: <b>{myReg.paymentStatus}</b>
                    {' · '}Mode: <b>{myReg.participationMode || 'Solo'}</b>
                    {myReg.participationMode === 'Team' && (
                      <> · Role: <b>{isMyRegLeader ? 'Team Leader' : 'Team Member (View Only)'}</b></>
                    )}
                  </span>
                  {(myReg.teamName || myReg.teamLogo || myReg.teamMembers?.length > 0) && (
                    <div style={{ marginTop: 8 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        {myReg.teamLogo && (
                          <img
                            src={resolveAssetUrl(myReg.teamLogo)}
                            alt={myReg.teamName || 'Team Logo'}
                            style={{ width: 32, height: 32, borderRadius: 6, objectFit: 'cover', border: '1px solid #d9dce6' }}
                          />
                        )}
                        <span>Team: <b>{myReg.teamName || 'Logo attached'}</b></span>
                      </div>
                      <small style={{ display: 'block', marginTop: 4, color: '#4b5563' }}>
                        Leader: <b>{myReg.student?.fullName || user?.fullName}</b>
                        {myReg.student?.usn ? ` (${myReg.student.usn})` : ''}
                        {myReg.teamMembers?.length > 0 &&
                          `, Teammates: ${myReg.teamMembers.map((m) => `${m.name} (${m.usn})`).join(', ')}`}
                      </small>
                      {!isMyRegLeader && (
                        <small className="muted-note" style={{ display: 'block', marginTop: 4 }}>
                          Team logo, team member list, and payment are managed by your Team Leader only.
                        </small>
                      )}
                    </div>
                  )}
                </div>
                <div className="detail-actions">
                  {isMyRegLeader && myReg.registrationStatus === 'Pending Payment' && (
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => setPayModalOpen(true)}
                    >
                      Pay ₹{myReg.registrationFee || event.registrationFee} (UPI / QR / Razorpay)
                    </button>
                  )}
                  <Link to="/student/my-events" className="btn btn-outline">
                    <Ticket size={16} /> View in My Events
                  </Link>
                </div>
              </div>

              {isMyRegLeader &&
                myReg.registrationStatus === 'Pending Payment' &&
                !paySettings?.razorpayConfigured &&
                !paySettings?.adminPhone &&
                !paySettings?.upiId &&
                !paySettings?.qrCodeUrl && (
                <div className="setup-guide-box">
                  <h4>Payment Configuration Needed</h4>
                  <p>
                    Ask an administrator to set an <strong>Admin Payment Number / QR Code</strong> under{' '}
                    <strong>Admin → Payment Details</strong>, or add Razorpay test keys (<code>RAZORPAY_KEY_ID</code> and{' '}
                    <code>RAZORPAY_KEY_SECRET</code>) in <code>backend/.env</code>.
                  </p>
                </div>
              )}

              {isMyRegLeader &&
                myReg.registrationStatus === 'Pending Payment' &&
                (paySettings?.adminPhone || paySettings?.upiId || paySettings?.qrCodeUrl) && (
                <form className="setup-guide-box" onSubmit={handleUpiSubmit}>
                  <h4>
                    <Phone size={16} />{' '}
                    {paySettings.adminPhone
                      ? `Pay to Admin Number: ${paySettings.adminPhone}`
                      : 'Scan & Pay via Admin UPI / QR Code'}
                  </h4>
                  <p>
                    Receiver: <strong>{paySettings.accountName}</strong>
                    {paySettings.upiId ? ` · UPI ID: ${paySettings.upiId}` : ''} · Amount:{' '}
                    <strong>₹{myReg.registrationFee || event.registrationFee}</strong>
                  </p>
                  {paySettings.qrCodeUrl && (
                    <div style={{ margin: '10px 0' }}>
                      <img
                        src={resolveAssetUrl(paySettings.qrCodeUrl)}
                        alt="Admin Payment QR Code"
                        style={{ maxWidth: 180, borderRadius: 10, border: '1px solid #d9dce6', background: '#fff', padding: 6 }}
                      />
                    </div>
                  )}
                  <p>{paySettings.instructions}</p>
                  <div className="form-row" style={{ marginTop: 10 }}>
                    <input
                      required
                      minLength={6}
                      value={utrNumber}
                      onChange={(e) => setUtrNumber(e.target.value)}
                      placeholder="Enter UPI / UTR Transaction ID"
                      style={{ height: 38, borderRadius: 6, border: '1px solid #d9dce6', padding: '0 10px' }}
                    />
                    <button type="submit" className="btn btn-primary btn-small" disabled={busy}>
                      {busy ? 'Submitting…' : 'Submit Payment Reference'}
                    </button>
                  </div>
                </form>
              )}
            </>
          ) : (
            <div>
              <button
                type="button"
                className="btn btn-primary"
                disabled={busy || (user?.role === 'student' && !canJoin) || user?.role === 'admin'}
                onClick={() => {
                  if (!user) {
                    navigate('/student/login');
                    return;
                  }
                  if (user.role !== 'student') {
                    notify('Only student accounts can register for events.', 'error');
                    return;
                  }
                  setParticipationMode(!teamAllowed ? 'Solo' : !soloAllowed ? 'Team' : participationMode);
                  setRegModalOpen(true);
                }}
              >
                {user?.role === 'admin'
                  ? 'Admin Preview Only'
                  : !user
                    ? 'Login as Student to Register'
                    : deadlinePassed
                      ? 'Registration Deadline Passed'
                      : seatsLeft === 0
                        ? 'Seats Full'
                        : event.status !== 'Registration Open'
                          ? event.status
                          : event.registrationFee > 0
                            ? `Register for Event (₹${event.registrationFee}${teamAllowed && event.teamFeeMode === 'per_member' ? '+' : ''})`
                            : 'Register for Event (Free)'}
              </button>
            </div>
          )}

          {regModalOpen && user?.role === 'student' && (
            <div className="modal-backdrop" onClick={() => setRegModalOpen(false)}>
              <div className="event-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 680 }}>
                <div className="modal-heading">
                  <h2>Register — {event.eventName}</h2>
                  <button type="button" className="icon-btn" onClick={() => setRegModalOpen(false)}>
                    <X size={16} />
                  </button>
                </div>

                <form className="grid-form" onSubmit={handleJoin}>
                  <div className="reg-status-box" style={{ marginBottom: 4 }}>
                    <div>
                      <strong>{event.category} · {formatDate(event.eventDate)} · {event.eventTime}</strong>
                      <span>
                        Venue: <b>{event.venue}</b> · Rule:{' '}
                        <b>
                          {soloAllowed && teamAllowed
                            ? `Solo or Team (${minTeamMembers}–${maxTeamMembers} members)`
                            : teamAllowed
                              ? `Team Only (${minTeamMembers}–${maxTeamMembers} members)`
                              : 'Solo Only'}
                        </b>
                      </span>
                    </div>
                  </div>

                  {soloAllowed && teamAllowed && (
                    <div>
                      <strong style={{ display: 'block', marginBottom: 8 }}>
                        Select Participation Type
                      </strong>
                      <div className="form-row">
                        <button
                          type="button"
                          className={`btn ${participationMode === 'Solo' ? 'btn-primary' : 'btn-outline'}`}
                          onClick={() => setParticipationMode('Solo')}
                        >
                          Solo Participation (Individual)
                        </button>
                        <button
                          type="button"
                          className={`btn ${participationMode === 'Team' ? 'btn-primary' : 'btn-outline'}`}
                          onClick={() => setParticipationMode('Team')}
                        >
                          Team Participation ({minTeamMembers}–{maxTeamMembers} Members)
                        </button>
                      </div>
                    </div>
                  )}

                  {(!teamAllowed || (soloAllowed && participationMode === 'Solo')) ? (
                    <div className="setup-guide-box">
                      <h4>Solo Participation Selected</h4>
                      <p style={{ margin: '6px 0' }}>
                        Participant: <strong>{user.fullName}</strong> ({user.usn}
                        {user.department ? ` · ${user.department}` : ''})
                      </p>
                      <p className="muted-note" style={{ margin: 0 }}>
                        No Team Name, Team Logo, or additional team members required.
                      </p>
                    </div>
                  ) : (
                    <>
                      <div className="setup-guide-box">
                        <h4 style={{ marginBottom: 8 }}>
                          Team Registration (You are the Team Leader)
                        </h4>
                        <p className="muted-note" style={{ margin: '0 0 8px' }}>
                          Team Leader: <strong>{user.fullName}</strong> ({user.usn}) — Only the Team Leader can upload/edit Team Name, Team Logo, and Member List.
                        </p>
                        <div className="form-row">
                          <label>
                            Team Name *
                            <input
                              required
                              value={teamName}
                              onChange={(e) => setTeamName(e.target.value)}
                              placeholder={user?.teamName || 'e.g. ByteBuilders'}
                            />
                          </label>
                          <label>
                            Team Logo (Team Leader Only · PNG/JPG/WEBP)
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              onChange={(e) => setTeamLogoFile(e.target.files?.[0] || null)}
                            />
                          </label>
                        </div>
                        {user?.teamLogo && !teamLogoFile && (
                          <small className="muted-note" style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 6 }}>
                            <img
                              src={resolveAssetUrl(user.teamLogo)}
                              alt="Profile Team Logo"
                              style={{ width: 24, height: 24, borderRadius: 4, objectFit: 'cover' }}
                            />
                            Your saved profile team logo will be used unless you upload another image.
                          </small>
                        )}
                      </div>

                      <TeamMembersEditor
                        members={teamMembers}
                        onChange={setTeamMembers}
                        leaderName={user?.fullName}
                        leaderUsn={user?.usn}
                        minMembers={minTeamMembers}
                        maxMembers={maxTeamMembers}
                      />
                    </>
                  )}

                  <div className="reg-status-box">
                    <div>
                      <strong>
                        Total Payable Fee: {activeRegFee > 0 ? `₹${activeRegFee}` : 'Free (₹0)'}
                      </strong>
                      <span>
                        {event.registrationFee > 0 && participationMode === 'Team' && teamAllowed
                          ? event.teamFeeMode === 'per_member'
                            ? `Per-member pricing: ₹${event.registrationFee} × team size`
                            : 'Single team registration fee (teammates are not charged separately)'
                          : event.registrationFee > 0
                            ? 'Individual registration fee'
                            : 'No payment required'}
                      </span>
                    </div>
                  </div>

                  <div className="modal-actions">
                    <button type="button" className="btn btn-outline" onClick={() => setRegModalOpen(false)}>
                      Cancel
                    </button>
                    <button type="submit" className="btn btn-primary" disabled={busy}>
                      {busy
                        ? 'Submitting…'
                        : !teamAllowed || (soloAllowed && participationMode === 'Solo')
                          ? activeRegFee > 0
                            ? `Confirm Solo Registration & Pay ₹${activeRegFee}`
                            : 'Confirm Solo Registration'
                          : activeRegFee > 0
                            ? `Confirm Team Registration & Pay ₹${activeRegFee}`
                            : 'Confirm Team Registration'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {setupGuide && (
            <div className="setup-guide-box">
              <h4>Razorpay Test Mode Setup Required</h4>
              <p>Real payment verification requires test API keys in <code>backend/.env</code>:</p>
              <ol>
                {setupGuide.map((step, i) => (
                  <li key={i}>{step}</li>
                ))}
              </ol>
            </div>
          )}

          <SocialShare event={event} />

          <PaymentModal
            open={payModalOpen}
            onClose={() => setPayModalOpen(false)}
            registration={myReg}
            paymentType="event"
            eventName={event.eventName}
            amount={Number(myReg?.registrationFee || event.registrationFee || 0)}
            settings={paySettings}
            onCompleted={() => loadData()}
          />
        </div>

        <section className="panel feedback-section">
          <div className="panel-heading">
            <h2>
              Event Feedback ({feedbackData.totalReviews})
              {feedbackData.totalReviews > 0 && ` · Avg ${feedbackData.averageRating} ★`}
            </h2>
          </div>

          {user?.role === 'student' && myReg && myReg.attendanceStatus === 'Present' && (
            <form className="feedback-form" onSubmit={handleFeedback}>
              <div className="form-row">
                <label>
                  Rating (1–5)
                  <select value={rating} onChange={(e) => setRating(Number(e.target.value))}>
                    {[5, 4, 3, 2, 1].map((n) => (
                      <option key={n} value={n}>{n} Star{n > 1 ? 's' : ''}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Written Review
                  <input
                    required
                    value={comments}
                    onChange={(e) => setComments(e.target.value)}
                    placeholder="Share your experience..."
                  />
                </label>
              </div>
              <button type="submit" className="btn btn-outline btn-small">Submit Feedback</button>
            </form>
          )}

          <div className="feedback-list">
            {feedbackData.reviews.length ? (
              feedbackData.reviews.map((f) => (
                <div key={f._id} className="feedback-item">
                  <div className="feedback-head">
                    <strong>{f.student?.fullName || 'Student'}</strong>
                    <span className="star-pill"><Star size={13} /> {f.rating}/5</span>
                  </div>
                  <p>{f.comments || 'No comment provided.'}</p>
                </div>
              ))
            ) : (
              <div className="table-empty">No feedback submitted yet.</div>
            )}
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
