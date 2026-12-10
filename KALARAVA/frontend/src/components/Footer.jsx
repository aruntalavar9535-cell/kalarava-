import React from 'react';
import { Link } from 'react-router-dom';

export default function Footer() {
  return (
    <footer className="footer">
      <div className="footer-inner">
        <div>
          <strong>KALARAVA</strong> · College Event Management System
        </div>
        <div className="footer-links">
          <Link to="/">Home</Link>
          <Link to="/events">Events</Link>
          <Link to="/student/login">Student Login</Link>
          <Link to="/admin/login">Admin Login</Link>
        </div>
      </div>
    </footer>
  );
}
