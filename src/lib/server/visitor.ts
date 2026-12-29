// Which visitor is calling, for the demo's cap. `x-forwarded-for` starts with whatever the caller
// wrote there: with a made-up address in it every call counted as somebody new (found 2026-12-29 while
// writing load/). CloudFront writes `cloudfront-viewer-address` itself, over anything that was sent.

/** The address, without its port; an IPv6 one as its /64 network, since one home has all of them. */
export function visitorOf(headers: Headers): string {
  const seen = headers.get('cloudfront-viewer-address')?.trim()
  if (seen) return network(seen.replace(/:\d+$/, ''))
  // Not behind CloudFront: a computer of ours, or the tests.
  return (headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || headers.get('x-real-ip') || 'unknown'
}

function network(address: string): string {
  const ip = address.replace(/^\[|\]$/g, '').toLowerCase()
  if (!ip.includes(':')) return ip
  const [head, tail] = ip.split('::')
  const start = head ? head.split(':') : []
  const end = tail ? tail.split(':') : []
  const groups = tail === undefined ? start : [...start, ...Array<string>(Math.max(0, 8 - start.length - end.length)).fill('0'), ...end]
  return `${groups.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, '')).join(':')}::/64`
}
