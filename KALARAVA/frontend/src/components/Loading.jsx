import React from 'react';

export default function Loading({ text = 'Loading…' }) {
  return (
    <div className="loading-box" role="status" aria-live="polite">
      <span className="spinner" />
      <span>{text}</span>
    </div>
  );
}
