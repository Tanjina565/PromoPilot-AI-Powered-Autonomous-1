import api from './api';

export const scheduleService = {
  list: (params = {}) => api.get('/schedules', { params }),
  create: (data) => api.post('/schedules', data),
  approve: (id) => api.patch(`/schedules/${id}/approve`),
  update: (id, data) => api.patch(`/schedules/${id}`, data),
  retry: (id) => api.post(`/schedules/${id}/retry`),
  remove: (id) => api.delete(`/schedules/${id}`),
};
