import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@soulbridge/shared'],
  poweredByHeader: false,
};

export default nextConfig;
