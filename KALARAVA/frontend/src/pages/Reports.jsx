import React, { useEffect, useState } from 'react';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  ArcElement,
  Title,
  Tooltip,
  Legend,
} from 'chart.js';
import { Bar, Doughnut } from 'react-chartjs-2';
import { Download, BarChart3, CalendarDays, Users, CheckCircle2, IndianRupee } from 'lucide-react';
import Sidebar from '../components/Sidebar';
import Loading from '../components/Loading';
import { formatDate } from '../components/EventCard';
import api from '../services/api';

ChartJS.register(CategoryScale, LinearScale, BarElement, ArcElement, Title, Tooltip, Legend);

export default function Reports() {
  const [report, setReport] = useState(null);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [loading, setLoading] = useState(true);

  const loadReports = () => {
    setLoading(true);
    api
      .get('/admin/reports', { params: { from: from || undefined, to: to || undefined } })
      .then((res) => setReport(res.data))
      .catch(() => setReport(null))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadReports();
  }, [from, to]);

  const exportEventsReport = () => {
    if (!report?.eventsReport?.length) return;
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const headers = ['Event Name', 'Category', 'Date', 'Venue', 'Fee', 'Registered', 'Attended', 'Max Capacity', 'Revenue', 'Status'];
    const rows = report.eventsReport.map((e) => [
      e.eventName,
      e.category,
      formatDate(e.eventDate),
      e.venue,
      e.registrationFee,
      e.registeredCount,
      e.attendedCount,
      e.maxParticipants,
      e.revenue,
      e.status,
    ]);
    const csv = [headers, ...rows].map((row) => row.map(esc).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kalarava-analytics-report.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const summary = report?.summary || {};
  const eventsData = report?.eventsReport || [];
  const payBreakdown = report?.paymentStatusBreakdown || [];

  const eventChartData = {
    labels: eventsData.slice(0, 7).map((e) => e.eventName),
    datasets: [
      {
        label: 'Registered',
        data: eventsData.slice(0, 7).map((e) => Number(e.registeredCount || 0)),
        backgroundColor: '#4a35c8',
        borderRadius: 6,
      },
      {
        label: 'Attended',
        data: eventsData.slice(0, 7).map((e) => Number(e.attendedCount || 0)),
        backgroundColor: '#1eaa64',
        borderRadius: 6,
      },
    ],
  };

  const monthlyData = {
    labels: (report?.monthlyStats || []).map((m) => m.month),
    datasets: [
      {
        label: 'Events',
        data: (report?.monthlyStats || []).map((m) => Number(m.eventsCount || 0)),
        backgroundColor: '#3b82f6',
        borderRadius: 6,
      },
      {
        label: 'Registrations',
        data: (report?.monthlyStats || []).map((m) => Number(m.registrationsCount || 0)),
        backgroundColor: '#9333ea',
        borderRadius: 6,
      },
    ],
  };

  const paymentChartData = {
    labels: payBreakdown.length ? payBreakdown.map((p) => p._id) : ['No Payments'],
    datasets: [
      {
        data: payBreakdown.length ? payBreakdown.map((p) => Number(p.count || 0)) : [1],
        backgroundColor: payBreakdown.length ? ['#1eaa64', '#f59e0b', '#e0243c'] : ['#e5e7eb'],
      },
    ],
  };

  return (
    <Sidebar title="Event Analytics & Reports">
      <div className="dash-title">
        <div>
          <h1><BarChart3 size={20} /> Event Analytics Dashboard</h1>
          <p>Live MySQL statistics: registrations, attendance, revenue, monthly trends &amp; student participation</p>
        </div>
        <div className="panel-tools">
          <input type="date" className="compact-select" value={from} onChange={(e) => setFrom(e.target.value)} title="From date" />
          <input type="date" className="compact-select" value={to} onChange={(e) => setTo(e.target.value)} title="To date" />
          {(from || to) && (
            <button type="button" className="btn btn-outline btn-small" onClick={() => { setFrom(''); setTo(''); }}>
              Reset
            </button>
          )}
          <button
            type="button"
            className="btn btn-primary btn-small"
            onClick={exportEventsReport}
            disabled={!eventsData.length}
          >
            <Download size={14} /> Export CSV
          </button>
        </div>
      </div>

      {loading ? (
        <Loading text="Generating live MySQL analytics…" />
      ) : (
        <>
          <div className="stat-grid four">
            <div className="stat-card">
              <span className="stat-icon purple"><CalendarDays size={20} /></span>
              <div><strong>{summary.totalEvents ?? 0}</strong><span>Total Events</span></div>
            </div>
            <div className="stat-card">
              <span className="stat-icon blue"><Users size={20} /></span>
              <div><strong>{summary.totalRegistrations ?? 0}</strong><span>Registered Students</span></div>
            </div>
            <div className="stat-card">
              <span className="stat-icon green"><CheckCircle2 size={20} /></span>
              <div><strong>{summary.totalAttended ?? 0}</strong><span>Attended Students</span></div>
            </div>
            <div className="stat-card">
              <span className="stat-icon gold"><IndianRupee size={20} /></span>
              <div>
                <strong>₹{Number(summary.totalRevenue || 0)}</strong>
                <span>Paid: {summary.successfulPayments ?? 0} · Pending: {summary.pendingPayments ?? 0}</span>
              </div>
            </div>
          </div>

          <div className="admin-columns">
            <section className="panel form-panel">
              <div className="panel-heading"><h2>Event-Wise Registrations &amp; Attendance</h2></div>
              <div style={{ height: 270, paddingTop: 10 }}>
                <Bar data={eventChartData} options={{ responsive: true, maintainAspectRatio: false }} />
              </div>
            </section>

            <section className="panel form-panel">
              <div className="panel-heading"><h2>Monthly Events &amp; Participation</h2></div>
              <div style={{ height: 270, paddingTop: 10 }}>
                <Bar data={monthlyData} options={{ responsive: true, maintainAspectRatio: false }} />
              </div>
            </section>
          </div>

          <div className="admin-columns">
            <section className="panel form-panel">
              <div className="panel-heading"><h2>Payment Breakdown</h2></div>
              <div style={{ height: 240, display: 'flex', justifyContent: 'center', paddingTop: 10 }}>
                <Doughnut data={paymentChartData} options={{ responsive: true, maintainAspectRatio: false }} />
              </div>
            </section>

            <section className="panel">
              <div className="panel-heading"><h2>Popular Events</h2></div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr><th>Event</th><th>Registered</th><th>Attended</th><th>Revenue</th></tr>
                  </thead>
                  <tbody>
                    {(report?.popularEvents || []).map((e) => (
                      <tr key={e._id}>
                        <td><strong>{e.eventName}</strong><small className="table-sub">{e.category}</small></td>
                        <td>{e.registeredCount}/{e.maxParticipants}</td>
                        <td>{e.attendedCount}</td>
                        <td>₹{e.revenue}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>

          <section className="panel">
            <div className="panel-heading"><h2>Student Participation Report</h2></div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr><th>Student</th><th>USN</th><th>Department</th><th>Registrations</th><th>Attended</th></tr>
                </thead>
                <tbody>
                  {(report?.studentParticipation || []).map((s) => (
                    <tr key={s.id}>
                      <td><strong>{s.fullName}</strong></td>
                      <td>{s.usn || '—'}</td>
                      <td>{s.department || '—'}</td>
                      <td>{s.totalRegistrations}</td>
                      <td>{s.totalAttended}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!(report?.studentParticipation || []).length && <div className="table-empty">No student participation data yet.</div>}
            </div>
          </section>
        </>
      )}
    </Sidebar>
  );
}
