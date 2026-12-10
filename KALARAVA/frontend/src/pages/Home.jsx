import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, GraduationCap, ShieldCheck, UserPlus, ArrowRight, Bell, CreditCard, Sparkles } from 'lucide-react';
import Navbar from '../components/Navbar';
import EventCard from '../components/EventCard';
import Loading from '../components/Loading';
import Footer from '../components/Footer';
import { eventService } from '../services/eventService';
import { sportsService } from '../services/sportsService';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';

export default function Home() {
  const { user } = useAuth();
  const { lastScoreEvent } = useSocket();
  const [events, setEvents] = useState([]);
  const [liveMatches, setLiveMatches] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      eventService.listEvents().catch(() => []),
      sportsService.listScores({ status: 'Live' }).catch(() => []),
    ])
      .then(([evData, scoreData]) => {
        setEvents(Array.isArray(evData) ? evData.slice(0, 3) : []);
        setLiveMatches(Array.isArray(scoreData) ? scoreData.slice(0, 2) : []);
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!lastScoreEvent?.score) return;
    sportsService
      .listScores({ status: 'Live' })
      .then((d) => setLiveMatches(Array.isArray(d) ? d.slice(0, 2) : []))
      .catch(() => {});
  }, [lastScoreEvent]);

  return (
    <>
      <Navbar transparent />
      <main>
        <section className="hero hero-cinematic">
          <div className="hero-photo-layer" aria-hidden="true" />
          <div className="hero-overlay" />
          <div className="hero-glow hero-glow-blue" aria-hidden="true" />
          <div className="hero-glow hero-glow-purple" aria-hidden="true" />

          {/* Subtle connected network nodes */}
          <svg className="hero-network" viewBox="0 0 1200 675" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
            <g className="network-lines">
              <line x1="120" y1="140" x2="310" y2="95" />
              <line x1="310" y1="95" x2="480" y2="195" />
              <line x1="310" y1="95" x2="250" y2="290" />
              <line x1="120" y1="140" x2="250" y2="290" />
              <line x1="820" y1="120" x2="990" y2="180" />
              <line x1="990" y1="180" x2="1080" y2="330" />
              <line x1="820" y1="120" x2="760" y2="280" />
              <line x1="760" y1="280" x2="990" y2="180" />
              <line x1="160" y1="510" x2="340" y2="450" />
              <line x1="340" y1="450" x2="520" y2="540" />
              <line x1="860" y1="500" x2="1040" y2="440" />
            </g>
            <g className="network-nodes">
              <circle cx="120" cy="140" r="3.5" />
              <circle cx="310" cy="95" r="4" />
              <circle cx="480" cy="195" r="3" />
              <circle cx="250" cy="290" r="3.5" />
              <circle cx="820" cy="120" r="4" />
              <circle cx="990" cy="180" r="4.5" />
              <circle cx="1080" cy="330" r="3.5" />
              <circle cx="760" cy="280" r="3" />
              <circle cx="160" cy="510" r="3.5" />
              <circle cx="340" cy="450" r="4" />
              <circle cx="520" cy="540" r="3" />
              <circle cx="860" cy="500" r="3.5" />
              <circle cx="1040" cy="440" r="4" />
            </g>
          </svg>

          {/* Subtle floating CSS particles */}
          <div className="hero-particles" aria-hidden="true">
            <span className="p1" /><span className="p2" /><span className="p3" />
            <span className="p4" /><span className="p5" /><span className="p6" />
            <span className="p7" /><span className="p8" />
          </div>

          {/* Upgraded Speed Light Streaks over Campus Background */}
          <div className="hero-speed-lights" aria-hidden="true">
            <span className="sl sl-1" />
            <span className="sl sl-2" />
            <span className="sl sl-3" />
            <span className="sl sl-4" />
            <span className="sl sl-5" />
            <span className="sl sl-6" />
            <span className="sl sl-7" />
          </div>

          <div className="hero-content">
            <span className="eyebrow hero-eyebrow">GOVERNMENT ENGINEERING COLLEGE, RAMANAGARA</span>
            <h1 className="hero-title-anim">KALARAVA</h1>
            <h2 className="hero-subtitle-anim">KALARAVA – AI-Powered Smart Campus Hub</h2>
            <p className="hero-welcome-anim">
              Welcome to the next-generation campus experience — discover technical &amp; cultural events,
              track live sports scores, receive real-time alerts, and register effortlessly.
            </p>

            {user ? (
              <div className="hero-login-grid single hero-cta-anim">
                <Link
                  to={user.role === 'admin' ? '/admin/dashboard' : '/student/dashboard'}
                  className="btn btn-glow btn-lg"
                >
                  Open {user.role === 'admin' ? 'Admin' : 'Student'} Dashboard <ArrowRight size={17} />
                </Link>
                <Link to="/events" className="btn btn-glass btn-lg">
                  Browse All Events
                </Link>
              </div>
            ) : (
              <>
                <div className="hero-cta-row hero-cta-anim">
                  <Link to="/student/login" className="btn btn-glow btn-lg">
                    <GraduationCap size={18} /> Login
                  </Link>
                  <Link to="/register" className="btn btn-glass btn-lg">
                    <UserPlus size={18} /> Register
                  </Link>
                </div>

                <div className="portal-cards hero-cards-anim">
                  <Link to="/student/login" className="portal-card glass-portal">
                    <span className="portal-icon student"><GraduationCap size={24} /></span>
                    <div>
                      <strong>Student Login</strong>
                      <small>Join events, view passes &amp; live alerts</small>
                    </div>
                    <ArrowRight size={18} />
                  </Link>
                  <Link to="/admin/login" className="portal-card glass-portal">
                    <span className="portal-icon admin"><ShieldCheck size={24} /></span>
                    <div>
                      <strong>Admin Login</strong>
                      <small>Manage events, scores, payments &amp; reports</small>
                    </div>
                    <ArrowRight size={18} />
                  </Link>
                  <Link to="/register" className="portal-card accent">
                    <span className="portal-icon reg"><UserPlus size={24} /></span>
                    <div>
                      <strong>Student Registration</strong>
                      <small>New here? Create your student account</small>
                    </div>
                    <ArrowRight size={18} />
                  </Link>
                </div>
              </>
            )}
          </div>
        </section>

        <section className="section">
          <div className="section-heading">
            <div>
              <span className="eyebrow purple">PLATFORM HIGHLIGHTS</span>
              <h2>Built for Students &amp; Organizers</h2>
              <p>Everything needed to run seamless college events.</p>
            </div>
          </div>
          <div className="feature-grid">
            <div className="feature-box">
              <Sparkles size={22} />
              <h3>Instant Event Registration</h3>
              <p>Atomic seat tracking, deadline enforcement, and unique pass IDs.</p>
            </div>
            <div className="feature-box">
              <Bell size={22} />
              <h3>Live Socket.IO Alerts</h3>
              <p>Real-time announcements, event updates, and payment confirmations.</p>
            </div>
            <div className="feature-box">
              <CreditCard size={22} />
              <h3>Razorpay Checkout</h3>
              <p>Cryptographically verified online fee payments with full history.</p>
            </div>
          </div>
        </section>

        {liveMatches.length > 0 && (
          <section className="section">
            <div className="section-heading">
              <div>
                <span className="eyebrow purple">LIVE SPORTS DESK</span>
                <h2>Live Campus Matches</h2>
                <p>Real-time scores updated directly from the ground.</p>
              </div>
              <Link to="/live-scores" className="text-link">Open live scoreboard →</Link>
            </div>
            <div className="scoreboard-grid two">
              {liveMatches.map((m) => (
                <article key={m._id} className="score-card is-live">
                  <div className="score-card-top">
                    <span className="category">{m.sportType}</span>
                    <span className="match-badge live"><span className="pulse-dot" />{m.matchStatus}</span>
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
                  {m.summary && <p className="score-summary">{m.summary}</p>}
                </article>
              ))}
            </div>
          </section>
        )}

        <section className="section">
          <div className="section-heading">
            <div>
              <span className="eyebrow purple">UPCOMING EVENTS</span>
              <h2>Featured Campus Events</h2>
              <p>Explore live campus events stored in MySQL.</p>
            </div>
            <Link to="/events" className="text-link">View all events →</Link>
          </div>
          {loading ? (
            <Loading text="Loading campus events…" />
          ) : events.length ? (
            <div className="event-grid">
              {events.map((ev) => (
                <EventCard key={ev._id} event={ev} />
              ))}
            </div>
          ) : (
            <div className="empty-state">
              <CalendarDays size={36} />
              <h3>No events published yet</h3>
              <p>Sign in as an administrator to publish your first event.</p>
            </div>
          )}
        </section>
      </main>
      <Footer />
    </>
  );
}
