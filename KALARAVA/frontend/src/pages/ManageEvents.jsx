import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Pencil, Trash2, X, Search } from 'lucide-react';
import Sidebar from '../components/Sidebar';
import Loading from '../components/Loading';
import { formatDate } from '../components/EventCard';
import { eventService } from '../services/eventService';
import { useAuth } from '../context/AuthContext';

const CATEGORIES = [
  'Technical Events',
  'Cultural Events',
  'Sports Events',
  'Workshops',
  'Seminars',
  'Other Events',
];
const STATUSES = ['Upcoming', 'Registration Open', 'Registration Closed', 'Completed', 'Cancelled'];

export default function ManageEvents() {
  const { notify } = useAuth();
  const [events, setEvents] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(null);
  const [imageFile, setImageFile] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = () => {
    setLoading(true);
    eventService
      .listEvents({ search })
      .then((data) => setEvents(Array.isArray(data) ? data : []))
      .catch(() => setEvents([]))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, [search]);

  const openEdit = (ev) => {
    setImageFile(null);
    setEditing({
      _id: ev._id,
      eventName: ev.eventName,
      description: ev.description,
      category: ev.category,
      eventDate: String(ev.eventDate || '').slice(0, 10),
      eventTime: ev.eventTime,
      venue: ev.venue,
      registrationFee: String(ev.registrationFee ?? 0),
      maxParticipants: String(ev.maxParticipants ?? 200),
      registrationDeadline: String(ev.registrationDeadline || '').slice(0, 10),
      status: ev.status,
      soloAllowed: ev.soloAllowed !== undefined ? Boolean(ev.soloAllowed) : ev.participationType !== 'Team',
      teamAllowed: ev.teamAllowed !== undefined ? Boolean(ev.teamAllowed) : ev.participationType !== 'Solo',
      minTeamMembers: String(ev.minTeamMembers ?? 2),
      maxTeamMembers: String(ev.maxTeamMembers ?? 5),
      teamFeeMode: ev.teamFeeMode || 'per_team',
      imageUrl: ev.image || '',
    });
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!editing.soloAllowed && !editing.teamAllowed) {
      notify('Enable at least Solo Participation or Team Participation.', 'error');
      return;
    }
    setBusy(true);
    try {
      const fd = new FormData();
      Object.entries(editing).forEach(([k, v]) => {
        if (k !== '_id') fd.append(k, String(v));
      });
      if (imageFile) fd.append('image', imageFile);

      await eventService.updateEvent(editing._id, fd);
      notify('Event updated successfully.', 'success');
      setEditing(null);
      load();
    } catch (err) {
      notify(err.response?.data?.message || 'Could not update event.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleStatusChange = async (ev, newStatus) => {
    try {
      const fd = new FormData();
      fd.append('status', newStatus);
      await eventService.updateEvent(ev._id, fd);
      notify(`Updated status to ${newStatus}`, 'success');
      load();
    } catch (err) {
      notify(err.response?.data?.message || 'Status update failed.', 'error');
    }
  };

  const handleDelete = async (id) => {
    if (!confirm('Delete this event and all its registrations?')) return;
    try {
      await eventService.deleteEvent(id);
      notify('Event deleted.', 'success');
      load();
    } catch (err) {
      notify(err.response?.data?.message || 'Delete failed.', 'error');
    }
  };

  return (
    <Sidebar title="Manage Events">
      <div className="dash-title">
        <div>
          <h1>Manage Events</h1>
          <p>Edit details, upload new banners, update event status, or delete events</p>
        </div>
        <Link to="/admin/add-event" className="btn btn-primary btn-small">+ Add Event</Link>
      </div>

      <section className="panel">
        <div className="panel-heading">
          <h2>All Events ({events.length})</h2>
          <div className="search-box compact-search">
            <Search size={15} />
            <input placeholder="Search events..." value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
        </div>

        {loading ? (
          <Loading text="Loading events…" />
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Event</th>
                  <th>Date</th>
                  <th>Fee</th>
                  <th>Seats</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {events.map((ev) => (
                  <tr key={ev._id}>
                    <td>
                      <strong>{ev.eventName}</strong>
                      <small className="table-sub">{ev.category} · {ev.venue}</small>
                    </td>
                    <td>{formatDate(ev.eventDate)}</td>
                    <td>{ev.registrationFee > 0 ? `₹${ev.registrationFee}` : 'Free'}</td>
                    <td>{ev.registeredCount}/{ev.maxParticipants}</td>
                    <td>
                      <select
                        className="inline-select"
                        value={ev.status}
                        onChange={(e) => handleStatusChange(ev, e.target.value)}
                      >
                        {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                      </select>
                    </td>
                    <td>
                      <div className="table-actions">
                        <button type="button" className="icon-btn" onClick={() => openEdit(ev)} title="Edit">
                          <Pencil size={15} />
                        </button>
                        <Link className="mini-link" to={`/events/${ev._id}`}>View</Link>
                        <button type="button" className="icon-btn danger" onClick={() => handleDelete(ev._id)} title="Delete">
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!events.length && <div className="table-empty">No events found.</div>}
          </div>
        )}
      </section>

      {editing && (
        <div className="modal-backdrop" onClick={() => setEditing(null)}>
          <form className="event-modal" onClick={(e) => e.stopPropagation()} onSubmit={handleSave}>
            <div className="modal-heading">
              <h2>Edit Event</h2>
              <button type="button" className="icon-btn" onClick={() => setEditing(null)}><X size={16} /></button>
            </div>
            <label>
              Event Name
              <input required value={editing.eventName} onChange={(e) => setEditing((p) => ({ ...p, eventName: e.target.value }))} />
            </label>
            <div className="form-row">
              <label>
                Category
                <select value={editing.category} onChange={(e) => setEditing((p) => ({ ...p, category: e.target.value }))}>
                  {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </label>
              <label>
                Status
                <select value={editing.status} onChange={(e) => setEditing((p) => ({ ...p, status: e.target.value }))}>
                  {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </label>
            </div>
            <div className="setup-guide-box" style={{ margin: '4px 0' }}>
              <h4 style={{ marginBottom: 8 }}>Participation Settings</h4>
              <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', marginBottom: editing.teamAllowed ? 10 : 0 }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, flexDirection: 'row', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={Boolean(editing.soloAllowed)}
                    onChange={(e) => setEditing((p) => ({ ...p, soloAllowed: e.target.checked }))}
                  />
                  Solo Allowed
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, flexDirection: 'row', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={Boolean(editing.teamAllowed)}
                    onChange={(e) => setEditing((p) => ({ ...p, teamAllowed: e.target.checked }))}
                  />
                  Team Allowed
                </label>
              </div>
              {editing.teamAllowed && (
                <div className="form-row">
                  <label>
                    Min Members
                    <input
                      type="number"
                      min="2"
                      max="16"
                      value={editing.minTeamMembers}
                      onChange={(e) => setEditing((p) => ({ ...p, minTeamMembers: e.target.value }))}
                    />
                  </label>
                  <label>
                    Max Members
                    <input
                      type="number"
                      min={Math.max(2, Number(editing.minTeamMembers || 2))}
                      max="16"
                      value={editing.maxTeamMembers}
                      onChange={(e) => setEditing((p) => ({ ...p, maxTeamMembers: e.target.value }))}
                    />
                  </label>
                  <label>
                    Team Fee Rule
                    <select
                      value={editing.teamFeeMode}
                      onChange={(e) => setEditing((p) => ({ ...p, teamFeeMode: e.target.value }))}
                    >
                      <option value="per_team">Per Team</option>
                      <option value="per_member">Per Member</option>
                    </select>
                  </label>
                </div>
              )}
            </div>
            <div className="form-row">
              <label>
                Event Date
                <input type="date" required value={editing.eventDate} onChange={(e) => setEditing((p) => ({ ...p, eventDate: e.target.value }))} />
              </label>
              <label>
                Deadline
                <input type="date" required value={editing.registrationDeadline} onChange={(e) => setEditing((p) => ({ ...p, registrationDeadline: e.target.value }))} />
              </label>
            </div>
            <div className="form-row">
              <label>
                Time
                <input required value={editing.eventTime} onChange={(e) => setEditing((p) => ({ ...p, eventTime: e.target.value }))} />
              </label>
              <label>
                Venue
                <input required value={editing.venue} onChange={(e) => setEditing((p) => ({ ...p, venue: e.target.value }))} />
              </label>
            </div>
            <div className="form-row">
              <label>
                Fee (INR)
                <input type="number" min="0" value={editing.registrationFee} onChange={(e) => setEditing((p) => ({ ...p, registrationFee: e.target.value }))} />
              </label>
              <label>
                Max Participants
                <input type="number" min="1" value={editing.maxParticipants} onChange={(e) => setEditing((p) => ({ ...p, maxParticipants: e.target.value }))} />
              </label>
            </div>
            <label>
              Replace Image (optional)
              <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => setImageFile(e.target.files?.[0] || null)} />
            </label>
            <label>
              Description
              <textarea rows="3" required value={editing.description} onChange={(e) => setEditing((p) => ({ ...p, description: e.target.value }))} />
            </label>
            <div className="modal-actions">
              <button type="button" className="btn btn-outline" onClick={() => setEditing(null)}>Cancel</button>
              <button type="submit" className="btn btn-primary" disabled={busy}>
                {busy ? 'Saving…' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}
    </Sidebar>
  );
}
