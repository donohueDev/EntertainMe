import axios from 'axios';
import API_BASE_URL from '../config';

// Attach the logged-in user's JWT to every request made with the default
// axios instance that targets our own API. Requests to other hosts never
// receive the token. Calls that already set Authorization are left alone.
axios.interceptors.request.use((config) => {
  const url = config.url || '';
  const isOwnApi = url.startsWith(API_BASE_URL) || url.startsWith('/api/');
  if (!isOwnApi || config.headers?.Authorization) return config;

  let token = null;
  try {
    token = localStorage.getItem('token');
  } catch {
    // Storage unavailable (private mode etc.): send the request unauthenticated.
  }
  if (token) {
    config.headers = { ...config.headers, Authorization: `Bearer ${token}` };
  }
  return config;
});
