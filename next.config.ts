import type { NextConfig } from 'next';
import { env } from './src/env';

function getCustomStorageRemotePattern(): URL | null {
  if (!env.NEXT_PUBLIC_STORAGE_BASE_URL) return null;
  try {
    const parsed = new URL(env.NEXT_PUBLIC_STORAGE_BASE_URL);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    parsed.pathname = `${parsed.pathname.replace(/\/+$/, '')}/**`;
    parsed.search = '';
    parsed.hash = '';
    return parsed;
  } catch {
    return null;
  }
}

const customStoragePattern = getCustomStorageRemotePattern();

const nextConfig: NextConfig = {
  compiler: {
    removeConsole: env.NODE_ENV === 'production' ? { exclude: ['error', 'warn'] } : false,
  },
  experimental: {
    optimizePackageImports: ['lucide-react', 'motion', '@base-ui/react'],
  },
  images: {
    formats: ['image/avif', 'image/webp'],
    remotePatterns: [
      ...(customStoragePattern ? [customStoragePattern] : []),
      {
        protocol: 'https',
        hostname: 'media.buscatunido.cl',
        port: '',
        pathname: '/v1/**',
      },
      {
        protocol: 'https',
        hostname: 'buscatunido.vercel.app',
        port: '',
        pathname: '/**',
      },
    ],
  },
  async rewrites() {
    const apiTarget = env.API_INTERNAL_URL;
    return [
      {
        source: '/api/:path*',
        destination: `${apiTarget}/:path*`,
      },
    ];
  },
  async headers() {
    const isProduction = env.NODE_ENV === 'production';
    const securityHeaders = [
      { key: 'X-Frame-Options', value: 'DENY' },
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      {
        key: 'Permissions-Policy',
        value: 'camera=(), microphone=(), geolocation=(self)',
      },
      ...(isProduction
        ? [
            {
              key: 'Strict-Transport-Security',
              value: 'max-age=63072000; includeSubDomains; preload',
            },
          ]
        : []),
    ];

    return [
      {
        source: '/:path*',
        headers: securityHeaders,
      },
    ];
  },
};

export default nextConfig;
