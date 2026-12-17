import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  output: 'standalone',
  transpilePackages: ['@arab-gd/shared'],
  serverExternalPackages: ['takumi-js', '@takumi-rs/core', '@takumi-rs/image-response'],
  outputFileTracingIncludes: {
    '/api/og/*': [
      './public/list_icon.png',
      './node_modules/@fontsource/lexend-deca/files/lexend-deca-latin-700-normal.woff2',
      './node_modules/@fontsource/noto-sans-arabic/files/noto-sans-arabic-arabic-700-normal.woff2',
    ],
  },
  experimental: {
    staleTimes: {
      dynamic: 30,
      static: 180,
    },
  },
};

export default nextConfig;
