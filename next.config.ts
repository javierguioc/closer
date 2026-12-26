import type { NextConfig } from 'next'

import { securityHeaders } from './src/lib/server/headers'

// `local run` and every Amplify Gen 3 deployment set these two for the build; inlining them lets
// browser code create the backend client. Both are safe in a browser: the publishable key only
// grants `anon` or the signed-in user's role, and row level security guards every table.
const nextConfig: NextConfig = {
  devIndicators: false,
  // Tailwind CSS v4 through its Turbopack loader (as create-next-app set it up).
  turbopack: {
    rules: {
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },
  env: {
    AMPLIFY_BACKEND_URL: process.env.AMPLIFY_BACKEND_URL ?? '',
    AMPLIFY_BACKEND_PUBLISHABLE_KEY: process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY ?? '',
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: securityHeaders(process.env.AMPLIFY_BACKEND_URL, process.env.NODE_ENV === 'development'),
      },
      // The browser must always see the newest service worker, never a stored one.
      { source: '/sw.js', headers: [{ key: 'Cache-Control', value: 'no-cache' }] },
    ]
  },
}

export default nextConfig
