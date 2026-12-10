import axios from 'axios';
import API_BASE_URL from '../config';

// Create an axios instance with default config
const axiosInstance = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000, // 15 seconds
  headers: {
    'Content-Type': 'application/json',
  },
});

// Add a request interceptor
axiosInstance.interceptors.request.use(
  (config) => {
    // Get the token from localStorage if it exists
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Add a response interceptor
axiosInstance.interceptors.response.use(
  (response) => {
    return response;
  },
  (error) => {
    if (error.code === 'ECONNABORTED' && error.message.includes('timeout')) {
      // Handle timeout error
      console.error('Request timed out');
      return Promise.reject({
        status: 408,
        message: 'Request timed out. Please try again.'
      });
    }
    
    if (error.response) {
      // The request was made and the server responded with a status code
      // that falls out of the range of 2xx
      // Expose the body's fields directly (error.message) and keep the standard
      // axios shape (error.response.data); pages rely on both.
      const { data, status } = error.response;
      return Promise.reject({
        message: 'Something went wrong. Please try again.',
        ...(data && typeof data === 'object' ? data : {}),
        status,
        response: error.response
      });
    } else if (error.request) {
      // The request was made but no response was received
      console.error('No response received:', error.request);
      return Promise.reject({
        status: 503,
        message: 'Unable to connect to server. Please try again later.'
      });
    } else {
      // Something happened in setting up the request that triggered an Error
      console.error('Error setting up request:', error.message);
      return Promise.reject({
        status: 500,
        message: 'An unexpected error occurred. Please try again.'
      });
    }
  }
);

export default axiosInstance;
