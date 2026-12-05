import axios from 'axios';
import { showToast } from '../components/ToastContainer';

export const API_BASE = import.meta.env.VITE_API_BASE_URL || '';

const api = axios.create({
  baseURL: `${API_BASE}/api`,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('sk_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (res) => {
    const method = (res.config.method || 'get').toLowerCase();
    if (['post', 'put', 'delete'].includes(method)) {
      const msg = res.data?.message || (method === 'delete' ? 'Deleted successfully!' : 'Saved successfully!');
      showToast('success', msg);
    }
    return res;
  },
  (err) => {
    if (err.response?.status === 401 && !window.location.pathname.includes('/login')) {
      localStorage.removeItem('sk_token');
      localStorage.removeItem('sk_user');
    }
    const method = (err.config?.method || 'get').toLowerCase();
    if (['post', 'put', 'delete'].includes(method)) {
      const errMsg = err.response?.data?.error || err.message || 'Action failed. Please try again.';
      showToast('error', errMsg);
    }
    return Promise.reject(err);
  }
);

export default api;
