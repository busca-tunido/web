import type { MetadataRoute } from 'next';
import { env } from '@/env';

export default function robots(): MetadataRoute.Robots {
  const baseUrl = env.NEXT_PUBLIC_APP_URL;
  const cleanBaseUrl = baseUrl.replace(/\/$/, '');

  return {
    rules: {
      userAgent: '*',
      allow: ['/', '/explore', '/map', '/pensions/*', '/cities/*'],
      disallow: ['/api/', '/landlord', '/admin/', '/favorites', '/history', '/account'],
    },
    sitemap: `${cleanBaseUrl}/sitemap.xml`,
  };
}
