import React, { useEffect, useState } from 'react';
import { Download, Search } from 'lucide-react';
import Sidebar from '../components/Sidebar';
import Loading from '../components/Loading';
import { formatDate } from '../components/EventCard';
import { eventService } from '../services/eventService';
import { resolveAssetUrl } from '../services/api';
import { useAuth } from '../context/AuthContext';

export default function EventRegistrations() {
  const { notify } = useAuth();
  const [events, setEvents] = useState([]);
  const [selectedEvent, setSelectedEvent] = useState('all');
  const [registrations, setRegistrations] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const loadRegs = (eventId) => {
    setLoading(true);
    eventService
      .getEventRegistrations(eventId)
      .then((data) => setRegistrations(Array.isArray(data) ? data : []))
      .catch(() => setRegistrations([]))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    eventService.listEvents().then((data) => setEvents(Array.isArray(data) ? data : [])).catch(() => {});
  }, []);

  useEffect(() => {
    loadRegs(selectedEvent);
  }, [selectedEvent]);

  const updateRow = async (id, payload) => {
    try {
      await eventService.updateRegistrationStatus(id, payload);
      notify('Registration updated.', 'success');
      loadRegs(selectedEvent);
    } catch (err) {
      notify(err.response?.data?.message || 'Update failed.', 'error');
    }
  };

  const filtered = registrations.filter((r) => {
    const q = search.toLowerCase();
    return (
      !q ||
      r.registrationId?.toLowerCase().includes(q) ||
      r.student?.fullName?.toLowerCase().includes(q) ||
      r.student?.usn?.toLowerCase().includes(q) ||
      r.teamName?.toLowerCase().includes(q) ||
      r.event?.eventName?.toLowerCase().includes(q)
    );
  });

  const exportCsv = () => {
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const headers = [
      'Registration ID',
      'Student',
      'USN',
      'Department',
      'Mode',
      'Team Name',
      'Team Members',
      'Event',
      'Reg Status',
      'Payment Status',
      'Attendance',
    ];
    const rows = filtered.map((r) => [
      r.registrationId,
      r.student?.fullName,
      r.student?.usn,
      r.student?.department,
      r.participationMode || 'Solo',
      r.teamName || '',
      (r.teamMembers || []).map((m) => `${m.name} (${m.usn})`).join('; '),
      r.event?.eventName,
      r.registrationStatus,
      r.paymentStatus,
      r.attendanceStatus,
    ]);
    const csv = [headers, ...rows].map((row) => row.map(esc).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kalarava-registrations.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <Sidebar title="Event Registrations">
      <div className="dash-title">
        <div>
          <h1>Event Registrations &amp; Attendance</h1>
          <p>Review participant lists, update registration status, and mark attendance</p>
        </div>
        <button type="button" className="btn btn-outline btn-small" onClick={exportCsv} disabled={!filtered.length}>
          <Download size={14} /> Export CSV
        </button>
      </div>

      <section className="panel">
        <div className="panel-heading">
          <h2>Registrations ({filtered.length})</h2>
          <div className="panel-tools">
            <div className="search-box compact-search">
              <Search size={15} />
              <input placeholder="Search student, USN, ID..." value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <select className="compact-select" value={selectedEvent} onChange={(e) => setSelectedEvent(e.target.value)}>
              <option value="all">All Events</option>
              {events.map((ev) => (
                <option key={ev._id} value={ev._id}>{ev.eventName}</option>
              ))}
            </select>
          </div>
        </div>

        {loading ? (
          <Loading text="Loading registrations…" />
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Reg ID</th>
                  <th>Student</th>
                  <th>Team &amp; Members</th>
                  <th>Event</th>
                  <th>Payment</th>
                  <th>Registration Status</th>
                  <th>Attendance</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((r) => (
                  <tr key={r._id}>
                    <td><strong>{r.registrationId}</strong><small className="table-sub">{formatDate(r.registrationDate)}</small></td>
                    <td><strong>{r.student?.fullName}</strong><small className="table-sub">{r.student?.usn} · {r.student?.department}</small></td>
                    <td>
                      {r.participationMode === 'Team' || r.teamLogo || r.teamName || (r.teamMembers?.length > 0) ? (
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            {r.teamLogo && (
                              <img
                                src={resolveAssetUrl(r.teamLogo)}
                                alt={r.teamName || 'Team Logo'}
                                style={{ width: 32, height: 32, borderRadius: 6, objectFit: 'cover', border: '1px solid #d9dce6' }}
                              />
                            )}
                            <strong>{r.teamName || 'Team'}</strong>
                          </div>
                          {r.teamMembers?.length > 0 && (
                            <small className="table-sub">
                              {r.teamMembers.map((m) => `${m.name} (${m.usn})`).join(', ')}
                            </small>
                          )}
                        </div>
                      ) : (
                        <span className="muted-note">Solo</span>
                      )}
                    </td>
                    <td><strong>{r.event?.eventName}</strong><small className="table-sub">{formatDate(r.event?.eventDate)}</small></td>
                    <td>{r.paymentStatus}</td>
                    <td>
                      <select
                        className="inline-select"
                        value={r.registrationStatus}
                        onChange={(e) => updateRow(r._id, { registrationStatus: e.target.value })}
                      >
                        <option value="Pending Payment">Pending Payment</option>
                        <option value="Confirmed">Confirmed</option>
                        <option value="Completed">Completed</option>
                        <option value="Cancelled">Cancelled</option>
                      </select>
                    </td>
                    <td>
                      <select
                        className="inline-select"
                        value={r.attendanceStatus}
                        onChange={(e) => updateRow(r._id, { attendanceStatus: e.target.value })}
                      >
                        <option value="Pending">Pending</option>
                        <option value="Present">Present</option>
                        <option value="Absent">Absent</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!filtered.length && <div className="table-empty">No registrations found.</div>}
          </div>
        )}
      </section>
    </Sidebar>
  );
}
