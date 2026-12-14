// Which AI answers, chosen by configuration. `AI_PROVIDER=bedrock` on AWS; `local` (the default
// when no AWS region is configured) for tests and offline development.
import 'server-only'

import { BedrockAi } from './bedrock'
import { LocalAi } from './local'
import type { AiPort } from './port'

let ai: AiPort | undefined
const fallback = new LocalAi()

export function getAi(): AiPort {
  if (!ai) {
    const wanted = process.env.AI_PROVIDER ?? (process.env.BEDROCK_REGION || process.env.AWS_REGION ? 'bedrock' : 'local')
    ai = wanted === 'bedrock' ? new BedrockAi() : fallback
  }
  return ai
}

/** The rules-only reader, for when the model fails: the user still gets an answer. */
export function getFallbackAi(): AiPort {
  return fallback
}
