// axios.js
import axios from 'axios';
import { useAuthStore } from './components/store/auth';

axios.defaults.baseURL = 'http://localhost:8000';
axios.defaults.headers.common['Content-Type'] = 'application/json';
axios.defaults.headers.common['X-Requested-With'] = 'XMLHttpRequest';

let csrfToken = null;

export async function fetchCsrfToken() {
  if (csrfToken) return csrfToken;
  try {
    const response = await axios.get('/api/csrf-token', { withCredentials: true });
    csrfToken = response.data.csrf_token;
    axios.defaults.headers.common['X-XSRF-TOKEN'] = csrfToken;
    return csrfToken;
  } catch (error) {
    console.error('Failed to fetch CSRF token:', error);
  }
}

axios.interceptors.request.use(
  async (config) => {
    const authStore = useAuthStore();
    let token = authStore.accessToken;

    if (token && authStore.checkTokenExpiration()) {
      try {
        token = await authStore.refreshToken();
      } catch (error) {
        authStore.logout();
        throw error;
      }
    }
    if (token) {
      console.log('Sending access token:', token);
      config.headers['Authorization'] = `Bearer ${token}`;
    }
    if (['post', 'put', 'delete'].includes(config.method)) {
      if (!csrfToken) {
        await fetchCsrfToken();
      }
      config.headers['X-CSRF-TOKEN'] = csrfToken;
    }

    return config;
  },
  (error) => Promise.reject(error)
);

export default axios;
