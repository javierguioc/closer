import { existsSync } from 'node:fs'

// The video, as data: one entry per scene, in order. `lines` is the narration, one caption per
// line (each line is synthesized on its own, so captions are timed exactly). `kind` says where the
// picture comes from: `card` is a motion-graphics card from scenes/card.html, `app` is the live app
// driven by record.mjs; app scenes sit in a column beside big captions unless `layout: 'full'`,
// and `photo` shows an image beside the app. `chapter` starts a YouTube chapter at that scene. Edit this file, then `npm run video` rebuilds only what changed.
export const SCENES = [
  {
    id: '01-hook',
    chapter: 'Why progress beats tracking',
    kind: 'card',
    lines: [
      'Most money apps show you what you already spent.',
      'But your brain works harder the closer you get to a goal. Psychologists call it the goal-gradient effect.',
      'So Closer shows you how close you are. Every single day.',
    ],
  },
  {
    id: '02-problem',
    chapter: 'Closer, built on AWS',
    kind: 'card',
    lines: [
      'Don’t just track expenses. Get closer.',
      'Built on AWS Amplify and Amazon Bedrock.',
      'And stay to the end: a bug taught it to learn from you.',
    ],
  },
  {
    id: '03-today',
    chapter: 'Demo: today, logging, receipts',
    kind: 'app',
    lines: [
      'This is Alex, saving for a down payment.',
      'Almost a third of the way, more than a hundred dollars closer today, and a daily streak to protect.',
      'Plus a forecast arrival date, with a ninety percent range.',
    ],
  },
  {
    id: '04-log',
    kind: 'app',
    lines: [
      'Log it like you’d say it.',
      'In Spanish, two expenses in one line: Nova Lite on Bedrock splits them and picks the categories.',
      'Add them, and it shows what they did to today’s progress.',
    ],
  },
  {
    id: '05-receipt',
    photo: 'tests/fixtures/receipt.jpg',
    kind: 'app',
    lines: ['Or snap a receipt. Nova reads the total, the store and the category, and nothing is saved until you add it.'],
  },
  {
    id: '06-shortcut',
    kind: 'app',
    lines: ['Then the shortcut simulator: spend a little less each day, and see exactly how much sooner Alex arrives.'],
  },
  {
    id: '07-agent',
    chapter: 'Closer AI, the money agent',
    kind: 'app',
    lines: [
      'Closer AI is a money agent that answers from your own numbers.',
      'Ask it to move two hundred dollars to savings: it proposes, you confirm. Nothing moves until you tap.',
      'They call compound interest the eighth wonder of the world.',
      'Ask where to invest: it starts from Alex’s numbers, explains compounding, and says it isn’t financial advice.',
    ],
  },
  {
    id: '09-wealth',
    kind: 'app',
    lines: ['Every account adds up to one net worth, and Insights shows where the money goes.'],
  },
  {
    id: '08-family',
    chapter: 'Families and startups',
    kind: 'app',
    lines: ['It isn’t only personal: Ana and Leo share one goal and see who spends what.'],
  },
  {
    id: '08-startup',
    kind: 'app',
    lines: [
      'For Nova Labs, a startup, the goal is runway.',
      'Net burn, MRR, LTV to CAC, and an AI that answers like a CFO: it tells you what to cut.',
      'Ten percent off payroll: eighteen months.',
    ],
  },
  {
    id: '10-architecture',
    layout: 'full',
    chapter: 'How it is built on AWS, and shipped',
    kind: 'app',
    lines: [
      'Under the hood, Closer is one serverless app.',
      'AWS Amplify Gen 3 gives it hosting, Postgres, sign-in, and row-level security for every user.',
      'Amazon Bedrock runs Nova Lite for the agent, receipts and categories, and Titan Text Embeddings to learn your corrections: pay per call, no GPUs to run.',
      'The AI sits behind one port, so the model is configuration, not code.',
    ],
  },
  {
    id: '11-speed',
    kind: 'card',
    lines: [
      'And shipping is fast: from a terminal to a global URL in under a minute.',
      'Over two hundred automated tests, and twelve live AI checks against Bedrock.',
    ],
  },
  {
    id: '12-aha',
    chapter: 'The aha moment',
    kind: 'card',
    lines: [
      'Remember that bug?',
      'The first live run read a seventeen-fifty receipt as one thousand seven hundred fifty, and had no idea that doña Rosa is a lunch place.',
      'Measured: point five five similar to the user’s own history, point one five to food.',
      'So now it keeps the cents, and learns from your corrections first. Two fixes, each tested, redeployed in a minute.',
    ],
  },
  {
    id: '13-close',
    chapter: 'Try it',
    kind: 'card',
    lines: [
      'Expense apps tell you where your money went. Closer tells you how close you are.',
      'Try the demo, no sign-up, at closer dot amplify dot app.',
      'Every day, closer. Hashtag AWS Amplify Competition.',
    ],
  },
]

