import type { NextConfig } from "next";

/**
 * Django (neurofocus-backend) is reached through this same origin, so its
 * HttpOnly session cookie is first-party and no CORS is needed. In production a
 * reverse proxy routes /api/ to Django instead; see neurofocus-backend/README.md.
 */
const API_ORIGIN = process.env.NEUROFOCUS_API_ORIGIN ?? "http://127.0.0.1:8000";

const nextConfig: NextConfig = {
  cacheComponents: true,
  // Django URLs end in "/"; keep them as they are instead of redirecting.
  skipTrailingSlashRedirect: true,
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${API_ORIGIN}/api/:path*/` }];
  },
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
