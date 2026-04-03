import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: false,
  transpilePackages: ['three'],
  experimental: {
    https: true,
  },
};

export default nextConfig;
