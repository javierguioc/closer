// What a request spends on models. The adapter says it here; whoever opened the meter reads it. Outside
// a meter (tests, scripts) saying it does nothing.
import { AsyncLocalStorage } from 'node:async_hooks'

export type Spend = { model: string; in: number; out: number }

const open = new AsyncLocalStorage<Spend[]>()

export function metered<T>(bill: Spend[], work: () => Promise<T>): Promise<T> {
  return open.run(bill, work)
}

export function spend(model: string | { modelId: string }, tokensIn: number | undefined, tokensOut = 0): void {
  open.getStore()?.push({ model: typeof model === 'string' ? model : model.modelId, in: tokensIn ?? 0, out: tokensOut })
}
