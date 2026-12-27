// Where Closer's own emails bring a person back to: a link that signs them in, or one that lets them
// choose a new password. Both open the landing's address with a mark that says why they came.
//   /?signin=link                 the sign-in link (the backend puts a single-use code beside it)
//   /?reset=1&token=…             the password link; the token works once, for an hour

export type Arrival = { kind: 'link' } | { kind: 'reset'; token: string }

/** What the auth library adds to the address when a sign-in link comes back (token mode). */
const CODE = 'amplifygen3_code'

/** Why this visit started, or null for an ordinary one. */
export function arrivalOf(search: string): Arrival | null {
  const params = new URLSearchParams(search)
  const token = params.get('token')
  if (params.has('reset') && token) return { kind: 'reset', token }
  if (params.get('signin') === 'link' || params.has(CODE)) return { kind: 'link' }
  return null
}

/** The address an email brings the person back to, in the language they asked in. */
export function returnUrl(origin: string, kind: Arrival['kind'], lang: 'en' | 'es'): string {
  return `${origin}/?${kind === 'link' ? 'signin=link' : 'reset=1'}&lang=${lang}`
}

/** The same address without the marks: a reload must not start over, nor a copied link carry a token. */
export function withoutArrival(href: string): string {
  const url = new URL(href)
  for (const name of ['signin', 'reset', 'token']) url.searchParams.delete(name)
  return url.pathname + url.search + url.hash
}
