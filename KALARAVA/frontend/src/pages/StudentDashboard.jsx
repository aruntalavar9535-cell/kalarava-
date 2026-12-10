import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, CalendarCheck, Trophy, Bell, CreditCard, Megaphone } from 'lucide-react';
import Sidebar from '../components/Sidebar';
import Loading from '../components/Loading';
import { formatDate } from '../components/EventCard';
import { eventService } from '../services/eventService';
import { paymentService } from '../services/paymentService';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';

export default function StudentDashboard() {
  const { user } = useAuth();
  const { notifications, lastPaymentEvent } = useSocket();
  const [events, setEvents] = useState([]);
  const [myRegs, setMyRegs] = useState([]);
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadDashboard = () => {
    Promise.all([
      eventService.listEvents().catch(() => []),
      eventService.getMyEvents().catch(() => []),
      paymentService.getHistory().catch(() => ({ payments: [] })),
    ])
      .then(([ev, regs, pay]) => {
        setEvents(ev);
        setMyRegs(regs);
        setPayments(pay?.payments || []);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  useEffect(() => {
    if (lastPaymentEvent) loadDashboard();
  }, [lastPaymentEvent]);

  const now = new Date();
  const upcomingEvents = events.filter(
    (e) => new Date(e.eventDate) >= now && e.status !== 'Cancelled' && e.status !== 'Completed'
  );
  const completedRegs = myRegs.filter(
    (r) => r.registrationStatus === 'Completed' || r.event?.status === 'Completed'
  );
  const paidCount = payments.filter((p) => p.paymentStatus === 'Paid').length;
  const pendingCount = myRegs.filter((r) => r.paymentStatus === 'Pending').length;

  return (
    <Sidebar title="Student Dashboard">
      {loading ? (
        <Loading text="Loading your dashboard…" />
      ) : (
        <>
          <div className="dash-title">
            <div>
              <h1>Welcome, {user?.fullName}</h1>
              <p>
                {user?.usn} · {user?.department} · Semester {user?.semester}
              </p>
            </div>
            <Link to="/events" className="btn btn-primary btn-small">Explore Events</Link>
          </div>

          <div className="stat-grid four">
            <div className="stat-card">
              <span className="stat-icon cyan"><CalendarDays size={20} /></span>
              <div><strong>{events.length}</strong><span>Total Available Events</span></div>
            </div>
            <div className="stat-card">
              <span className="stat-icon green"><CalendarCheck size={20} /></span>
              <div><strong>{myRegs.length}</strong><span>Registered Events</span></div>
            </div>
            <div className="stat-card">
              <span className="stat-icon gold"><Megaphone size={20} /></span>
              <div><strong>{upcomingEvents.length}</strong><span>Upcoming Events</span></div>
            </div>
            <div className="stat-card">
              <span className="stat-icon purple"><Trophy size={20} /></span>
              <div><strong>{completedRegs.length}</strong><span>Completed Events</span></div>
            </div>
          </div>

          <div className="admin-columns">
            <section className="panel">
              <div className="panel-heading">
                <h2><Bell size={16} /> Recent Notifications</h2>
                <Link to="/student/notifications" className="btn btn-outline btn-small">View All</Link>
              </div>
              <div className="list-stack">
                {notifications.slice(0, 4).map((n) => (
                  <div key={n._id} className={`list-item ${!n.isRead ? 'unread' : ''}`}>
                    <strong>{n.title}</strong>
                    <p>{n.message}</p>
                    <small>{formatDate(n.createdAt)}</small>
                  </div>
                ))}
                {!notifications.length && <div className="table-empty">No notifications yet.</div>}
              </div>
            </section>

            <section className="panel">
              <div className="panel-heading">
                <h2><CreditCard size={16} /> Payment Status</h2>
                <Link to="/student/payments" className="btn btn-outline btn-small">History</Link>
              </div>
              <div className="list-stack">
                <div className="list-item">
                  <strong>Successful Payments: {paidCount}</strong>
                  <p>Pending Payments: {pendingCount}</p>
                </div>
                {payments.slice(0, 3).map((p) => (
                  <div key={p._id} className="list-item">
                    <strong>{p.event?.eventName || 'Event'} · ₹{p.amount}</strong>
                    <p>Order: {p.razorpayOrderId}</p>
                    <span className={`status ${p.paymentStatus === 'Paid' ? '' : 'cancelled'}`}>
                      {p.paymentStatus}
                    </span>
                  </div>
                ))}
                {!payments.length && <div className="table-empty">No payment transactions yet.</div>}
              </div>
            </section>
          </div>

          <section className="panel">
            <div className="panel-heading">
              <h2>Upcoming Event Announcements</h2>
              <Link to="/events" className="btn btn-outline btn-small">Browse All</Link>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Event</th>
                    <th>Category</th>
                    <th>Date</th>
                    <th>Venue</th>
                    <th>Fee</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {upcomingEvents.slice(0, 5).map((ev) => (
                    <tr key={ev._id}>
                      <td><strong>{ev.eventName}</strong></td>
                      <td>{ev.category}</td>
                      <td>{formatDate(ev.eventDate)}</td>
                      <td>{ev.venue}</td>
                      <td>{ev.registrationFee > 0 ? `₹${ev.registrationFee}` : 'Free'}</td>
                      <td><span className="status">{ev.status}</span></td>
                      <td><Link className="mini-link" to={`/events/${ev._id}`}>View</Link></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!upcomingEvents.length && <div className="table-empty">No upcoming announcements right now.</div>}
            </div>
          </section>
        </>
      )}
    </Sidebar>
  );
}
