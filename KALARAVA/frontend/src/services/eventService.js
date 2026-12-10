import api from './api';

export const eventService = {
  getMeta: () => api.get('/events/meta/options').then((r) => r.data),
  listEvents: (params) => api.get('/events', { params }).then((r) => r.data),
  getEvent: (id) => api.get(`/events/${id}`).then((r) => r.data),
  createEvent: (formData) =>
    api.post('/events', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }).then((r) => r.data),
  updateEvent: (id, formData) =>
    api.put(`/events/${id}`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }).then((r) => r.data),
  deleteEvent: (id) => api.delete(`/events/${id}`).then((r) => r.data),
  joinEvent: (eventId, payload) =>
    payload instanceof FormData
      ? api
          .post(`/registrations/${eventId}`, payload, {
            headers: { 'Content-Type': 'multipart/form-data' },
          })
          .then((r) => r.data)
      : api.post(`/registrations/${eventId}`, payload).then((r) => r.data),
  getMyEvents: () => api.get('/registrations/my-events').then((r) => r.data),
  updateRegistrationTeam: (id, formData) =>
    api
      .put(`/registrations/${id}/team`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      .then((r) => r.data),
  getEventRegistrations: (eventId = 'all') =>
    api.get(`/registrations/event/${eventId}`).then((r) => r.data),
  updateRegistrationStatus: (id, payload) =>
    api.put(`/registrations/${id}/status`, payload).then((r) => r.data),
  getFeedback: (eventId) => api.get(`/events/${eventId}/feedback`).then((r) => r.data),
  submitFeedback: (eventId, payload) =>
    api.post(`/events/${eventId}/feedback`, payload).then((r) => r.data),
};
