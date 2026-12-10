import React, { useEffect, useState } from 'react';
import { Award, Download, Sparkles } from 'lucide-react';
import Sidebar from '../components/Sidebar';
import Loading from '../components/Loading';
import { formatDate } from '../components/EventCard';
import { advancedService } from '../services/advancedService';
import { eventService } from '../services/eventService';
import { useAuth } from '../context/AuthContext';

export default function Certificates() {
  const { user, notify } = useAuth();
  const isAdmin = user?.role === 'admin' || user?.role === 'super_admin';

  const [myCerts, setMyCerts] = useState([]);
  const [adminData, setAdminData] = useState({ issued: [], eligiblePending: [] });
  const [events, setEvents] = useState([]);
  const [selectedEventId, setSelectedEventId] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const loadData = () => {
    setLoading(true);
    if (isAdmin) {
      Promise.all([
        advancedService.getAdminCertificates().catch(() => ({ issued: [], eligiblePending: [] })),
        eventService.listEvents().catch(() => []),
      ])
        .then(([adm, ev]) => {
          setAdminData(adm);
          setEvents(Array.isArray(ev) ? ev : []);
        })
        .finally(() => setLoading(false));
    } else {
      advancedService
        .getMyCertificates()
        .then((rows) => setMyCerts(Array.isArray(rows) ? rows : []))
        .catch(() => setMyCerts([]))
        .finally(() => setLoading(false));
    }
  };

  useEffect(() => {
    loadData();
  }, [isAdmin]);

  const handleGenerateBulk = async (e) => {
    e.preventDefault();
    if (!selectedEventId) return;
    setBusy(true);
    try {
      const res = await advancedService.generateCertificates({ eventId: selectedEventId });
      notify(res.message, 'success');
      loadData();
    } catch (err) {
      notify(err.response?.data?.message || 'Certificate generation failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleGenerateOne = async (registrationId) => {
    setBusy(true);
    try {
      const res = await advancedService.generateCertificates({ registrationId });
      notify(res.message, 'success');
      loadData();
    } catch (err) {
      notify(err.response?.data?.message || 'Could not generate certificate.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDownload = async (cert) => {
    try {
      await advancedService.downloadCertificatePdf(cert.id, `KALARAVA-${cert.certificateCode}.pdf`);
      notify('Downloading PDF certificate…', 'success');
    } catch {
      notify('Could not download certificate PDF.', 'error');
    }
  };

  return (
    <Sidebar title={isAdmin ? 'Certificate Management' : 'My Certificates'}>
      <div className="dash-title">
        <div>
          <h1><Award size={20} /> {isAdmin ? 'Digital Certificate Management' : 'My Event Certificates'}</h1>
          <p>
            {isAdmin
              ? 'Generate official PDF certificates for students with Present attendance'
              : 'Download your verified PDF certificates for attended events'}
          </p>
        </div>
      </div>

      {loading ? (
        <Loading text="Loading certificates…" />
      ) : isAdmin ? (
        <>
          <section className="panel form-panel">
            <div className="panel-heading"><h2><Sparkles size={16} /> Bulk Generate Certificates by Event</h2></div>
            <form className="panel-tools" style={{ paddingTop: 12 }} onSubmit={handleGenerateBulk}>
              <select
                required
                className="compact-select"
                value={selectedEventId}
                onChange={(e) => setSelectedEventId(e.target.value)}
                style={{ minWidth: 260 }}
              >
                <option value="">Choose an event…</option>
                {events.map((ev) => (
                  <option key={ev._id} value={ev._id}>{ev.eventName}</option>
                ))}
              </select>
              <button type="submit" className="btn btn-primary btn-small" disabled={busy || !selectedEventId}>
                {busy ? 'Generating…' : 'Generate for All Attended Students'}
              </button>
            </form>
          </section>

          <div className="admin-columns">
            <section className="panel">
              <div className="panel-heading">
                <h2>Eligible Attended Participants ({adminData.eligiblePending.length})</h2>
              </div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr><th>Student</th><th>Event</th><th>Action</th></tr>
                  </thead>
                  <tbody>
                    {adminData.eligiblePending.map((row) => (
                      <tr key={row.registrationId}>
                        <td><strong>{row.studentName}</strong><small className="table-sub">{row.usn}</small></td>
                        <td>{row.eventName}<small className="table-sub">{formatDate(row.eventDate)}</small></td>
                        <td>
                          <button
                            type="button"
                            className="mini-link btn-like"
                            disabled={busy}
                            onClick={() => handleGenerateOne(row.registrationId)}
                          >
                            Issue PDF
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!adminData.eligiblePending.length && (
                  <div className="table-empty">All attended students already have certificates.</div>
                )}
              </div>
            </section>

            <section className="panel">
              <div className="panel-heading">
                <h2>Issued Certificates ({adminData.issued.length})</h2>
              </div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr><th>Code</th><th>Student</th><th>Event</th><th>Download</th></tr>
                  </thead>
                  <tbody>
                    {adminData.issued.map((c) => (
                      <tr key={c.id}>
                        <td><code>{c.certificateCode}</code></td>
                        <td><strong>{c.studentName}</strong><small className="table-sub">{c.usn}</small></td>
                        <td>{c.eventName}</td>
                        <td>
                          <button type="button" className="mini-link btn-like" onClick={() => handleDownload(c)}>
                            <Download size={13} /> PDF
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!adminData.issued.length && <div className="table-empty">No certificates issued yet.</div>}
              </div>
            </section>
          </div>
        </>
      ) : (
        <section className="panel">
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Certificate ID</th>
                  <th>Event</th>
                  <th>College</th>
                  <th>Event Date</th>
                  <th>Issued</th>
                  <th>Download</th>
                </tr>
              </thead>
              <tbody>
                {myCerts.map((c) => (
                  <tr key={c.id}>
                    <td><code>{c.certificateCode}</code></td>
                    <td><strong>{c.eventName}</strong><small className="table-sub">{c.category}</small></td>
                    <td>{c.collegeName}</td>
                    <td>{formatDate(c.eventDate)}</td>
                    <td>{formatDate(c.issuedAt)}</td>
                    <td>
                      <button type="button" className="btn btn-primary btn-small" onClick={() => handleDownload(c)}>
                        <Download size={14} /> PDF
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!myCerts.length && (
              <div className="table-empty">
                No certificates yet. Attend an event via QR check-in and ask the coordinator to issue certificates.
              </div>
            )}
          </div>
        </section>
      )}
    </Sidebar>
  );
}
