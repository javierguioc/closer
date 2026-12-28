import { describe, expect, it } from 'vitest'

import { release } from '../scripts/release-steps.mjs'

/** A pretend Amplify: «old» is live; `bad` are the addresses whose checks fail. */
function amplify({ bad = [], broken = false, edited = false }: { bad?: string[]; broken?: boolean; edited?: boolean } = {}) {
  let looks = 0
  const seen = ['old']
  return {
    seen,
    steps: {
      publicUrl: 'public',
      serving: async () => 'old',
      rehearse: async () => 'preview',
      fingerprint: () => (edited ? String(looks++) : 'same'),
      check: async (url: string) => {
        if (broken) throw new Error('Chrome did not start')
        return !bad.includes(url)
      },
      publish: async () => void seen.push('new'),
      goBack: async (id: string) => void seen.push(id),
      say: () => {},
    },
  }
}

describe('a release', () => {
  it('reaches the public only after it passed on the preview', async () => {
    const { steps, seen } = amplify()
    expect(await release(steps)).toBe('live')
    expect(seen).toEqual(['old', 'new'])
  })

  it.each([
    ['it fails on the preview', { bad: ['preview'] }],
    ['the check could not run', { broken: true }],
    ['someone edits the files meanwhile', { edited: true }],
  ])('the public never sees a version when %s', async (_, how) => {
    const { steps, seen } = amplify(how)
    expect(await release(steps)).toBe('held')
    expect(seen).toEqual(['old'])
  })

  it('brings the version before back if the public address fails', async () => {
    const { steps, seen } = amplify({ bad: ['public'] })
    expect(await release(steps)).toBe('returned')
    expect(seen).toEqual(['old', 'new', 'old'])
  })
})
