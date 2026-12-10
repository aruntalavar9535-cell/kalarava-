import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Radio, Trophy, CalendarDays } from 'lucide-react';
import Navbar from '../components/Navbar';
import Loading from '../components/Loading';
import Footer from '../components/Footer';
import { sportsService } from '../services/sportsService';
import { useSocket } from '../context/SocketContext';

const STATUS_FILTERS = ['All', 'Live', 'Half Time', 'Upcoming', 'Completed'];

export default function LiveScores() {
  const { connected, lastScoreEvent } = useSocket();
  const [scores, setScores] = useState([]);
  const [filter, setFilter] = useState('All');
  const [loading, setLoading] = useState(true);

  const loadScores = () => {
    sportsService
      .listScores({ status: filter })
      .then((data) => setScores(Array.isArray(data) ? data : []))
      .catch(() => setScores([]))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    setLoading(true);
    loadScores();
  }, [filter]);

  useEffect(() => {
    if (!lastScoreEvent) return;
    const { action, score } = lastScoreEvent;
    if (!score?._id) return;

    setScores((prev) => {
      if (action === 'deleted') {
        return prev.filter((item) => item._id !== score._id);
      }
      const matchesFilter = filter === 'All' || score.matchStatus === filter;
      const exists = prev.some((item) => item._id === score._id);
      if (!matchesFilter) {
        return prev.filter((item) => item._id !== score._id);
      }
      if (exists) {
        return prev.map((item) => (item._id === score._id ? score : item));
      }
      return [score, ...prev];
    });
  }, [lastScoreEvent, filter]);

  return (
    <>
      <Navbar />
      <main className="page-container">
        <div className="page-title">
          <div>
            <span className="eyebrow purple">REAL-TIME SPORTS DESK</span>
            <h1>Live Sports Scoreboard</h1>
            <p>Instant match scores, innings, and results updated live via Socket.IO</p>
          </div>
          <span className={`live-pill ${connected ? 'online' : ''}`}>
            <Radio size={14} /> {connected ? 'Live Feed Connected' : 'Connecting…'}
          </span>
        </div>

        <div className="category-pills">
          {STATUS_FILTERS.map((st) => (
            <button
              key={st}
              type="button"
              className={`pill-btn ${filter === st ? 'active' : ''}`}
              onClick={() => setFilter(st)}
            >
              {st}
            </button>
          ))}
        </div>

        {loading ? (
          <Loading text="Loading live scoreboard…" />
        ) : scores.length ? (
          <div className="scoreboard-grid">
            {scores.map((m) => (
              <article key={m._id} className={`score-card ${m.matchStatus === 'Live' ? 'is-live' : ''}`}>
                <div className="score-card-top">
                  <span className="category">{m.sportType}</span>
                  <span className={`match-badge ${m.matchStatus === 'Live' ? 'live' : m.matchStatus === 'Completed' ? 'done' : ''}`}>
                    {m.matchStatus === 'Live' && <span className="pulse-dot" />}
                    {m.matchStatus}
                  </span>
                </div>

                <h3>{m.matchTitle}</h3>
                <div className="score-period">{m.periodLabel}</div>

                <div className="score-versus">
                  <div className="team-box">
                    <span className="team-name">{m.teamA}</span>
                    <strong className="team-score">{m.scoreA}</strong>
                  </div>
                  <span className="vs-tag">VS</span>
                  <div className="team-box">
                    <span className="team-name">{m.teamB}</span>
                    <strong className="team-score">{m.scoreB}</strong>
                  </div>
                </div>

                {m.winner && (
                  <div className="winner-banner">
                    <Trophy size={14} /> Winner: <strong>{m.winner}</strong>
                  </div>
                )}

                {m.summary && <p className="score-summary">{m.summary}</p>}

                <div className="score-footer">
                  {m.event ? (
                    <Link to={`/events/${m.event._id}`} className="text-link">
                      <CalendarDays size={13} /> {m.event.eventName}
                    </Link>
                  ) : (
                    <span className="muted-note">Campus Sports Arena</span>
                  )}
                  <small className="muted-note">
                    Updated {new Date(m.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </small>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="empty-state">
            <Trophy size={36} />
            <h3>No matches found</h3>
            <p>No sports matches match this status right now.</p>
          </div>
        )}
      </main>
      <Footer />
    </>
  );
}
