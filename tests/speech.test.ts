// Logging by voice (src/lib/speech.ts): the browser's recognition feeds the usual parser.
import { describe, expect, it } from 'vitest'

import { joinTranscript, speechLang, speechProblem } from '@/lib/speech'

const results = (...parts: string[]) => parts.map((transcript) => [{ transcript }])

describe('logging by voice', () => {
  it('listens in Latin American Spanish or US English', () => {
    expect(speechLang('es')).toBe('es-CO')
    expect(speechLang('en')).toBe('en-US')
  })

  it('joins what was heard and drops the trailing period voice typing adds', () => {
    expect(joinTranscript(results('almuerzo 25 mil', ' y uber 12k.'))).toBe('almuerzo 25 mil y uber 12k')
    expect(joinTranscript(results('  lunch 14  and uber 9.50 '))).toBe('lunch 14 and uber 9.50')
    expect(joinTranscript([])).toBe('')
  })

  it('tells a blocked microphone apart from silence', () => {
    expect(speechProblem('not-allowed')).toBe('blocked')
    expect(speechProblem('audio-capture')).toBe('blocked')
    expect(speechProblem('no-speech')).toBe('unheard')
    expect(speechProblem('network')).toBe('failed')
  })
})
