import api from './api';

export const sportsService = {
  listScores: (params) => api.get('/sports-scores', { params }).then((r) => r.data),
  createMatch: (payload) => api.post('/sports-scores', payload).then((r) => r.data),
  updateScore: (id, payload) => api.put(`/sports-scores/${id}`, payload).then((r) => r.data),
  deleteMatch: (id) => api.delete(`/sports-scores/${id}`).then((r) => r.data),
};
