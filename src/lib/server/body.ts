// Reading what the browser sends, defensively: it is untrusted input.
import 'server-only'

import type { Example } from '@/lib/ai/port'
import { CATEGORIES, type Category } from '@/lib/types'

export async function readBody(request: Request): Promise<Record<string, unknown>> {
  try {
    const body: unknown = await request.json()
    return body && typeof body === 'object' ? (body as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}

export function langOf(body: Record<string, unknown>): 'en' | 'es' {
  return body.lang === 'es' ? 'es' : 'en'
}

export function examplesOf(body: Record<string, unknown>): Example[] {
  if (!Array.isArray(body.examples)) return []
  const valid = new Set<string>(CATEGORIES)
  return body.examples
    .filter((x): x is { note: unknown; category: unknown } => typeof x === 'object' && x !== null)
    .filter((x) => typeof x.note === 'string' && valid.has(String(x.category)))
    .slice(0, 60)
    .map((x) => ({ note: String(x.note).slice(0, 80), category: x.category as Category }))
}
