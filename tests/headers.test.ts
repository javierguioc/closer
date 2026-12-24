import { describe, expect, it } from 'vitest'

import { securityHeaders } from '@/lib/server/headers'

const header = (key: string, ...args: Parameters<typeof securityHeaders>) => securityHeaders(...args).find((h) => h.key === key)?.value ?? ''

describe('security headers', () => {
  it('allows what the app uses: the microphone for voice, the camera for receipts', () => {
    const policy = header('Permissions-Policy')
    expect(policy).toContain('microphone=(self)')
    expect(policy).toContain('camera=(self)')
    expect(policy).toContain('geolocation=()')
  })

  it('lets the page call its own origin and the backend, and nothing else', () => {
    const csp = header('Content-Security-Policy', 'https://abc.backend.example/rest/v1')
    expect(csp).toContain("connect-src 'self' https://abc.backend.example;")
    expect(csp).toContain("frame-ancestors 'none'")
    expect(csp).toContain("object-src 'none'")
    expect(csp).not.toContain('*')
  })

  it('works in a build without a backend, and keeps eval out of production', () => {
    expect(header('Content-Security-Policy')).toContain("connect-src 'self';")
    expect(header('Content-Security-Policy')).not.toContain('unsafe-eval')
    expect(header('Content-Security-Policy', undefined, true)).toContain('unsafe-eval')
  })
})
