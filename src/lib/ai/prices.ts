// Amazon Bedrock's list prices, in dollars per million tokens (aws.amazon.com/bedrock/pricing, December
// 2026). A model that is not here is logged with its tokens and no price, never with a guess.
import type { Spend } from './meter'

const PER_MILLION: Record<string, { in: number; out: number }> = {
  'amazon.nova-lite-v1:0': { in: 0.06, out: 0.24 },
  'amazon.titan-embed-text-v2:0': { in: 0.02, out: 0 },
}

/** What these calls cost, or null when one of the models has no known price. */
export function dollars(bill: Spend[]): number | null {
  let total = 0
  for (const s of bill) {
    // «us.» and the like only say which regions may answer.
    const price = PER_MILLION[s.model.replace(/^(us|eu|apac|global)\./, '')]
    if (!price) return null
    total += (s.in * price.in + s.out * price.out) / 1e6
  }
  return Number(total.toFixed(8))
}
