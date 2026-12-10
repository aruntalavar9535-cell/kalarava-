import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Ticket, Printer, X, Phone, Download, QrCode, Users } from 'lucide-react';
import Sidebar from '../components/Sidebar';
import Loading from '../components/Loading';
import TeamMembersEditor from '../components/TeamMembersEditor';
import PaymentModal from '../components/PaymentModal';
import { formatDate } from '../components/EventCard';
import { resolveAssetUrl } from '../services/api';
import { eventService } from '../services/eventService';
import { paymentService, openRazorpayCheckout } from '../services/paymentService';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';

export default function MyEvents() {
  const navigate = useNavigate();
  const { user, notify } = useAuth();
  const { refreshNotifications, lastPaymentEvent } = useSocket();
  const [regs, setRegs] = useState([]);
  const [paySettings, setPaySettings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [passReg, setPassReg] = useState(null);
  const [payReg, setPayReg] = useState(null);
  const [teamReg, setTeamReg] = useState(null);
  const [teamNameInput, setTeamNameInput] = useState('');
  const [teamLogoFile, setTeamLogoFile] = useState(null);
  const [removeTeamLogo, setRemoveTeamLogo] = useState(false);
  const [teamMembersInput, setTeamMembersInput] = useState([]);
  const [utrNumber, setUtrNumber] = useState('');
  const [busy, setBusy] = useState(false);

  const load = () => {
    setLoading(true);
    Promise.all([
      eventService.getMyEvents().catch(() => []),
      paymentService.getSettings().catch(() => null),
    ])
      .then(([data, cfg]) => {
        setRegs(Array.isArray(data) ? data : []);
        if (cfg) setPaySettings(cfg);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    if (lastPaymentEvent) load();
  }, [lastPaymentEvent]);

  const handlePayNow = async (reg) => {
    setPayReg(reg);
  };

  const handleUpiSubmit = async (e) => {
    e.preventDefault();
    if (!payReg) return;
    setBusy(true);
    try {
      const res = await paymentService.submitUpiPayment({
        registrationId: payReg._id,
        utrNumber,
      });
      notify(res.message, 'success');
      setPayReg(null);
      setUtrNumber('');
      load();
    } catch (err) {
      notify(err.response?.data?.message || 'Could not submit payment reference.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const openTeamModal = (reg) => {
    setTeamReg(reg);
    setTeamNameInput(reg.teamName || '');
    setTeamMembersInput(Array.isArray(reg.teamMembers) ? reg.teamMembers : []);
    setTeamLogoFile(null);
    setRemoveTeamLogo(false);
  };

  const handleTeamSave = async (e) => {
    e.preventDefault();
    if (!teamReg) return;
    const cleanedMembers = (teamMembersInput || []).filter(
      (m) => String(m?.name || '').trim() || String(m?.usn || '').trim()
    );
    if (!teamNameInput.trim()) {
      notify('Team name is required for team participation.', 'error');
      return;
    }
    if (cleanedMembers.length < 1) {
      notify('Teams cannot be solo. Add at least 1 additional team member.', 'error');
      return;
    }
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('participationMode', 'Team');
      fd.append('teamName', teamNameInput.trim());
      fd.append('teamMembers', JSON.stringify(cleanedMembers));
      if (teamLogoFile) fd.append('teamLogo', teamLogoFile);
      if (removeTeamLogo) fd.append('removeTeamLogo', 'true');
      const res = await eventService.updateRegistrationTeam(teamReg._id, fd);
      notify(res.message || 'Team details and members updated!', 'success');
      setTeamReg(null);
      load();
    } catch (err) {
      notify(err.response?.data?.message || 'Could not update team details.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSwitchToSolo = async () => {
    if (!teamReg) return;
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('participationMode', 'Solo');
      const res = await eventService.updateRegistrationTeam(teamReg._id, fd);
      notify(res.message || 'Switched to Solo.', 'info');
      setTeamReg(null);
      load();
    } catch (err) {
      notify(err.response?.data?.message || 'Could not switch to Solo.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sidebar title="My Events">
      <div className="dash-title">
        <div>
          <h1>My Registered Events</h1>
          <p>Track your registrations, passes, payment status, and attendance</p>
        </div>
        <Link to="/events" className="btn btn-primary btn-small">Join More Events</Link>
      </div>

      {loading ? (
        <Loading text="Loading your registrations…" />
      ) : (
        <section className="panel">
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Pass ID</th>
                  <th>Event</th>
                  <th>Date &amp; Venue</th>
                  <th>Registration</th>
                  <th>Payment</th>
                  <th>Attendance</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {regs.map((r) => {
                  const isLeader = String(r.teamLeaderId || r.student?._id || r.student) === String(user?._id);
                  const allowsTeam = r.event?.teamAllowed !== undefined ? Boolean(r.event.teamAllowed) : r.event?.participationType !== 'Solo';
                  return (
                  <tr key={r._id}>
                    <td><strong>{r.registrationId}</strong></td>
                    <td>
                      <strong>{r.event?.eventName}</strong>
                      <small className="table-sub">
                        {r.event?.category} · {r.participationMode || 'Solo'}
                        {r.participationMode === 'Team' && (
                          <> · {isLeader ? 'Team Leader' : 'Member (View Only)'}</>
                        )}
                      </small>
                      {(r.teamLogo || r.teamName || r.teamMembers?.length > 0) && (
                        <small className="table-sub" style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 4 }}>
                          {r.teamLogo && (
                            <img
                              src={resolveAssetUrl(r.teamLogo)}
                              alt={r.teamName || 'Team Logo'}
                              style={{ width: 22, height: 22, borderRadius: 4, objectFit: 'cover' }}
                            />
                          )}
                          <span>
                            {r.teamName || 'Team'}
                            {r.teamMembers?.length ? ` (+${r.teamMembers.length} teammates)` : ''}
                          </span>
                        </small>
                      )}
                    </td>
                    <td>
                      {formatDate(r.event?.eventDate)}
                      <small className="table-sub">{r.event?.venue}</small>
                    </td>
                    <td>
                      <span className={`status ${r.registrationStatus === 'Cancelled' ? 'cancelled' : (r.registrationStatus === 'Completed' || r.registrationStatus === 'Join Successful') ? 'completed' : ''}`}>
                        {r.registrationStatus === 'Join Successful' ? 'JOIN SUCCESSFUL' : r.registrationStatus}
                      </span>
                    </td>
                    <td>{r.paymentStatus}</td>
                    <td>{r.attendanceStatus}</td>
                    <td>
                      <div className="table-actions">
                        {isLeader && r.registrationStatus === 'Pending Payment' && (
                          <button type="button" className="mini-link btn-like" onClick={() => handlePayNow(r)}>
                            Pay ₹{r.registrationFee || r.event?.registrationFee}
                          </button>
                        )}
                        <button type="button" className="mini-link btn-like" onClick={() => setPassReg(r)}>
                          <QrCode size={12} /> QR Pass
                        </button>
                        {isLeader && allowsTeam && (
                          <button type="button" className="mini-link btn-like" onClick={() => openTeamModal(r)}>
                            <Users size={12} /> Team &amp; Members
                          </button>
                        )}
                        <Link className="mini-link" to={`/events/${r.event?._id}`}>Details</Link>
                      </div>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
            {!regs.length && <div className="table-empty">You have not joined any events yet.</div>}
          </div>
        </section>
      )}

      <PaymentModal
        open={Boolean(payReg)}
        onClose={() => setPayReg(null)}
        registration={payReg}
        paymentType="event"
        eventName={payReg?.event?.eventName || 'Event Registration'}
        amount={Number(payReg?.registrationFee || payReg?.event?.registrationFee || 0)}
        settings={paySettings}
        onCompleted={() => load()}
      />

      {passReg && (
        <div className="modal-backdrop" onClick={() => setPassReg(null)}>
          <div className="pass-modal" onClick={(e) => e.stopPropagation()}>
            <div className="pass-header">
              <div>
                <span className="eyebrow">KALARAVA DIGITAL EVENT PASS</span>
                <h2>{passReg.event?.eventName}</h2>
              </div>
              <button type="button" className="icon-btn" onClick={() => setPassReg(null)}><X size={16} /></button>
            </div>
            <div className="pass-body">
              {passReg.qrCodeDataUrl && (
                <div className="qr-pass-box">
                  <img src={passReg.qrCodeDataUrl} alt={`QR for ${passReg.registrationId}`} />
                  <small>Show this QR code at the event venue for attendance</small>
                </div>
              )}
              <div className="pass-row"><span>Registration ID</span><strong>{passReg.registrationId}</strong></div>
              <div className="pass-row">
                <span>{passReg.participationMode === 'Team' ? 'Team Leader' : 'Student'}</span>
                <strong>
                  {passReg.student?.fullName || user?.fullName} ({passReg.student?.usn || user?.usn})
                </strong>
              </div>
              {(passReg.teamName || passReg.teamLogo || passReg.teamMembers?.length > 0) && (
                <div className="pass-row">
                  <span>Team ({passReg.participationMode || 'Team'})</span>
                  <div style={{ textAlign: 'right' }}>
                    <strong style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 8 }}>
                      {passReg.teamLogo && (
                        <img
                          src={resolveAssetUrl(passReg.teamLogo)}
                          alt={passReg.teamName || 'Team Logo'}
                          style={{ width: 28, height: 28, borderRadius: 6, objectFit: 'cover' }}
                        />
                      )}
                      {passReg.teamName || 'Logo Attached'}
                    </strong>
                    {passReg.teamMembers?.length > 0 && (
                      <small style={{ display: 'block', marginTop: 2 }}>
                        Members: {passReg.teamMembers.map((m) => `${m.name} (${m.usn})`).join(', ')}
                      </small>
                    )}
                  </div>
                </div>
              )}
              <div className="pass-row"><span>Date &amp; Time</span><strong>{formatDate(passReg.event?.eventDate)} · {passReg.event?.eventTime}</strong></div>
              <div className="pass-row"><span>Venue</span><strong>{passReg.event?.venue}</strong></div>
              <div className="pass-row"><span>Status</span><strong>{passReg.registrationStatus}</strong></div>
              <div className="pass-row"><span>Payment</span><strong>{passReg.paymentStatus}</strong></div>
            </div>
            <div className="modal-actions">
              {passReg.qrCodeDataUrl && (
                <a
                  href={passReg.qrCodeDataUrl}
                  download={`QR-${passReg.registrationId}.png`}
                  className="btn btn-outline"
                >
                  <Download size={15} /> Download QR
                </a>
              )}
              <button type="button" className="btn btn-outline" onClick={() => window.print()}>
                <Printer size={15} /> Print Pass
              </button>
              <button type="button" className="btn btn-primary" onClick={() => setPassReg(null)}>Close</button>
            </div>
          </div>
        </div>
      )}

      {teamReg && (
        <div className="modal-backdrop" onClick={() => setTeamReg(null)}>
          <div className="event-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 640 }}>
            <div className="modal-heading">
              <h2>Team Details, Logo &amp; Members — {teamReg.event?.eventName}</h2>
              <button type="button" className="icon-btn" onClick={() => setTeamReg(null)}><X size={16} /></button>
            </div>
            <form className="grid-form" onSubmit={handleTeamSave}>
              <label>
                Team Name *
                <input
                  required
                  value={teamNameInput}
                  onChange={(e) => setTeamNameInput(e.target.value)}
                  placeholder="e.g. CodeNinjas"
                />
              </label>
              <label>
                Upload Team Logo (PNG / JPG / WEBP)
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => {
                    setTeamLogoFile(e.target.files?.[0] || null);
                    setRemoveTeamLogo(false);
                  }}
                />
              </label>
              {teamReg.teamLogo && !removeTeamLogo && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <img
                    src={resolveAssetUrl(teamReg.teamLogo)}
                    alt="Current Team Logo"
                    style={{ width: 52, height: 52, borderRadius: 8, objectFit: 'cover', border: '1px solid #d9dce6' }}
                  />
                  <button
                    type="button"
                    className="btn btn-outline btn-small"
                    onClick={() => {
                      setTeamLogoFile(null);
                      setRemoveTeamLogo(true);
                    }}
                  >
                    Remove Logo
                  </button>
                </div>
              )}
              <TeamMembersEditor
                members={teamMembersInput}
                onChange={setTeamMembersInput}
                leaderName={user?.fullName}
                leaderUsn={user?.usn}
                minMembers={teamReg.event?.minTeamMembers || 2}
                maxMembers={teamReg.event?.maxTeamMembers || 5}
              />
              <div className="modal-actions">
                {(teamReg.event?.soloAllowed && teamReg.event?.teamAllowed) && (
                  <button type="button" className="btn btn-outline" disabled={busy} onClick={handleSwitchToSolo}>
                    Switch to Solo
                  </button>
                )}
                <button type="button" className="btn btn-outline" onClick={() => setTeamReg(null)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={busy}>
                  {busy ? 'Saving…' : 'Save Team & Members'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </Sidebar>
  );
}
