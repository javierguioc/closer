// Logging by voice with the browser's own speech recognition (Web Speech API): no new service and
// no cost. Chrome, Edge and Safari have it; where it is missing the app shows no microphone.
// The words go into the log box as text, so Closer's usual parser (and the user's review) does the
// rest, exactly as if they had been typed.

/** The recognition language for the app's language: Latin American Spanish, or US English. */
export function speechLang(lang: 'en' | 'es'): string {
  return lang === 'es' ? 'es-CO' : 'en-US'
}

/** What a speech error means to the user. */
export type SpeechProblem = 'blocked' | 'unheard' | 'failed'

export function speechProblem(error: string): SpeechProblem {
  if (error === 'not-allowed' || error === 'service-not-allowed' || error === 'audio-capture') return 'blocked'
  if (error === 'no-speech' || error === 'aborted') return 'unheard'
  return 'failed'
}

/**
 * Joins the results of one recognition session into the text to show: everything heard so far, the
 * final parts and the one still being heard, with a voice-typical trailing period removed.
 */
export function joinTranscript(results: ArrayLike<ArrayLike<{ transcript: string }>>): string {
  let text = ''
  for (let i = 0; i < results.length; i++) text += results[i][0]?.transcript ?? ''
  return text.replace(/\s+/g, ' ').trim().replace(/[.。]$/, '')
}