/**
 * Lines Javier says on camera, recorded by him (see PRESENTER.md). When video/presenter/<clip>.mp4
 * (or .mov) exists, that line is his: his voice replaces Polly's, his words are the caption, and his
 * face sits in a round frame on the card while he speaks. While the clip is missing, the scene keeps
 * its own line, voiced by Polly, so the video always builds.
 */
export const PRESENTER = [
  { scene: '02-problem', line: 0, clip: 'intro', say: 'I’m Javier, a software engineer. I wanted to manage my money better. Should I travel, buy an apartment, or invest? I wanted to see how close I really was. So I built Closer.' },
  { scene: '12-aha', line: 0, clip: 'aha', say: 'This was my aha moment. Closer didn’t know that doña Rosa is a lunch place. So I taught it to learn from you.' },
  { scene: '13-close', line: 2, clip: 'close', say: 'Closer isn’t about having more money. It’s about getting closer to what matters most: for you, your family, or your startup. Every day, closer. Hashtag AWS Amplify Competition.' },
]

/** The recorded clip for a scene's line, if Javier has recorded it: { file, say }, else null. */
export function presenterClip(sceneId, line) {
  const p = PRESENTER.find((x) => x.scene === sceneId && x.line === line)
  if (!p) return null
  const dir = new URL('./presenter/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
  const file = ['mp4', 'mov', 'MP4', 'MOV'].map((ext) => `${dir}${p.clip}.${ext}`).find((f) => existsSync(f))
  return file ? { file, say: p.say } : null
}

/** Captions show what was meant, not how the voice had to say it. */
export const CAPTION_FIXES = [
  ['closer dot amplify dot app', 'closer.amplify.app'],
  ['Hashtag AWS Amplify Competition', '#AWSAmplifyCompetition'],
  ['a seventeen-fifty receipt as one thousand seven hundred fifty', 'a $17.50 receipt as $1,750'],
  ['point five five similar', '0.55 similar'],
  ['point one five to food', '0.15 to food'],
  ['two hundred dollars', '$200'],
  ['Over two hundred automated tests', '220 automated tests'],
  ['twelve live AI checks', '12 live AI checks'],
  ['a ninety percent range', 'a 90% range'],
]

// rate: 95 % keeps the narration under 175 words a minute (D2 in RUBRIC.md) without sounding slow.
export const VOICE = { engine: 'generative', voiceId: 'Matthew', region: 'us-east-1', rate: '95%' }
/** The magnifier beside the app column (compose.mjs): where it sits, its size, the frame's glow
 *  margin, and how much it enlarges what the camera looks at. */
export const CALLOUT = { x: 1075, y: 150, width: 760, height: 500, pad: 40, mag: 1.45 }
/** Seconds of silence after each line, and after the last line of a scene. */
export const GAP = 0.2
export const TAIL = 0.3
