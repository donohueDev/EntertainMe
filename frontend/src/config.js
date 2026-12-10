// API configuration
const API_BASE_URL =
  process.env.NODE_ENV === 'development'
    ? 'http://localhost:5001'
    : 'https://entertainment-reviews-api.onrender.com';

// Mirrors the review limit in backend/src/validation/schemas.ts
export const MAX_REVIEW_LENGTH = 5000;

export default API_BASE_URL; 