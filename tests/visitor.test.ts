import { describe, expect, it } from 'vitest'

import { visitorOf } from '@/lib/server/visitor'

const from = (headers: Record<string, string>) => visitorOf(new Headers(headers))

describe('which visitor is calling', () => {
  it('is the address CloudFront saw, whatever the caller writes', () => {
    for (const made of ['198.51.100.1', '198.51.100.2, 10.0.0.1']) expect(from({ 'cloudfront-viewer-address': '203.0.113.7:7393', 'x-forwarded-for': made, 'x-real-ip': made })).toBe('203.0.113.7')
  })
  it('an IPv6 home is one visitor, however its address is written', () => {
    for (const a of ['2001:db8:0:1::5:443', '2001:0db8:0000:0001:aaaa:bbbb:cccc:dddd:51000', '[2001:db8:0:1::9]:443']) expect(from({ 'cloudfront-viewer-address': a }), a).toBe('2001:db8:0:1::/64')
    expect(from({ 'cloudfront-viewer-address': '2001:db8:0:2::5:443' })).not.toBe('2001:db8:0:1::/64')
  })
  it('falls back to the forwarded address outside CloudFront', () => {
    expect(from({ 'x-forwarded-for': '203.0.113.9, 10.0.0.1' })).toBe('203.0.113.9')
    expect(from({})).toBe('unknown')
  })
})
