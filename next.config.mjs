/** @type {import('next').NextConfig} */

// Sent on every response. The app never needs to be framed, so framing is
// refused outright: a wallet and an admin console inside someone else's page
// is a clickjacking target.
const securityHeaders = [
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Content-Security-Policy', value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'" },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
]

const nextConfig = {
  // No `images.remotePatterns`: nothing uses next/image, and a pattern such as
  // *.supabase.co lets anyone push images from their own Supabase project
  // through this app's image optimizer.
  poweredByHeader: false,
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }]
  },
};

export default nextConfig;
