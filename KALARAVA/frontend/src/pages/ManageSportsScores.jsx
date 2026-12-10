import React, { useEffect, useState } from 'react';
import { Radio, Plus, Trash2, Save } from 'lucide-react';
import Sidebar from '../components/Sidebar';
import Loading from '../components/Loading';
import { sportsService } from '../services/sportsService';
import { eventService } from '../services/eventService';
import { useAuth } from '../context/AuthContext';

const SPORT_TYPES = ['Cricket', 'Football', 'Basketball', 'Volleyball', 'Badminton', 'Table Tennis', 'Athletics', 'Other'];
const MATCH_STATUSES = ['Upcoming', 'Live', 'Half Time', 'Paused', 'Completed'];

export default function ManageSportsScores() {
  const { notify } = useAuth();
  const [scores, setScores] = useState([]);
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [form, setForm] = useState({
    eventId: '',
    sportType: 'Cricket',
    matchTitle: '',
    teamA: '',
    teamB: '',
    scoreA: '0',
    scoreB: '0',
    periodLabel: '1st Innings',
    matchStatus: 'Live',
    summary: '',
  });

  const loadAll = () => {
    setLoading(true);
    Promise.all([
      sportsService.listScores().catch(() => []),
      eventService.listEvents().catch(() => []),
    ])
      .then(([sc, ev]) => {
        setScores(Array.isArray(sc) ? sc : []);
        setEvents(Array.isArray(ev) ? ev : []);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await sportsService.createMatch(form);
      notify('Live sports match published!', 'success');
      setForm((p) => ({ ...p, matchTitle: '', teamA: '', teamB: '', scoreA: '0', scoreB: '0', summary: '' }));
      loadAll();
    } catch (err) {
      notify(err.response?.data?.message || 'Could not create match.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleRowChange = (id, key, val) => {
    setScores((prev) => prev.map((m) => (m._id === id ? { ...m, [key]: val } : m)));
  };

  const pushUpdate = async (match) => {
    try {
      await sportsService.updateScore(match._id, {
        scoreA: match.scoreA,
        scoreB: match.scoreB,
        periodLabel: match.periodLabel,
        matchStatus: match.matchStatus,
        summary: match.summary,
        winner: match.winner || '',
      });
      notify(`Broadcasted live update for ${match.matchTitle}`, 'success');
    } catch (err) {
      notify(err.response?.data?.message || 'Update failed.', 'error');
    }
  };

  const handleDelete = async (id) => {
    if (!confirm('Remove this match from the live scoreboard?')) return;
    try {
      await sportsService.deleteMatch(id);
      notify('Match removed.', 'success');
      setScores((prev) => prev.filter((m) => m._id !== id));
    } catch (err) {
      notify(err.response?.data?.message || 'Delete failed.', 'error');
    }
  };

  return (
    <Sidebar title="Live Sports Scores">
      <div className="dash-title">
        <div>
          <h1><Radio size={20} /> Live Sports Scoreboard Control</h1>
          <p>Create matches and push instant score updates to all viewers in real time</p>
        </div>
      </div>

      <section className="panel form-panel">
        <div className="panel-heading">
          <h2><Plus size={16} /> Add New Match</h2>
        </div>
        <form className="grid-form" onSubmit={handleCreate}>
          <div className="form-row">
            <label>
              Match Title
              <input
                required
                value={form.matchTitle}
                onChange={(e) => setForm((p) => ({ ...p, matchTitle: e.target.value }))}
                placeholder="e.g. Final: CSE vs MECH"
              />
            </label>
            <label>
              Sport Type
              <select value={form.sportType} onChange={(e) => setForm((p) => ({ ...p, sportType: e.target.value }))}>
                {SPORT_TYPES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </label>
          </div>

          <div className="form-row">
            <label>
              Team A
              <input required value={form.teamA} onChange={(e) => setForm((p) => ({ ...p, teamA: e.target.value }))} placeholder="CSE Titans" />
            </label>
            <label>
              Team B
              <input required value={form.teamB} onChange={(e) => setForm((p) => ({ ...p, teamB: e.target.value }))} placeholder="ETC Eagles" />
            </label>
          </div>

          <div className="form-row">
            <label>
              Initial Score (Team A)
              <input value={form.scoreA} onChange={(e) => setForm((p) => ({ ...p, scoreA: e.target.value }))} />
            </label>
            <label>
              Initial Score (Team B)
              <input value={form.scoreB} onChange={(e) => setForm((p) => ({ ...p, scoreB: e.target.value }))} />
            </label>
          </div>

          <div className="form-row">
            <label>
              Period / Innings Label
              <input value={form.periodLabel} onChange={(e) => setForm((p) => ({ ...p, periodLabel: e.target.value }))} placeholder="1st Innings / Half 1" />
            </label>
            <label>
              Match Status
              <select value={form.matchStatus} onChange={(e) => setForm((p) => ({ ...p, matchStatus: e.target.value }))}>
                {MATCH_STATUSES.map((st) => <option key={st} value={st}>{st}</option>)}
              </select>
            </label>
          </div>

          <div className="form-row">
            <label>
              Link Sports Event (Optional)
              <select value={form.eventId} onChange={(e) => setForm((p) => ({ ...p, eventId: e.target.value }))}>
                <option value="">None (General Campus Match)</option>
                {events.map((ev) => <option key={ev._id} value={ev._id}>{ev.eventName}</option>)}
              </select>
            </label>
            <label>
              Live Commentary / Summary
              <input value={form.summary} onChange={(e) => setForm((p) => ({ ...p, summary: e.target.value }))} placeholder="Toss won by CSE..." />
            </label>
          </div>

          <div className="modal-actions">
            <button type="submit" className="btn btn-primary" disabled={busy}>
              <Plus size={15} /> {busy ? 'Creating…' : 'Publish Match'}
            </button>
          </div>
        </form>
      </section>

      {loading ? (
        <Loading text="Loading matches…" />
      ) : (
        <div className="admin-score-list">
          {scores.map((m) => (
            <section key={m._id} className="panel form-panel">
              <div className="panel-heading">
                <h2>{m.matchTitle} <span className="category">{m.sportType}</span></h2>
                <button type="button" className="icon-btn danger" onClick={() => handleDelete(m._id)} title="Delete match">
                  <Trash2 size={15} />
                </button>
              </div>
              <div className="grid-form">
                <div className="form-row">
                  <label>
                    {m.teamA} Score
                    <input value={m.scoreA} onChange={(e) => handleRowChange(m._id, 'scoreA', e.target.value)} />
                  </label>
                  <label>
                    {m.teamB} Score
                    <input value={m.scoreB} onChange={(e) => handleRowChange(m._id, 'scoreB', e.target.value)} />
                  </label>
                </div>
                <div className="form-row">
                  <label>
                    Period / Over / Set
                    <input value={m.periodLabel} onChange={(e) => handleRowChange(m._id, 'periodLabel', e.target.value)} />
                  </label>
                  <label>
                    Match Status
                    <select value={m.matchStatus} onChange={(e) => handleRowChange(m._id, 'matchStatus', e.target.value)}>
                      {MATCH_STATUSES.map((st) => <option key={st} value={st}>{st}</option>)}
                    </select>
                  </label>
                </div>
                <div className="form-row">
                  <label>
                    Live Summary / Update
                    <input value={m.summary || ''} onChange={(e) => handleRowChange(m._id, 'summary', e.target.value)} />
                  </label>
                  <label>
                    Winner (when completed)
                    <input value={m.winner || ''} onChange={(e) => handleRowChange(m._id, 'winner', e.target.value)} placeholder="Optional" />
                  </label>
                </div>
                <div className="modal-actions">
                  <button type="button" className="btn btn-primary btn-small" onClick={() => pushUpdate(m)}>
                    <Save size={14} /> Push Live Update
                  </button>
                </div>
              </div>
            </section>
          ))}
          {!scores.length && <div className="panel table-empty">No matches created yet.</div>}
        </div>
      )}
    </Sidebar>
  );
}
