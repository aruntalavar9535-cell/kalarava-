import React, { useEffect, useState } from 'react';
import { Star, Check, EyeOff, Trash2, MessageSquareText } from 'lucide-react';
import Sidebar from '../components/Sidebar';
import Loading from '../components/Loading';
import { formatDate } from '../components/EventCard';
import { advancedService } from '../services/advancedService';
import { eventService } from '../services/eventService';
import { useAuth } from '../context/AuthContext';

export default function FeedbackPage() {
  const { user, notify } = useAuth();
  const isAdmin = user?.role === 'admin' || user?.role === 'super_admin';

  const [adminReviews, setAdminReviews] = useState([]);
  const [myReviews, setMyReviews] = useState([]);
  const [attendedRegs, setAttendedRegs] = useState([]);
  const [selectedEventId, setSelectedEventId] = useState('');
  const [rating, setRating] = useState(5);
  const [comments, setComments] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const loadData = () => {
    setLoading(true);
    if (isAdmin) {
      advancedService
        .getAdminFeedback()
        .then((rows) => setAdminReviews(Array.isArray(rows) ? rows : []))
        .catch(() => setAdminReviews([]))
        .finally(() => setLoading(false));
    } else {
      Promise.all([
        advancedService.getMyFeedback().catch(() => []),
        eventService.getMyEvents().catch(() => []),
      ])
        .then(([fb, regs]) => {
          setMyReviews(Array.isArray(fb) ? fb : []);
          const reviewedIds = new Set((fb || []).map((r) => String(r.eventId)));
          const eligible = (regs || []).filter(
            (r) => r.attendanceStatus === 'Present' && !reviewedIds.has(String(r.event?._id || r.event))
          );
          setAttendedRegs(eligible);
          if (eligible.length && !selectedEventId) {
            setSelectedEventId(String(eligible[0].event?._id || eligible[0].event));
          }
        })
        .finally(() => setLoading(false));
    }
  };

  useEffect(() => {
    loadData();
  }, [isAdmin]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selectedEventId) return;
    setBusy(true);
    try {
      const res = await advancedService.submitFeedback(selectedEventId, { rating, comments });
      notify(res.message, 'success');
      setComments('');
      setSelectedEventId('');
      loadData();
    } catch (err) {
      notify(err.response?.data?.message || 'Could not submit feedback.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleModerate = async (id, approve) => {
    try {
      const res = await advancedService.moderateFeedback(id, approve);
      notify(res.message, 'success');
      loadData();
    } catch (err) {
      notify(err.response?.data?.message || 'Moderation failed.', 'error');
    }
  };

  const handleDelete = async (id) => {
    if (!confirm('Permanently delete this review?')) return;
    try {
      const res = await advancedService.deleteFeedback(id);
      notify(res.message, 'success');
      loadData();
    } catch (err) {
      notify(err.response?.data?.message || 'Delete failed.', 'error');
    }
  };

  return (
    <Sidebar title={isAdmin ? 'Feedback Moderation' : 'My Feedback'}>
      <div className="dash-title">
        <div>
          <h1><MessageSquareText size={20} /> {isAdmin ? 'Event Feedback & Moderation' : 'My Event Feedback & Ratings'}</h1>
          <p>
            {isAdmin
              ? 'Review student ratings and approve or hide inappropriate reviews'
              : 'Rate attended events (1–5 stars) and view your submitted reviews'}
          </p>
        </div>
      </div>

      {loading ? (
        <Loading text="Loading feedback…" />
      ) : isAdmin ? (
        <section className="panel">
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Student</th>
                  <th>Event</th>
                  <th>Rating</th>
                  <th>Review</th>
                  <th>Visibility</th>
                  <th>Moderation</th>
                </tr>
              </thead>
              <tbody>
                {adminReviews.map((r) => (
                  <tr key={r._id}>
                    <td><strong>{r.studentName}</strong><small className="table-sub">{r.usn}</small></td>
                    <td>{r.eventName}</td>
                    <td><span className="star-pill"><Star size={12} /> {r.rating}/5</span></td>
                    <td style={{ whiteSpace: 'normal', maxWidth: 300 }}>{r.comments || '—'}</td>
                    <td>
                      <span className={`status ${r.isApproved ? '' : 'cancelled'}`}>
                        {r.isApproved ? 'Visible' : 'Hidden'}
                      </span>
                    </td>
                    <td>
                      <div className="table-actions">
                        {r.isApproved ? (
                          <button type="button" className="mini-link btn-like" onClick={() => handleModerate(r._id, false)}>
                            <EyeOff size={12} /> Hide
                          </button>
                        ) : (
                          <button type="button" className="mini-link btn-like" onClick={() => handleModerate(r._id, true)}>
                            <Check size={12} /> Approve
                          </button>
                        )}
                        <button type="button" className="icon-btn danger" onClick={() => handleDelete(r._id)}>
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!adminReviews.length && <div className="table-empty">No student reviews submitted yet.</div>}
          </div>
        </section>
      ) : (
        <>
          <section className="panel form-panel">
            <div className="panel-heading"><h2>Submit Event Feedback</h2></div>
            {attendedRegs.length ? (
              <form className="grid-form" onSubmit={handleSubmit}>
                <div className="form-row">
                  <label>
                    Attended Event
                    <select required value={selectedEventId} onChange={(e) => setSelectedEventId(e.target.value)}>
                      {attendedRegs.map((r) => (
                        <option key={r._id} value={r.event?._id || r.event}>
                          {r.event?.eventName}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Star Rating
                    <select value={rating} onChange={(e) => setRating(Number(e.target.value))}>
                      {[5, 4, 3, 2, 1].map((n) => (
                        <option key={n} value={n}>{n} Star{n > 1 ? 's' : ''}</option>
                      ))}
                    </select>
                  </label>
                </div>
                <label>
                  Written Review
                  <textarea
                    rows="3"
                    required
                    value={comments}
                    onChange={(e) => setComments(e.target.value)}
                    placeholder="Share what you liked and what can be improved..."
                  />
                </label>
                <div className="modal-actions">
                  <button type="submit" className="btn btn-primary btn-small" disabled={busy}>
                    {busy ? 'Submitting…' : 'Submit Review'}
                  </button>
                </div>
              </form>
            ) : (
              <div className="table-empty">
                No pending attended events to review. Feedback unlocks after your QR attendance is marked Present.
              </div>
            )}
          </section>

          <section className="panel">
            <div className="panel-heading"><h2>My Submitted Reviews ({myReviews.length})</h2></div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr><th>Event</th><th>Rating</th><th>Review</th><th>Status</th><th>Date</th></tr>
                </thead>
                <tbody>
                  {myReviews.map((r) => (
                    <tr key={r._id}>
                      <td><strong>{r.eventName}</strong></td>
                      <td><span className="star-pill"><Star size={12} /> {r.rating}/5</span></td>
                      <td style={{ whiteSpace: 'normal', maxWidth: 360 }}>{r.comments}</td>
                      <td><span className={`status ${r.isApproved ? '' : 'cancelled'}`}>{r.isApproved ? 'Published' : 'Hidden'}</span></td>
                      <td>{formatDate(r.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!myReviews.length && <div className="table-empty">You have not submitted any reviews yet.</div>}
            </div>
          </section>
        </>
      )}
    </Sidebar>
  );
}
