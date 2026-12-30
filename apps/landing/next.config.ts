import type { NextConfig } from 'next';

// Site estático: o build gera a pasta out/, que o Coolify serve sem servidor Node.
const nextConfig: NextConfig = {
  output: 'export',
  images: { unoptimized: true },
};

export default nextConfig;
