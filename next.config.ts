import type { NextConfig } from 'next';
import { env } from './src/env';

function getCustomStorageRemotePattern(): { protocol: 'https' | 'http'; hostname: string } | null {
  if (!env.NEXT_PUBLIC_STORAGE_BASE_URL) return null;
  try {
    const parsed = new URL(env.NEXT_PUBLIC_STORAGE_BASE_URL);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    return {
      protocol: parsed.protocol === 'http:' ? 'http' : 'https',
      hostname: parsed.hostname,
    };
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
      {
        protocol: 'https',
        hostname: '*.r2.dev',
      },
      {
        protocol: 'https',
        hostname: '*.r2.cloudflarestorage.com',
      },
      {
        protocol: 'https',
        hostname: '*.backblazeb2.com',
      },
      ...(customStoragePattern ? [customStoragePattern] : []),
      {
        protocol: 'https',
        hostname: '*.storage.c-2.us-east-2.aws.neon.tech',
      },
      {
        protocol: 'https',
        hostname: '*.neon.tech',
      },
      {
        protocol: 'https',
        hostname: 'buscatunido.vercel.app',
      },
      {
        protocol: 'https',
        hostname: 'buscatunido-api.onrender.com',
      },
      {
        protocol: 'https',
        hostname: '*.vercel.app',
      },
      {
        protocol: 'https',
        hostname: '*.onrender.com',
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
