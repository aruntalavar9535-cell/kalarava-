import api from './api';

export const advancedService = {
  // QR Attendance
  scanQr: (qrData) => api.post('/attendance/scan', { qrData }).then((r) => r.data),
  getAttendanceReport: (eventId = 'all') =>
    api.get(`/attendance/event/${eventId}`).then((r) => r.data),

  // Certificates
  getMyCertificates: () => api.get('/certificates/mine').then((r) => r.data),
  getAdminCertificates: () => api.get('/certificates/admin').then((r) => r.data),
  generateCertificates: (payload) =>
    api.post('/certificates/generate', payload).then((r) => r.data),
  downloadCertificatePdf: async (certId, filename = 'certificate.pdf') => {
    const res = await api.get(`/certificates/${certId}/download`, { responseType: 'blob' });
    const url = URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  },

  // Multi-College
  getPublicColleges: () => api.get('/colleges/public').then((r) => r.data),
  listColleges: () => api.get('/colleges').then((r) => r.data),
  createCollege: (formData) =>
    api.post('/colleges', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }).then((r) => r.data),
  updateCollege: (id, payload) => api.put(`/colleges/${id}`, payload).then((r) => r.data),
  createCollegeAdmin: (collegeId, payload) =>
    api.post(`/colleges/${collegeId}/admin`, payload).then((r) => r.data),
  listCollegeAdmins: () => api.get('/colleges/admins').then((r) => r.data),

  // AI Chatbot
  askChatbot: (message) => api.post('/chatbot/ask', { message }).then((r) => r.data),

  // Feedback & Ratings
  getEventFeedback: (eventId) => api.get(`/feedback/event/${eventId}`).then((r) => r.data),
  submitFeedback: (eventId, payload) =>
    api.post(`/feedback/event/${eventId}`, payload).then((r) => r.data),
  getMyFeedback: () => api.get('/feedback/mine').then((r) => r.data),
  getAdminFeedback: () => api.get('/feedback/admin').then((r) => r.data),
  moderateFeedback: (id, isApproved) =>
    api.put(`/feedback/${id}/moderate`, { isApproved }).then((r) => r.data),
  deleteFeedback: (id) => api.delete(`/feedback/${id}`).then((r) => r.data),
};
