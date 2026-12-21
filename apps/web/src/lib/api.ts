import axios from 'axios';

const baseURL = import.meta.env.VITE_API_URL || '/api';

export const api = axios.create({
  baseURL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 15000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('hrnest_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401 && window.location.pathname !== '/login') {
      localStorage.removeItem('hrnest_token');
      window.dispatchEvent(new Event('hrnest:unauthorized'));
    }
    return Promise.reject(error);
  }
);

export function getApiErrorMessage(err: unknown, fallback = 'Something went wrong'): string {
  if (axios.isAxiosError(err)) {
    if (!err.response) {
      return 'Cannot reach HRNest API server. Make sure the backend is running.';
    }
    const data = err.response.data as { error?: string; details?: Record<string, string[]> };
    if (data?.details) {
      const firstField = Object.values(data.details).flat()[0];
      if (firstField) return firstField;
    }
    if (data?.error) return data.error;
  }
  if (err instanceof Error) return err.message;
  return fallback;
}
