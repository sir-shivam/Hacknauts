import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api';

export const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('reliefloop_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export function extractErrorMessage(err, fallback = 'Operation failed. Please try again.') {
  const apiErr = err?.response?.data?.error;
  if (apiErr?.message) {
    return apiErr.message;
  }
  if (err?.message) {
    return err.message;
  }
  return fallback;
}

export function isConflictError(err) {
  return err?.response?.status === 409;
}

export function withIdempotencyKey() {
  return {
    headers: {
      'Idempotency-Key': crypto.randomUUID()
    }
  };
}
