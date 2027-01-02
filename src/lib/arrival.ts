// Where a person comes back from: one of Closer's emails (a link that signs them in, or one that lets
// them choose a new password) or Google's page. All open the landing's address with a mark that says why.
//   /?signin=link                 the sign-in link (the backend puts a single-use code beside it)
//   /?reset=1&token=…             the password link; the token works once, for an hour
//   /?signin=google               Google's page; with &error=… when it signed nobody in

/** closed: they left Google's page. taken: that email has an account whose email nobody proved yet. */
export type GoogleProblem = 'closed' | 'taken' | 'failed'
export type Arrival = { kind: 'link' } | { kind: 'reset'; token: string } | { kind: 'google'; problem: GoogleProblem }

/** What the auth library adds to the address when a sign-in comes back (token mode). */
const CODE = 'amplifygen3_code'
const RESUME = 'amplifygen3_resume'
const PROBLEMS = new Map<string, GoogleProblem>([['access_denied', 'closed'], ['account_not_linked', 'taken']])

/** Why this visit started, or null for an ordinary one. */
export function arrivalOf(search: string): Arrival | null {
  const params = new URLSearchParams(search)
  const token = params.get('token')
  if (params.has('reset') && token) return { kind: 'reset', token }
  if (params.get('signin') === 'google' || params.has(RESUME)) return { kind: 'google', problem: PROBLEMS.get(params.get('error') ?? '') ?? 'failed' }
  if (params.get('signin') === 'link' || params.has(CODE)) return { kind: 'link' }
  return null
}

/** The address an email or Google brings the person back to, in the language they asked in. */
export function returnUrl(origin: string, kind: Arrival['kind'], lang: 'en' | 'es'): string {
  return `${origin}/?${kind === 'reset' ? 'reset=1' : `signin=${kind}`}&lang=${lang}`
}

/** The same address without the marks: a reload must not start over, nor a copied link carry a token. */
export function withoutArrival(href: string): string {
  const url = new URL(href)
  for (const name of ['signin', 'reset', 'token', 'error', 'error_description']) url.searchParams.delete(name)
  return url.pathname + url.search + url.hash
}
