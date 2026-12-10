import React from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, MapPin, Users, IndianRupee } from 'lucide-react';
import { resolveAssetUrl } from '../services/api';

const FALLBACK_IMAGE =
  'https://images.unsplash.com/photo-1519389950473-47ba0277781c?auto=format&fit=crop&w=900&q=80';

export const formatDate = (d) => {
  if (!d) return '';
  try {
    return new Date(d).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return String(d).slice(0, 10);
  }
};

export default function EventCard({ event }) {
  const seatsLeft = Math.max(0, (event.maxParticipants || 0) - (event.registeredCount || 0));
  const imgSrc = resolveAssetUrl(event.image) || FALLBACK_IMAGE;
  const statusSlug = String(event.status || '').toLowerCase().replace(/\s+/g, '-');

  return (
    <article className="event-card">
      <Link to={`/events/${event._id}`} className="event-image">
        <img src={imgSrc} alt={event.eventName} />
        <span className="category">{event.category}</span>
        <span className={`event-status-tag status-${statusSlug}`}>{event.status}</span>
      </Link>
      <div className="event-body">
        <Link to={`/events/${event._id}`} className="event-title">{event.eventName}</Link>
        <div className="event-meta">
          <span><CalendarDays size={15} /> {formatDate(event.eventDate)} · {event.eventTime}</span>
          <span><MapPin size={15} /> {event.venue}</span>
          <span><Users size={15} /> {seatsLeft} / {event.maxParticipants} seats left</span>
          <span>
            <IndianRupee size={15} />
            {event.registrationFee > 0 ? `₹${event.registrationFee}` : 'Free Entry'}
            {' · '}
            {event.soloAllowed && event.teamAllowed
              ? `Solo or Team (${event.minTeamMembers || 2}–${event.maxTeamMembers || 5})`
              : event.teamAllowed
                ? `Team Only (${event.minTeamMembers || 2}–${event.maxTeamMembers || 5})`
                : 'Solo Only'}
          </span>
        </div>
        <p>{event.description}</p>
        <Link className="btn btn-primary btn-block" to={`/events/${event._id}`}>
          View Details
        </Link>
      </div>
    </article>
  );
}
