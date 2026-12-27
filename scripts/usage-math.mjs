// The sums behind scripts/usage.mjs, apart so the tests can run them (tests/usage.test.ts).

/** What an active person does in a month, for the cost per person. Said out loud in every report. */
export const HABIT = { parse: 60, agent: 30, receipt: 4, idea: 4 }

/** One log event → the AI call it tells, or null. The line comes alone or inside the host's `message`. */
export function readCall(raw) {
  let line = raw
  for (let i = 0; i < 3; i++) {
    if (typeof line === 'string') {
      try {
        line = JSON.parse(line)
      } catch {
        return null
      }
    }
    if (!line || typeof line !== 'object') return null
    if (line.event === 'ai_call') return line
    line = line.message
  }
  return null
}

/** The value that `share` of the calls stay under (nearest rank). */
export function percentile(values, share) {
  if (!values.length) return null
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.max(0, Math.ceil(share * sorted.length) - 1)]
}

export function summary(calls) {
  /** @type {Record<string, { calls: number, model: number, app: number, rules: number, refused: number, failed: number, p50: number | null, p95: number | null, tokensIn: number | null, tokensOut: number | null, usd: number | null }>} */
  const routes = {}
  for (const route of [...new Set(calls.map((c) => c.route))].sort()) {
    const all = calls.filter((c) => c.route === route)
    const priced = all.filter((c) => c.usd !== null && c.usd > 0)
    const asked = all.filter((c) => c.by !== 'none')
    routes[route] = {
      calls: all.length,
      model: all.filter((c) => c.by === 'model').length,
      app: all.filter((c) => c.by === 'app').length,
      rules: all.filter((c) => c.by === 'rules').length,
      refused: all.filter((c) => c.status === 401 || c.status === 429).length,
      failed: all.filter((c) => c.status >= 500).length,
      p50: percentile(asked.map((c) => c.ms), 0.5),
      p95: percentile(asked.map((c) => c.ms), 0.95),
      tokensIn: mean(priced.map((c) => c.tokensIn)),
      tokensOut: mean(priced.map((c) => c.tokensOut)),
      // Averaged over the calls that reached a model: what the next one will cost.
      usd: mean(priced.map((c) => c.usd)),
    }
  }
  const why = {}
  for (const c of calls) if (c.why) why[c.why] = (why[c.why] ?? 0) + 1
  return { calls: calls.length, usd: calls.reduce((n, c) => n + (c.usd ?? 0), 0), unpriced: calls.filter((c) => c.usd === null).length, why, routes }
}

/** Dollars of AI per active person a month, from measured averages. Null while a route has no data. */
export function perPerson(routes, habit = HABIT) {
  let total = 0
  for (const [route, times] of Object.entries(habit)) {
    const usd = routes[route]?.usd
    if (usd == null) return null
    total += usd * times
  }
  return total
}

/** What a month's allowance looks like at this pace: used so far, and where the whole month ends. */
export function pace(used, now = new Date()) {
  const start = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)
  const end = Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)
  return used / ((now.getTime() - start) / (end - start))
}

function mean(xs) {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null
}
