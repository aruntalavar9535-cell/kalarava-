import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Users, CalendarDays, ClipboardList, IndianRupee, Megaphone } from 'lucide-react';
import Sidebar from '../components/Sidebar';
import Loading from '../components/Loading';
import { formatDate } from '../components/EventCard';
import api from '../services/api';
import { useSocket } from '../context/SocketContext';

export default function AdminDashboard() {
  const { lastPaymentEvent } = useSocket();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadDashboard = () => {
    api
      .get('/admin/dashboard')
      .then((res) => setData(res.data))
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  useEffect(() => {
    if (lastPaymentEvent) loadDashboard();
  }, [lastPaymentEvent]);

  const stats = data?.stats || {};

  return (
    <Sidebar title="Admin Dashboard">
      {loading ? (
        <Loading text="Loading admin analytics…" />
      ) : (
        <>
          <div className="dash-title">
            <div>
              <h1>Admin Overview</h1>
              <p>Monitor students, events, registrations, payments, and live campus activity</p>
            </div>
            <Link to="/admin/add-event" className="btn btn-primary btn-small">+ Add Event</Link>
          </div>

          <div className="stat-grid four">
            <div className="stat-card">
              <span className="stat-icon green"><Users size={20} /></span>
              <div><strong>{stats.totalStudents ?? 0}</strong><span>Total Students</span></div>
            </div>
            <div className="stat-card">
              <span className="stat-icon purple"><CalendarDays size={20} /></span>
              <div><strong>{stats.totalEvents ?? 0}</strong><span>Total Events</span></div>
            </div>
            <div className="stat-card">
              <span className="stat-icon blue"><ClipboardList size={20} /></span>
              <div><strong>{stats.totalRegistrations ?? 0}</strong><span>Total Registrations</span></div>
            </div>
            <div className="stat-card">
              <span className="stat-icon gold"><IndianRupee size={20} /></span>
              <div>
                <strong>{stats.successfulPayments ?? 0} (₹{stats.totalRevenue ?? 0})</strong>
                <span>Successful Payments</span>
              </div>
            </div>
          </div>

          <div className="admin-columns">
            <section className="panel">
              <div className="panel-heading">
                <h2><Megaphone size={16} /> Upcoming Events ({stats.upcomingEventsCount ?? 0})</h2>
                <Link to="/admin/manage-events" className="btn btn-outline btn-small">Manage</Link>
              </div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr><th>Event</th><th>Date</th><th>Seats</th><th>Status</th></tr>
                  </thead>
                  <tbody>
                    {(data?.upcomingEvents || []).map((ev) => (
                      <tr key={ev._id}>
                        <td><strong>{ev.eventName}</strong><small className="table-sub">{ev.category}</small></td>
                        <td>{formatDate(ev.eventDate)}</td>
                        <td>{ev.registeredCount}/{ev.maxParticipants}</td>
                        <td><span className="status">{ev.status}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!(data?.upcomingEvents || []).length && <div className="table-empty">No upcoming events.</div>}
              </div>
            </section>

            <section className="panel">
              <div className="panel-heading">
                <h2>Registration Statistics by Category</h2>
                <Link to="/admin/reports" className="btn btn-outline btn-small">Reports</Link>
              </div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr><th>Category</th><th>Events</th><th>Registrations</th></tr>
                  </thead>
                  <tbody>
                    {(data?.categoryStats || []).map((c) => (
                      <tr key={c._id}>
                        <td><strong>{c._id}</strong></td>
                        <td>{c.events}</td>
                        <td>{c.registrations}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!(data?.categoryStats || []).length && <div className="table-empty">No category stats yet.</div>}
              </div>
            </section>
          </div>

          <div className="admin-columns">
            <section className="panel">
              <div className="panel-heading">
                <h2>Recent Activities (Registrations)</h2>
                <Link to="/admin/registrations" className="btn btn-outline btn-small">View All</Link>
              </div>
              <div className="list-stack">
                {(data?.recentRegistrations || []).map((r) => (
                  <div key={r._id} className="list-item">
                    <strong>{r.student?.fullName} ({r.student?.usn})</strong>
                    <p>Joined {r.event?.eventName} · {r.registrationStatus}</p>
                    <small>{formatDate(r.createdAt)}</small>
                  </div>
                ))}
                {!(data?.recentRegistrations || []).length && <div className="table-empty">No recent registrations.</div>}
              </div>
            </section>

            <section className="panel">
              <div className="panel-heading">
                <h2>Payment Statistics (Recent)</h2>
                <Link to="/admin/payments" className="btn btn-outline btn-small">All Payments</Link>
              </div>
              <div className="list-stack">
                {(data?.recentPayments || []).map((p) => (
                  <div key={p._id} className="list-item">
                    <strong>{p.student?.fullName} · ₹{p.amount}</strong>
                    <p>{p.event?.eventName} · Order {p.razorpayOrderId}</p>
                    <span className={`status ${p.paymentStatus === 'Paid' ? '' : 'cancelled'}`}>
                      {p.paymentStatus}
                    </span>
                  </div>
                ))}
                {!(data?.recentPayments || []).length && <div className="table-empty">No payment transactions yet.</div>}
              </div>
            </section>
          </div>
        </>
      )}
    </Sidebar>
  );
}
