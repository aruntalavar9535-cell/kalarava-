import React, { useState } from 'react';
import { Share2, Copy, Check } from 'lucide-react';
import { formatDate } from './EventCard';

export default function SocialShare({ event }) {
  const [copied, setCopied] = useState(false);

  if (!event) return null;

  const eventUrl = window.location.href;
  const shareText = `Check out "${event.eventName}" on KALARAVA!\nDate: ${formatDate(event.eventDate)} at ${event.eventTime}\nVenue: ${event.venue}\n${event.description?.slice(0, 120) || ''}\n${eventUrl}`;

  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(shareText)}`;
  const facebookUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(eventUrl)}&quote=${encodeURIComponent(shareText)}`;
  const telegramUrl = `https://t.me/share/url?url=${encodeURIComponent(eventUrl)}&text=${encodeURIComponent(`${event.eventName} · ${formatDate(event.eventDate)} @ ${event.venue}`)}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(eventUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // fallback
    }
  };

  return (
    <div className="social-share-bar">
      <span className="share-label"><Share2 size={15} /> Share Event:</span>
      <a className="share-btn wa" href={whatsappUrl} target="_blank" rel="noopener noreferrer">
        WhatsApp
      </a>
      <a className="share-btn fb" href={facebookUrl} target="_blank" rel="noopener noreferrer">
        Facebook
      </a>
      <a className="share-btn tg" href={telegramUrl} target="_blank" rel="noopener noreferrer">
        Telegram
      </a>
      <button type="button" className="share-btn copy" onClick={handleCopy}>
        {copied ? <><Check size={14} /> Copied!</> : <><Copy size={14} /> Copy Link</>}
      </button>
    </div>
  );
}
