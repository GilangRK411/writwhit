// axios.js
import axios from 'axios';
import Cookies from 'js-cookie';

axios.defaults.baseURL = 'http://localhost:8000';
axios.defaults.headers.common['Content-Type'] = 'application/json';
axios.defaults.withCredentials = true;

let csrfToken = null;

export async function fetchCsrfToken() {
  try {
    const response = await axios.get('/api/csrf-token', { withCredentials: true });
    csrfToken = response.data.csrf_token;
    axios.defaults.headers.common['X-CSRF-TOKEN'] = csrfToken;
  } catch (error) {
    console.error('Failed to fetch CSRF token:', error);
  }
}

axios.interceptors.request.use(
  async (config) => {
    // Set Authorization header setiap request
    const accessToken = Cookies.get('access_token');
    if (accessToken) {
      config.headers['Authorization'] = 'Bearer ' + accessToken;
    } else {
      delete config.headers['Authorization'];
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
