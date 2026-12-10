import React, { useEffect, useState } from 'react';
import { Bell, CheckCheck, Send } from 'lucide-react';
import Sidebar from '../components/Sidebar';
import { formatDate } from '../components/EventCard';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import api from '../services/api';
import { eventService } from '../services/eventService';

export default function Notifications() {
  const { user, notify } = useAuth();
  const { notifications, unreadCount, connected, markRead, markAllRead } = useSocket();
  const isAdmin = user?.role === 'admin' || user?.role === 'super_admin';

  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [type, setType] = useState('announcement');
  const [targetType, setTargetType] = useState('all');
  const [eventId, setEventId] = useState('');
  const [selectedIds, setSelectedIds] = useState([]);
  const [events, setEvents] = useState([]);
  const [students, setStudents] = useState([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!isAdmin) return;
    eventService.listEvents().then((ev) => setEvents(Array.isArray(ev) ? ev : [])).catch(() => {});
    api.get('/admin/students').then((r) => setStudents(Array.isArray(r.data) ? r.data : [])).catch(() => {});
  }, [isAdmin]);

  const toggleStudent = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSend = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { data } = await api.post('/notifications/send', {
        title,
        message,
        type,
        targetType,
        eventId: targetType === 'event' ? eventId : null,
        studentIds: targetType === 'selected' ? selectedIds : [],
      });
      notify(data.message, 'success');
      setTitle('');
      setMessage('');
      setSelectedIds([]);
    } catch (err) {
      notify(err.response?.data?.message || 'Could not send notification.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sidebar title={isAdmin ? 'Send Notifications' : 'Notifications'}>
      <div className="dash-title">
        <div>
          <h1>{isAdmin ? 'Send Notifications' : 'Live Notifications'}</h1>
          <p>
            Socket.IO Status: <strong>{connected ? 'Live Connected' : 'Connecting…'}</strong>
            {isAdmin ? ' · Admin send-only mode' : ` · ${unreadCount} unread`}
          </p>
        </div>
        {!isAdmin && unreadCount > 0 && (
          <button type="button" className="btn btn-outline btn-small" onClick={markAllRead}>
            <CheckCheck size={15} /> Mark All Read
          </button>
        )}
      </div>

      {isAdmin && (
        <section className="panel form-panel">
          <div className="panel-heading">
            <h2><Send size={16} /> Send Real-Time Notification</h2>
          </div>
          <form className="grid-form" onSubmit={handleSend}>
            <div className="form-row">
              <label>
                Notification Title
                <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Schedule Update" />
              </label>
              <label>
                Type
                <select value={type} onChange={(e) => setType(e.target.value)}>
                  <option value="announcement">Announcement</option>
                  <option value="reminder">Deadline Reminder</option>
                  <option value="event">Event Update</option>
                  <option value="cancellation">Cancellation</option>
                </select>
              </label>
            </div>

            <div className="form-row">
              <label>
                Target Audience
                <select value={targetType} onChange={(e) => setTargetType(e.target.value)}>
                  <option value="all">All Students</option>
                  <option value="event">Students Registered for an Event</option>
                  <option value="selected">Selected Students</option>
                </select>
              </label>

              {targetType === 'event' && (
                <label>
                  Select Event
                  <select required value={eventId} onChange={(e) => setEventId(e.target.value)}>
                    <option value="">Choose an event…</option>
                    {events.map((ev) => (
                      <option key={ev._id} value={ev._id}>{ev.eventName}</option>
                    ))}
                  </select>
                </label>
              )}
            </div>

            {targetType === 'selected' && (
              <div className="student-picker">
                <span className="picker-label">Select Students ({selectedIds.length} selected)</span>
                <div className="picker-grid">
                  {students.map((s) => (
                    <label key={s._id} className="picker-item">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(s._id)}
                        onChange={() => toggleStudent(s._id)}
                      />
                      <span>{s.fullName} ({s.usn})</span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            <label>
              Message
              <textarea rows="3" required value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Write the notification message..." />
            </label>

            <div className="modal-actions">
              <button type="submit" className="btn btn-primary" disabled={busy}>
                <Send size={15} /> {busy ? 'Sending…' : 'Send Notification'}
              </button>
            </div>
          </form>
        </section>
      )}

      {!isAdmin && (
        <section className="panel">
          <div className="panel-heading">
            <h2><Bell size={16} /> Inbox ({notifications.length})</h2>
          </div>
          <div className="list-stack">
            {notifications.map((n) => (
              <div key={n._id} className={`list-item notif-row ${!n.isRead ? 'unread' : ''}`}>
                <div>
                  <div className="notif-meta-head">
                    <strong>{n.title}</strong>
                    <span className="category">{n.type}</span>
                  </div>
                  <p>{n.message}</p>
                  <small>{formatDate(n.createdAt)}</small>
                </div>
                {!n.isRead && (
                  <button type="button" className="mini-link btn-like" onClick={() => markRead(n._id)}>
                    Mark Read
                  </button>
                )}
              </div>
            ))}
            {!notifications.length && <div className="table-empty">No notifications yet.</div>}
          </div>
        </section>
      )}
    </Sidebar>
  );
}
