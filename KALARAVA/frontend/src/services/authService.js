import api from './api';

export const authService = {
  registerStudent: (payload) => api.post('/auth/register', payload).then((r) => r.data),
  studentLogin: (payload) => api.post('/auth/student/login', payload).then((r) => r.data),
  adminLogin: (payload) => api.post('/auth/admin/login', payload).then((r) => r.data),
  getMe: () => api.get('/auth/me').then((r) => r.data),
  getProfile: () => api.get('/profile').then((r) => r.data),
  updateProfile: (formData) =>
    api.put('/profile', formData, {
      headers: formData instanceof FormData ? { 'Content-Type': 'multipart/form-data' } : undefined,
    }).then((r) => r.data),
};
