import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Sidebar from '../components/Sidebar';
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

export default function AddEvent() {
  const { notify } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [imageFile, setImageFile] = useState(null);
  const [form, setForm] = useState({
    eventName: '',
    description: '',
    imageUrl: '',
    category: 'Technical Events',
    eventDate: '',
    eventTime: '10:00 AM',
    venue: '',
    registrationFee: '0',
    maxParticipants: '200',
    registrationDeadline: '',
    status: 'Registration Open',
    soloAllowed: true,
    teamAllowed: true,
    minTeamMembers: '2',
    maxTeamMembers: '5',
    teamFeeMode: 'per_team',
  });

  const setField = (k, v) => setForm((p) => ({ ...p, [k]: v }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.soloAllowed && !form.teamAllowed) {
      notify('Enable at least Solo Participation or Team Participation.', 'error');
      return;
    }
    if (form.teamAllowed) {
      const min = Number(form.minTeamMembers || 2);
      const max = Number(form.maxTeamMembers || 5);
      if (min < 2) {
        notify('Minimum team members must be at least 2 (not solo).', 'error');
        return;
      }
      if (max < min) {
        notify('Maximum team members cannot be less than minimum team members.', 'error');
        return;
      }
    }
    setBusy(true);
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => fd.append(k, String(v)));
      if (imageFile) fd.append('image', imageFile);

      await eventService.createEvent(fd);
      notify('Event published and students notified!', 'success');
      navigate('/admin/manage-events');
    } catch (err) {
      notify(err.response?.data?.message || 'Could not create event.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sidebar title="Add Event">
      <div className="dash-title">
        <div>
          <h1>Create New Event</h1>
          <p>Publish a college event and notify students in real time</p>
        </div>
      </div>

      <section className="panel form-panel">
        <form className="grid-form" onSubmit={handleSubmit}>
          <label>
            Event Name
            <input required value={form.eventName} onChange={(e) => setField('eventName', e.target.value)} placeholder="e.g. KALARAVA Robotics Challenge" />
          </label>

          <div className="form-row">
            <label>
              Event Category
              <select value={form.category} onChange={(e) => setField('category', e.target.value)}>
                {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
            <label>
              Event Status
              <select value={form.status} onChange={(e) => setField('status', e.target.value)}>
                {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </label>
          </div>

          <div className="setup-guide-box" style={{ margin: '4px 0' }}>
            <h4 style={{ marginBottom: 8 }}>Event Participation Configuration</h4>
            <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', marginBottom: form.teamAllowed ? 10 : 0 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, flexDirection: 'row', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={Boolean(form.soloAllowed)}
                  onChange={(e) => setField('soloAllowed', e.target.checked)}
                />
                Solo Participation Allowed
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, flexDirection: 'row', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={Boolean(form.teamAllowed)}
                  onChange={(e) => setField('teamAllowed', e.target.checked)}
                />
                Team Participation Allowed
              </label>
            </div>
            {form.teamAllowed && (
              <div className="form-row">
                <label>
                  Minimum Team Members (incl. Leader)
                  <input
                    type="number"
                    min="2"
                    max="16"
                    value={form.minTeamMembers}
                    onChange={(e) => setField('minTeamMembers', e.target.value)}
                  />
                </label>
                <label>
                  Maximum Team Members (incl. Leader)
                  <input
                    type="number"
                    min={Math.max(2, Number(form.minTeamMembers || 2))}
                    max="16"
                    value={form.maxTeamMembers}
                    onChange={(e) => setField('maxTeamMembers', e.target.value)}
                  />
                </label>
                <label>
                  Team Payment Rule
                  <select value={form.teamFeeMode} onChange={(e) => setField('teamFeeMode', e.target.value)}>
                    <option value="per_team">Single Fee Per Team</option>
                    <option value="per_member">Fee Per Team Member</option>
                  </select>
                </label>
              </div>
            )}
          </div>

          <div className="form-row">
            <label>
              Event Date
              <input type="date" required value={form.eventDate} onChange={(e) => setField('eventDate', e.target.value)} />
            </label>
            <label>
              Event Time
              <input required value={form.eventTime} onChange={(e) => setField('eventTime', e.target.value)} placeholder="10:00 AM" />
            </label>
          </div>

          <div className="form-row">
            <label>
              Registration Deadline
              <input type="date" required value={form.registrationDeadline} onChange={(e) => setField('registrationDeadline', e.target.value)} />
            </label>
            <label>
              Venue
              <input required value={form.venue} onChange={(e) => setField('venue', e.target.value)} placeholder="Main Auditorium" />
            </label>
          </div>

          <div className="form-row">
            <label>
              Registration Fee (INR, 0 for free)
              <input type="number" min="0" required value={form.registrationFee} onChange={(e) => setField('registrationFee', e.target.value)} />
            </label>
            <label>
              Maximum Participants
              <input type="number" min="1" required value={form.maxParticipants} onChange={(e) => setField('maxParticipants', e.target.value)} />
            </label>
          </div>

          <div className="form-row">
            <label>
              Upload Event Image (JPG/PNG/WEBP)
              <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => setImageFile(e.target.files?.[0] || null)} />
            </label>
            <label>
              Or Image URL
              <input value={form.imageUrl} onChange={(e) => setField('imageUrl', e.target.value)} placeholder="https://..." />
            </label>
          </div>

          <label>
            Event Description
            <textarea rows="4" required value={form.description} onChange={(e) => setField('description', e.target.value)} placeholder="Describe rules, schedule, and highlights..." />
          </label>

          <div className="modal-actions">
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy ? 'Publishing…' : 'Create Event'}
            </button>
          </div>
        </form>
      </section>
    </Sidebar>
  );
}
