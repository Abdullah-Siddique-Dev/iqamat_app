// Expo replaces this exact expression at build time, so it cannot be read dynamically.
const url = process.env.EXPO_PUBLIC_API_URL;

export function apiUrl(): string {
  if (!url) throw new Error('EXPO_PUBLIC_API_URL is not set. Copy .env.example to .env.');
  return url.replace(/\/+$/, '');
}
