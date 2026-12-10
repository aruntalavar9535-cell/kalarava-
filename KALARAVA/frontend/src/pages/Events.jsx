import React, { useEffect, useState } from 'react';
import { CalendarDays, Search } from 'lucide-react';
import Navbar from '../components/Navbar';
import EventCard from '../components/EventCard';
import Loading from '../components/Loading';
import Footer from '../components/Footer';
import { eventService } from '../services/eventService';

const CATEGORIES = [
  'All',
  'Technical Events',
  'Cultural Events',
  'Sports Events',
  'Workshops',
  'Seminars',
  'Other Events',
];

const STATUSES = ['All', 'Registration Open', 'Upcoming', 'Registration Closed', 'Completed', 'Cancelled'];

export default function Events() {
  const [events, setEvents] = useState([]);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [status, setStatus] = useState('All');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    eventService
      .listEvents({ search, category, status })
      .then((data) => setEvents(Array.isArray(data) ? data : []))
      .catch(() => setEvents([]))
      .finally(() => setLoading(false));
  }, [search, category, status]);

  return (
    <>
      <Navbar />
      <main className="page-container">
        <div className="page-title">
          <div>
            <span className="eyebrow purple">CAMPUS CALENDAR</span>
            <h1>College Events</h1>
            <p>Discover technical, cultural, sports, workshop, and seminar events</p>
          </div>
          <span className="count-pill">{events.length} events</span>
        </div>

        <div className="category-pills">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              className={`pill-btn ${category === cat ? 'active' : ''}`}
              onClick={() => setCategory(cat)}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="filters">
          <div className="search-box">
            <Search size={18} />
            <input
              placeholder="Search events by name, venue, or keyword..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter by status">
            {STATUSES.map((st) => (
              <option key={st} value={st}>
                {st === 'All' ? 'All Statuses' : st}
              </option>
            ))}
          </select>
        </div>

        {loading ? (
          <Loading text="Fetching events…" />
        ) : events.length ? (
          <div className="event-grid">
            {events.map((ev) => (
              <EventCard key={ev._id} event={ev} />
            ))}
          </div>
        ) : (
          <div className="empty-state">
            <CalendarDays size={36} />
            <h3>No matching events found</h3>
            <p>Try adjusting your search query or category filter.</p>
          </div>
        )}
      </main>
      <Footer />
    </>
  );
}
