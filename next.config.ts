import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ['three'],
  async headers() {
    return [
      {
        // Apply COOP + COEP to all routes.
        // Required for SharedArrayBuffer used by the 8th Wall WASM engine binary.
        source: '/(.*)',
        headers: [
          { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
          { key: 'Cross-Origin-Embedder-Policy', value: 'require-corp' },
        ],
      },
    ]
  },
};

export default nextConfig;
