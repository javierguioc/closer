import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

type Auth = { plugins: { passkey: { rpId: string; origins?: string[] } } & Record<string, unknown> } & Record<string, unknown>
const config = JSON.parse(readFileSync('amplify.jsonc', 'utf8').replace(/^\s*\/\/.*$/gm, '')) as {
  env: Record<'preview' | 'production', { backend: { auth: Auth } }>
  backend: { auth: Auth }
}
type Google = { clientId: string; clientSecret: string }
const googleOf = (auth: Auth) => (auth.socialProviders as { google?: Google } | undefined)?.google
// The local stack has no Google, so running Closer on your computer asks for no Google project.
const without = ({ socialProviders: _, ...auth }: Auth) => ({ ...auth, plugins: { ...auth.plugins, passkey: { ...auth.plugins.passkey, rpId: '', origins: [] } } })

describe('sign-in settings', () => {
  // A block under "env" replaces the whole "auth": a setting changed in one place only would be a
  // sign-in that works here and not on the live app.
  it('are the same on every environment, but for the passkey’s address', () => {
    for (const env of ['preview', 'production'] as const) expect(without(config.env[env].backend.auth)).toEqual(without(config.backend.auth))
  })

  it('offer Google on every deployed environment, with the secret kept out of the repository (UC-47)', () => {
    expect(googleOf(config.backend.auth)).toBeUndefined()
    for (const env of ['preview', 'production'] as const) {
      const google = googleOf(config.env[env].backend.auth)
      expect(google?.clientId).toMatch(/^\d+-[a-z0-9]+\.apps\.googleusercontent\.com$/)
      expect(google?.clientSecret).toBe('${env:GOOGLE_CLIENT_SECRET}')
    }
  })

  it('join Google to an account with the same email only if that email was proven there', () => {
    // `requireLocalEmailVerified` is on unless someone turns it off: whoever signed up first with
    // your email, and never proved it, must not share the account you open with Google.
    for (const auth of [config.backend.auth, config.env.preview.backend.auth, config.env.production.backend.auth]) expect(auth.account).toEqual({ accountLinking: { enabled: true } })
  })

  it('tie a passkey to one address, never to every app on amplify.app', () => {
    for (const env of ['preview', 'production'] as const) {
      const { rpId, origins } = config.env[env].backend.auth.plugins.passkey
      expect(origins).toEqual([`https://${rpId}`])
      expect(rpId).toMatch(/^[a-z0-9-]+\.amplify\.app$/)
    }
  })
})
