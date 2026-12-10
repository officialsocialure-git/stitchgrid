export const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_URL || 'https://stitchgrid-backend.onrender.com/api';

export const GOOGLE_WEB_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || '';
export const GOOGLE_IOS_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID || '';

export const REALTIME_URL = API_BASE_URL.replace(/api\/?$/, '').replace(/\/$/, '');
