import type { NextConfig } from "next";

/**
 * Django (neurofocus-backend) is reached through this same origin, so its
 * HttpOnly session cookie is first-party and no CORS is needed. /api/* is
 * proxied to NEUROFOCUS_API_ORIGIN: locally Django on :8000; on Vercel the
 * backend's public HTTPS address (read at build time). In a self-hosted
 * production a reverse proxy routes /api/ instead; see neurofocus-backend/docs/DEPLOYMENT.md.
 */
const configured = process.env.NEUROFOCUS_API_ORIGIN?.trim().replace(/\/+$/, "");
if (!configured && process.env.VERCEL) {
  // Without it a deployed site would send every API request to 127.0.0.1 and fail.
  throw new Error("NEUROFOCUS_API_ORIGIN is not set: add the backend's https:// address in the Vercel project settings.");
}
const API_ORIGIN = configured || "http://127.0.0.1:8000";
/**
 * Django admin (and its static files) can be reached through this origin too:
 * /admin/ and /static/ are proxied to NEUROFOCUS_ADMIN_ORIGIN (default: the API
 * origin). Useful when the backend host itself is not reachable from some
 * networks: the browser only ever talks to this site. Django must list this
 * site's origin in DJANGO_CSRF_TRUSTED_ORIGINS for the admin login to work.
 */
const ADMIN_ORIGIN = process.env.NEUROFOCUS_ADMIN_ORIGIN?.trim().replace(/\/+$/, "") || API_ORIGIN;

const nextConfig: NextConfig = {
  cacheComponents: true,
  // Django URLs end in "/"; keep them as they are instead of redirecting.
  skipTrailingSlashRedirect: true,
  async rewrites() {
    return [
      { source: "/api/:path*", destination: `${API_ORIGIN}/api/:path*/` },
      // Django admin URLs end in "/"; static file paths do not.
      { source: "/admin", destination: `${ADMIN_ORIGIN}/admin/` },
      { source: "/admin/:path+", destination: `${ADMIN_ORIGIN}/admin/:path+/` },
      { source: "/static/:path*", destination: `${ADMIN_ORIGIN}/static/:path*` },
    ];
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
