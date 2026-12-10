import axios from 'axios';
import API_BASE_URL from '../config';

// Long enough for the API to wake up: the free host sleeps when idle
axios.defaults.timeout = 60000;

const isOwnApi = (url = '') => url.startsWith(`${API_BASE_URL}/`) || url.startsWith('/api/');

const getToken = () => {
  try {
    return localStorage.getItem('token');
  } catch {
    // Storage unavailable (private mode etc.): act as logged out.
    return null;
  }
};

// Attach the logged-in user's JWT to every request made with the default
// axios instance that targets our own API. Requests to other hosts never
// receive the token. Calls that already set Authorization are left alone.
axios.interceptors.request.use((config) => {
  if (!isOwnApi(config.url) || config.headers?.Authorization) return config;

  const token = getToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// The server ends sessions when they expire or the password changes: go back
// to the login page rather than leave every page failing.
axios.interceptors.response.use(undefined, (error) => {
  const token = getToken();
  const sentWith = error.config?.headers?.Authorization;
  if (error.response?.status === 401 && isOwnApi(error.config?.url) && token && sentWith === `Bearer ${token}`) {
    localStorage.removeItem('token');
    window.location.assign('/auth/login');
  }
  return Promise.reject(error);
});
