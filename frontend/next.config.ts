import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: "http://127.0.0.1:8000/:path*",
      },
      {
        source: "/uploaded-files/:path*",
        destination: "http://127.0.0.1:8000/uploaded-files/:path*",
      },
    ];
  },
  skipTrailingSlashRedirect: true,
  reactStrictMode: false,
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "**" },
    ],
    minimumCacheTTL: 3600,
  },
  compiler: {
    removeConsole: process.env.NODE_ENV === "production" ? { exclude: ["error", "warn"] } : false,
  },
  // Enable gzip compression
  compress: true,
  // Reduce powered-by header
  poweredByHeader: false,
  // Optimize production builds
  productionBrowserSourceMaps: false,
  // Speed up page loads
  experimental: {
    optimizeCss: false,
  },
};

export default nextConfig;
