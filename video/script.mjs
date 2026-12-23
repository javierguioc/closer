import { existsSync } from 'node:fs'

// The video, as data: one entry per scene, in order. `lines` is the narration, one caption per
// line (each line is synthesized on its own, so captions are timed exactly). `kind` says where the
// picture comes from: `card` is a motion-graphics card from scenes/card.html, `app` is the live app
// driven by record.mjs; app scenes sit in a column beside big captions unless `layout: 'full'`,
// and `photo` shows an image beside the app; `camera` is Javier on camera, a finished clip made by
// camera.py from his own recordings (its lines come with it), and `own` a line in his voice. `chapter` starts a YouTube chapter at that scene. Edit this file, then `npm run video` rebuilds only what changed.
const ALL = [
  { id: '00-intro', chapter: 'Why I built Closer', kind: 'camera', lines: [] },
  {
    id: '01-hook',
    chapter: 'Why progress beats tracking',
    kind: 'card',
    lines: [
      'Your brain works harder the closer you get to a goal.',
      'So Closer shows you how close you are. Every single day.',
    ],
  },
  {
    id: '02-problem',
    kind: 'card',
    lines: [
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
  { id: '12a-aha', chapter: 'The aha moment', kind: 'camera', lines: [] },
  {
    id: '12-aha',
    kind: 'card',
    lines: [
      'Before, a lunch you moved to fun came back as food the next time.',
      'It was point five five similar to that correction, point one five to food.',
      'So now your corrections come first: tested, and redeployed in a minute.',
    ],
  },
  {
    id: '13-close',
    chapter: 'Try it',
    kind: 'card',
    lines: ['Try the demo, no sign-up, at closer dot amplify dot app.'],
  },
  { id: '14-close', kind: 'camera', lines: [] },
  { id: '15-end', kind: 'card', own: 'hashtag.wav', lines: ['Hashtag AWS Amplify Competition.'] },
]

/** Javier's clips and voice, made by camera.py. They are never in the repo: without them the video
 *  still builds, with no camera scenes and Polly saying the last line. */
export const CAMERA = new URL('./.build/camera/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
export const SCENES = ALL.filter((s) => s.kind !== 'camera' || (existsSync(`${CAMERA}${s.id}.mp4`) && existsSync(`${CAMERA}${s.id}.json`)))

/** Captions show what was meant, not how the voice had to say it. */
export const CAPTION_FIXES = [
  ['doña Rosa', 'doña\u00a0Rosa'],
  ['closer dot amplify dot app', 'closer.amplify.app'],
  ['Hashtag AWS Amplify Competition', '#AWSAmplifyCompetition'],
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
