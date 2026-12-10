import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { Info, X } from 'lucide-react';
import { useAuth } from './context/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';

import Home from './pages/Home';
import StudentLogin from './pages/StudentLogin';
import AdminLogin from './pages/AdminLogin';
import Register from './pages/Register';
import Events from './pages/Events';
import EventDetails from './pages/EventDetails';
import StudentDashboard from './pages/StudentDashboard';
import AdminDashboard from './pages/AdminDashboard';
import MyEvents from './pages/MyEvents';
import AddEvent from './pages/AddEvent';
import ManageEvents from './pages/ManageEvents';
import StudentDetails from './pages/StudentDetails';
import EventRegistrations from './pages/EventRegistrations';
import Notifications from './pages/Notifications';
import Payments from './pages/Payments';
import PaymentResult from './pages/PaymentResult';
import Reports from './pages/Reports';
import Profile from './pages/Profile';
import LiveScores from './pages/LiveScores';
import ManageSportsScores from './pages/ManageSportsScores';
import QrScanner from './pages/QrScanner';
import Certificates from './pages/Certificates';
import FeedbackPage from './pages/FeedbackPage';
import CollegesPage from './pages/CollegesPage';
import ChatbotWidget from './components/ChatbotWidget';

export default function App() {
  const { toast, setToast } = useAuth();

  return (
    <div className="app-shell">
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/student/login" element={<StudentLogin />} />
        <Route path="/admin/login" element={<AdminLogin />} />
        <Route path="/register" element={<Register />} />
        <Route path="/events" element={<Events />} />
        <Route path="/events/:id" element={<EventDetails />} />
        <Route path="/live-scores" element={<LiveScores />} />

        {/* Student Protected Routes */}
        <Route path="/student/dashboard" element={<ProtectedRoute role="student"><StudentDashboard /></ProtectedRoute>} />
        <Route path="/student/my-events" element={<ProtectedRoute role="student"><MyEvents /></ProtectedRoute>} />
        <Route path="/student/certificates" element={<ProtectedRoute role="student"><Certificates /></ProtectedRoute>} />
        <Route path="/student/feedback" element={<ProtectedRoute role="student"><FeedbackPage /></ProtectedRoute>} />
        <Route path="/student/notifications" element={<ProtectedRoute role="student"><Notifications /></ProtectedRoute>} />
        <Route path="/student/payments" element={<ProtectedRoute role="student"><Payments /></ProtectedRoute>} />
        <Route path="/student/profile" element={<ProtectedRoute role="student"><Profile /></ProtectedRoute>} />

        {/* Payment Result & Transaction Detail Pages */}
        <Route path="/payment/success/:paymentId" element={<ProtectedRoute><PaymentResult mode="success" /></ProtectedRoute>} />
        <Route path="/payment/failure/:paymentId" element={<ProtectedRoute><PaymentResult mode="failure" /></ProtectedRoute>} />
        <Route path="/payment/review/:paymentId" element={<ProtectedRoute><PaymentResult mode="review" /></ProtectedRoute>} />
        <Route path="/payment/transaction/:paymentId" element={<ProtectedRoute><PaymentResult mode="details" /></ProtectedRoute>} />

        {/* Admin Protected Routes */}
        <Route path="/admin/dashboard" element={<ProtectedRoute role="admin"><AdminDashboard /></ProtectedRoute>} />
        <Route path="/admin/add-event" element={<ProtectedRoute role="admin"><AddEvent /></ProtectedRoute>} />
        <Route path="/admin/manage-events" element={<ProtectedRoute role="admin"><ManageEvents /></ProtectedRoute>} />
        <Route path="/admin/qr-scanner" element={<ProtectedRoute role="admin"><QrScanner /></ProtectedRoute>} />
        <Route path="/admin/certificates" element={<ProtectedRoute role="admin"><Certificates /></ProtectedRoute>} />
        <Route path="/admin/feedback" element={<ProtectedRoute role="admin"><FeedbackPage /></ProtectedRoute>} />
        <Route path="/admin/live-scores" element={<ProtectedRoute role="admin"><ManageSportsScores /></ProtectedRoute>} />
        <Route path="/super-admin/colleges" element={<ProtectedRoute role="super_admin"><CollegesPage /></ProtectedRoute>} />
        <Route path="/admin/students" element={<ProtectedRoute role="admin"><StudentDetails /></ProtectedRoute>} />
        <Route path="/admin/registrations" element={<ProtectedRoute role="admin"><EventRegistrations /></ProtectedRoute>} />
        <Route path="/admin/payments" element={<ProtectedRoute role="admin"><Payments /></ProtectedRoute>} />
        <Route path="/admin/notifications" element={<ProtectedRoute role="admin"><Notifications /></ProtectedRoute>} />
        <Route path="/admin/reports" element={<ProtectedRoute role="admin"><Reports /></ProtectedRoute>} />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>

      <ChatbotWidget />

      {toast && (
        <div className={`toast toast-${toast.type}`} onClick={() => setToast(null)}>
          <Info size={17} />
          <span>{toast.message}</span>
          <X size={15} />
        </div>
      )}
    </div>
  );
}
