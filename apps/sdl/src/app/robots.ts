import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: ['/', '/api/og/', '/api/public/'],
      disallow: ['/account', '/admin', '/api/', '/auth/', '/queue', '/review'],
    },
    sitemap: 'https://sdl.clowdertech.com/sitemap.xml',
  };
}
