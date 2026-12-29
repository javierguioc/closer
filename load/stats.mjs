// The sums of a load test, apart from the traffic, so they are tested (tests/load.test.ts).

/** What a run must meet. Written before the first run, and never loosened to make one pass. */
export const GOALS = { page: 2500, file: 1000, ai: 6000, errors: 0.01 }

/** The value that `p` of the sample does not exceed (nearest rank): percentile([…], 0.95). */
export function percentile(values, p) {
  if (!values.length) return null
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.max(0, Math.ceil(p * sorted.length) - 1)]
}

/** One line per kind of request: how many, how many failed, and how long they took. Failures count in the times too. */
export function summary(calls) {
  const kinds = {}
  for (const c of calls) (kinds[c.kind] ??= []).push(c)
  return Object.fromEntries(
    Object.entries(kinds).map(([kind, all]) => {
      const ms = all.map((c) => c.ms)
      return [kind, { count: all.length, failed: all.filter((c) => !c.ok).length, p50: percentile(ms, 0.5), p95: percentile(ms, 0.95), max: Math.max(...ms) }]
    }),
  )
}

/** What fell short of the goals, in words; an empty list is a pass. */
export function shortfalls(calls, goals = GOALS) {
  if (!calls.length) return ['nothing was measured']
  const wrong = []
  const failed = calls.filter((c) => !c.ok).length
  if (failed / calls.length > goals.errors) wrong.push(`${failed} of ${calls.length} requests failed (at most ${goals.errors * 100} %)`)
  for (const [kind, s] of Object.entries(summary(calls))) if (goals[kind] && s.p95 > goals[kind]) wrong.push(`${kind}: p95 ${Math.round(s.p95)} ms (at most ${goals[kind]} ms)`)
  return wrong
}

/** How many of the calls that arrived together were let in, and whether that is exactly the cap. */
export function stampede(statuses, cap) {
  const admitted = statuses.filter((s) => s === 200).length
  const refused = statuses.filter((s) => s === 429).length
  return { admitted, refused, other: statuses.length - admitted - refused, ok: admitted === cap && admitted + refused === statuses.length }
}
