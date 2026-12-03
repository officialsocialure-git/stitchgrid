export const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_URL || 'https://stitchgrid-backend.onrender.com/api';

export const REALTIME_URL = API_BASE_URL.replace(/api\/?$/, '').replace(/\/$/, '');
