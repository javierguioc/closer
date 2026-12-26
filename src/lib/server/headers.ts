// The headers every response carries. The browser enforces them, so a wrong one breaks a feature
// without an error in our code: `microphone=()` kept voice logging silent on the live app until a
// check asked the browser itself. `tests/headers.test.ts` ties each permission to what uses it.

/** The page may load and call only its own origin and the Amplify backend; nothing may frame it. */
function contentSecurityPolicy(backendUrl: string | undefined, dev: boolean): string {
  const backend = backendUrl ? ` ${new URL(backendUrl).origin}` : ''
  return [
    `default-src 'self'`,
    // Next.js inlines its hydration data and we inline the theme script. The landing is prerendered,
    // so there is no request to mint a nonce for; no outside script can load either way.
    `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ''}`,
    `style-src 'self' 'unsafe-inline'`,
    `img-src 'self' data: blob:`,
    `font-src 'self'`,
    `connect-src 'self'${backend}${dev ? ' ws:' : ''}`,
    // The service worker (public/sw.js); the confetti draws in a worker made from a blob.
    `worker-src 'self' blob:`,
    `object-src 'none'`,
    `base-uri 'self'`,
    `form-action 'self'`,
    `frame-ancestors 'none'`,
  ].join('; ')
}

export function securityHeaders(backendUrl?: string, dev = false): { key: string; value: string }[] {
  return [
    { key: 'Content-Security-Policy', value: contentSecurityPolicy(backendUrl, dev) },
    { key: 'X-Frame-Options', value: 'DENY' },
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
    // Camera: receipt photos. Microphone: logging by voice.
    { key: 'Permissions-Policy', value: 'camera=(self), microphone=(self), geolocation=()' },
  ]
}
