import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

type Auth = { plugins: { passkey: { rpId: string; origins?: string[] } } & Record<string, unknown> } & Record<string, unknown>
const config = JSON.parse(readFileSync('amplify.jsonc', 'utf8').replace(/^\s*\/\/.*$/gm, '')) as {
  env: Record<'preview' | 'production', { backend: { auth: Auth } }>
  backend: { auth: Auth }
}
const without = (auth: Auth) => ({ ...auth, plugins: { ...auth.plugins, passkey: { ...auth.plugins.passkey, rpId: '', origins: [] } } })

describe('sign-in settings', () => {
  // A block under "env" replaces the whole "auth": a setting changed in one place only would be a
  // sign-in that works here and not on the live app.
  it('are the same on every environment, but for the passkey’s address', () => {
    for (const env of ['preview', 'production'] as const) expect(without(config.env[env].backend.auth)).toEqual(without(config.backend.auth))
  })

  it('tie a passkey to one address, never to every app on amplify.app', () => {
    for (const env of ['preview', 'production'] as const) {
      const { rpId, origins } = config.env[env].backend.auth.plugins.passkey
      expect(origins).toEqual([`https://${rpId}`])
      expect(rpId).toMatch(/^[a-z0-9-]+\.amplify\.app$/)
    }
  })
})
