import axios from 'axios';
import { showToast } from '../components/ToastContainer';

export const API_BASE = import.meta.env.VITE_API_BASE_URL || '';

export function isAdminPath() {
  return window.location.pathname.startsWith('/admin');
}

export function getActiveToken() {
  return localStorage.getItem(isAdminPath() ? 'sk_admin_token' : 'sk_user_token');
}

const api = axios.create({
  baseURL: `${API_BASE}/api`,
  timeout: 30000,
});

api.interceptors.request.use((config) => {
  const token = getActiveToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (res) => {
    const method = (res.config.method || 'get').toLowerCase();
    const url = String(res.config.url || '');
    if (['post', 'put', 'delete'].includes(method) && !url.includes('/progress')) {
      const msg = res.data?.message || (method === 'delete' ? 'Deleted successfully!' : 'Saved successfully!');
      showToast('success', msg);
    }
    return res;
  },
  (err) => {
    if (err.response?.status === 401 && !window.location.pathname.includes('/login')) {
      if (isAdminPath()) {
        localStorage.removeItem('sk_admin_token');
        localStorage.removeItem('sk_admin_user');
      } else {
        localStorage.removeItem('sk_user_token');
        localStorage.removeItem('sk_user_profile');
      }
    }
    const method = (err.config?.method || 'get').toLowerCase();
    const url = String(err.config?.url || '');
    if (['post', 'put', 'delete'].includes(method) && !url.includes('/progress')) {
      const errMsg = err.response?.data?.error || err.message || 'Action failed. Please try again.';
      showToast('error', errMsg);
    }
    return Promise.reject(err);
  }
);

export default api;
