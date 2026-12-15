// The real thing: CloudStore against a running Amplify backend (the local stack from
// `npm run local`, or a preview with AMPLIFY_BACKEND_URL / AMPLIFY_BACKEND_PUBLISHABLE_KEY).
// Opt-in, so CI and `npm test` skip it:  CLOSER_BACKEND_TEST=1 npx vitest run tests/cloud.integration.test.ts
// It signs up a throwaway user, saves a goal, accounts, a transfer, a labeled expense and a value
// update, reads them back, checks the balances, and cleans up its rows.
import { randomBytes } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'

import { createClient } from '@aws-amplifygen3/backend-client-js'
import { describe, expect, it } from 'vitest'

import { netWorth } from '@/lib/accounts'
import { CloudStore } from '@/lib/store'

const enabled = process.env.CLOSER_BACKEND_TEST === '1'

function endpoint(): { url: string; key: string } {
  if (process.env.AMPLIFY_BACKEND_URL && process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY) {
    return { url: process.env.AMPLIFY_BACKEND_URL, key: process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY }
  }
  if (!existsSync('amplify.local.json')) throw new Error('No backend: run `npm run local` first.')
  const state = JSON.parse(readFileSync('amplify.local.json', 'utf8')) as { local?: { endpoint?: string }; endpoint?: string }
  return { url: state.local?.endpoint ?? state.endpoint ?? '', key: 'hpk_v1.local' }
}

describe.runIf(enabled)('CloudStore on a real backend', () => {
  it('round-trips accounts, a transfer, labels and a value update', async () => {
    const { url, key } = endpoint()
    const db = createClient(url, key)
    const email = `check-cloud-${Date.now()}@example.com`
    const password = randomBytes(18).toString('base64url')
    for (const r of [await db.auth.signUp.email({ email, password, name: 'cloud check' }), await db.auth.signIn.email({ email, password })]) {
      if (r.error) throw new Error(`${r.error.code ?? ''} ${r.error.message}`)
    }
    console.log('test user:', email)
    const store = new CloudStore(db as unknown as ConstructorParameters<typeof CloudStore>[0])
    const day = new Date().toISOString().slice(0, 10)

    const goal = await store.saveGoal({
      id: '', kind: 'home', title: 'Cloud check', target: 10_000, currency: 'USD', startingAmount: 1_000,
      monthlyIncome: 3_000, savingsRate: 0.3, startDate: day, pledgeRate: 0.02,
    })
    const bank = await store.saveAccount({ id: '', name: 'Checking', kind: 'checking', openingBalance: 1_000 })
    const card = await store.saveAccount({ id: '', name: 'Card', kind: 'credit', openingBalance: -200 })
    const coins = await store.saveAccount({ id: '', name: 'Bitcoin', kind: 'crypto', openingBalance: 500 })
    await store.addEntries([
      { date: day, kind: 'expense', amount: 14, category: 'food', note: 'lunch', source: 'text', accountId: card.id, tags: ['work'] },
      { date: day, kind: 'transfer', amount: 100, category: 'transfer', note: 'Card payment', source: 'manual', accountId: bank.id, toAccountId: card.id },
      { date: day, kind: 'adjustment', amount: -80, category: 'adjustment', note: 'Market move', source: 'manual', accountId: coins.id },
    ])

    const s = await store.load()
    try {
      expect(s.goal?.title).toBe('Cloud check')
      expect(s.accounts.map((a) => a.name)).toEqual(['Checking', 'Card', 'Bitcoin'])
      expect(s.entries.find((e) => e.kind === 'expense')).toMatchObject({ accountId: card.id, tags: ['work'] })
      expect(s.entries.find((e) => e.kind === 'transfer')).toMatchObject({ accountId: bank.id, toAccountId: card.id })
      expect(s.entries.find((e) => e.kind === 'adjustment')?.amount).toBe(-80)
      const w = netWorth(s.accounts, s.entries)
      expect(w.accounts.map((r) => r.balance)).toEqual([900, -114, 420])
      expect(w.net).toBe(900 - 114 + 420)

      // A startup goal keeps its mode and profile; a business category is accepted.
      const profile = { customers: 12, newCustomers: 3, churn: 0.04, capTable: [{ holder: 'Founder', kind: 'founder' as const, pct: 90 }] }
      await store.saveGoal({ ...(s.goal as NonNullable<typeof s.goal>), mode: 'startup', kind: 'runway', target: 18, startup: profile })
      await store.addEntries([{ date: day, kind: 'expense', amount: 300, category: 'software', note: 'aws', source: 'text', accountId: bank.id }])
      const st = await store.load()
      expect(st.goal).toMatchObject({ mode: 'startup', kind: 'runway', startup: profile })
      expect(st.entries.some((e) => e.category === 'software')).toBe(true)

      // Deleting an account keeps its entries, unlinked.
      await store.deleteAccount(coins.id)
      const after = await store.load()
      expect(after.accounts).toHaveLength(2)
      expect(after.entries.find((e) => e.kind === 'adjustment')?.accountId).toBeUndefined()
    } finally {
      for (const e of (await store.load()).entries) await store.deleteEntry(e.id)
      for (const a of (await store.load()).accounts) await store.deleteAccount(a.id)
      await db.from('goals').delete().eq('id', goal.id)
    }
    // A real network round trip on a busy machine takes seconds, not milliseconds.
  }, 60_000)
})
