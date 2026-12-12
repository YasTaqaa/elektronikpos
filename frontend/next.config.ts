import type { NextConfig } from 'next';
import withPWAInit from '@ducanh2912/next-pwa';

const withPWA = withPWAInit({
  dest: 'public',
  cacheOnFrontEndNav: true,
  aggressiveFrontEndNavCaching: true,
  reloadOnOnline: false, // Penting: jangan reload paksa saat online kembali agar background sync berjalan mulus
  disable: process.env.NODE_ENV === 'development',
  workboxOptions: {
    disableDevLogs: true,
    additionalManifestEntries: [
      { url: '/', revision: 'v1' },
      { url: '/pos', revision: 'v1' },
      { url: '/products', revision: 'v1' },
      { url: '/inventory', revision: 'v1' },
      { url: '/sales', revision: 'v1' },
      { url: '/login', revision: 'v1' },
    ],
  },
});

const nextConfig: NextConfig = {
  reactStrictMode: true,
};

export default withPWA(nextConfig);