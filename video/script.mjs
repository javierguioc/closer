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
      'Every money app shows you what you already spent.',
      'But your brain works harder the closer you get to a goal. Psychologists call it the goal-gradient effect.',
      'So Closer shows you how close you are. Every single day.',
    ],
  },
  {
    id: '02-problem',
    chapter: 'Closer, built on AWS',
    kind: 'card',
    lines: [
      'Stop tracking expenses. Start getting closer.',
      'Built on AWS Amplify and Amazon Bedrock.',
      'And stay to the end: a bug taught it to think like you.',
    ],
  },
  {
    id: '03-today',
    chapter: 'Demo: today, logging, receipts',
    kind: 'app',
    lines: [
      'This is Alex, saving for a down payment.',
      'Almost a third of the way there, more than a hundred dollars closer today, and a daily streak to protect.',
      'Plus a forecast of the arrival date, with a ninety percent range.',
    ],
  },
  {
    id: '04-log',
    kind: 'app',
    lines: [
      'Logging is just talking.',
      'In Spanish, two expenses in one line: Nova Lite on Bedrock splits them and picks the categories.',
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
      'So ask where to invest: it starts from Alex’s numbers, explains compounding, and ends by saying it isn’t financial advice.',
    ],
  },
  {
    id: '08-family',
    chapter: 'Families, startups, net worth',
    kind: 'app',
    lines: ['It isn’t only personal: a family shares one goal and sees who spends what.'],
  },
  {
    id: '08-startup',
    kind: 'app',
    lines: [
      'For a startup, the goal is runway.',
      'Net burn, MRR, LTV to CAC, and an AI that answers like a CFO: ask for your runway, and it tells you what to cut.',
      'Ten percent off payroll: eighteen months.',
    ],
  },
  {
    id: '09-wealth',
    kind: 'app',
    lines: ['Every account adds up to one net worth, and Insights shows where the money goes.'],
  },
  {
    id: '10-architecture',
    layout: 'full',
    chapter: 'How it is built on AWS',
    kind: 'app',
    lines: [
      'Under the hood, Closer is one serverless app.',
      'AWS Amplify Gen 3 gives it hosting, Postgres, sign-in, and row-level security for every user.',
      'Amazon Bedrock runs Nova Lite for the agent and the receipts, and Titan Text Embeddings for the categories: pay per call, no GPUs to run.',
      'The AI sits behind one port, so the model is configuration, not code.',
    ],
  },
  {
    id: '11-speed',
    chapter: 'Shipping fast, with proof',
    kind: 'card',
    lines: [
      'And shipping is fast: from a terminal to a global URL in about a minute.',
      'One hundred ninety-five automated tests, and twelve live AI checks against Bedrock.',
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

/** Captions show what was meant, not how the voice had to say it. */
export const CAPTION_FIXES = [
  ['closer dot amplify dot app', 'closer.amplify.app'],
  ['Hashtag AWS Amplify Competition', '#AWSAmplifyCompetition'],
  ['a seventeen-fifty receipt as one thousand seven hundred fifty', 'a $17.50 receipt as $1,750'],
  ['point five five similar', '0.55 similar'],
  ['point one five to food', '0.15 to food'],
  ['two hundred dollars', '$200'],
  ['One hundred ninety-five automated tests', '195 automated tests'],
  ['twelve live AI checks', '12 live AI checks'],
  ['a ninety percent range', 'a 90% range'],
]

// rate: 95 % keeps the narration under 175 words a minute (D2 in RUBRIC.md) without sounding slow.
export const VOICE = { engine: 'generative', voiceId: 'Matthew', region: 'us-east-1', rate: '95%' }
/** Seconds of silence after each line, and after the last line of a scene. */
export const GAP = 0.2
export const TAIL = 0.3
