# Closer — every day, closer to your goal

> **Don’t just track expenses. Get closer.**

[![Closer on a computer: 31.0 % of the way, $125.57 closer today, arriving in June 2028](docs/screenshots/today.jpg)](https://closer.amplify.app/?demo)

[![CI](https://github.com/javierguioc/closer/actions/workflows/ci.yml/badge.svg)](https://github.com/javierguioc/closer/actions/workflows/ci.yml)
![License: MIT](https://img.shields.io/badge/license-MIT-10b981)
![AWS Amplify Gen 3](https://img.shields.io/badge/AWS-Amplify%20Gen%203-ff9900)
![Amazon Bedrock](https://img.shields.io/badge/AI-Amazon%20Bedrock-047857)

## For judges: 60 seconds

| | |
|---|---|
| **Try it, no sign-up** | [closer.amplify.app/?demo](https://closer.amplify.app/?demo) (Alex, personal) · [family](https://closer.amplify.app/?demo=family) · [startup](https://closer.amplify.app/?demo=startup) · [the architecture](https://closer.amplify.app/architecture) |
| **Video (under 3 min)** | Linked here on submission. [`video/`](video) builds it from the live app ([how we made it](video/MAKING-OF.md)) |
| **Article** | [`docs/ARTICLE.md`](docs/ARTICLE.md) (published on AWS Builder Center on submission) |
| **Category** | `#daily-life-enhancement` |
| **Built with** | AWS Amplify Gen 3 (hosting, Postgres, sign-in, row-level security), Amazon Bedrock (Nova Lite, Titan Text Embeddings v2), the Agent Toolkit for AWS and its `aws-amplify` skill ([proof](docs/proof/agent-toolkit-install.txt)) |
| **Evidence** | 450+ automated tests in CI · 13/13 live AI checks (`npm run smoke:ai`) · [150/150 checks](docs/proof/e2e-live.md) in 44 journeys through the live app, computer and phone, one of them spoken into the microphone (`npm run e2e:live`) · a labelled evaluation of the AI on the live app: 83 % → 98 % of categories after the fixes it led to ([before](docs/proof/eval-parse-before.md), [after](docs/proof/eval-parse.md)), 95 % on [sentences it never saw](docs/proof/eval-parse-heldout.md), and [the way people really type](docs/proof/eval-parse-messy.md), 16 of 28 → 28 · Closer AI graded on 48 fixed questions, right every time in [26](docs/proof/eval-agent-before.md) → [48](docs/proof/eval-agent.md) (`npm run eval:agent`) · row-level security checked on the real backend (`npm run check:rls`) · [38 of 39 use cases](docs/USE-CASES.md) tried by hand (voice waits for a person with a phone; the live run checks it with a recording) |
| **Why AI, why Amplify** | [Every feature, and what does the work](https://closer.amplify.app/architecture#features): a model, the browser or code. Without AI, Closer understood 52 of 88 sentences completely; with it, 85 ([proof](docs/proof/why-ai.md)) |
| **Cost** | $0 on the Amplify free tier, plus $0.007 of Bedrock per active user a month ([measured call by call](#what-it-costs-to-run)), capped per user and per demo visitor; billed so far for the app: $0.02 |
| **Safety** | The agent proposes, you confirm; it never moves real money or connects to a bank; investing answers are education, not advice |

Expense trackers are boring because they look backwards. Closer looks **forward** — **for you,
your family or your startup**. Pick a goal that matters — **your first million, a home, getting out
of debt, the kids' education, or 18 months of runway** — tell
**Closer AI** what you spend, move and own the way you'd tell a friend (*"lunch 14 and uber 9 on
my card"*, *"move 200 to savings"*, *"almuerzo 25 mil y uber 12k"*), typed or said out loud, or snap the receipt, and
every day it shows you:

- 🎯 **how far you are** — a ring with your % and how much closer *today* got you
- 💡 **today's tips** — two or three recommendations from your own numbers («food is up 18%: $3
  less a day brings your goal 21 days closer»)
- 👨‍👩‍👧 **family mode** — a home, a car, getting out of debt or education, together; see who spends
  what with `#name` labels
- 🚀 **startup mode** — runway, burn, MRR, CAC, LTV, payback and the cap table with a dilution
  simulator; Closer AI answers like a CFO («cut $4,061 a month to reach 18 months of runway»)
- ✨ **Closer AI, a money agent** — it answers from *your* numbers and proposes actions (log,
  transfer, new account, update a value) that you confirm with one tap; investing basics as
  education, never advice
- 🏦 **every account, one net worth** — bank, savings, cash, investments, crypto, cards and
  loans, with transfers between them and value updates for what moves with the market
- 📥 **import a bank statement** — a CSV from your bank, read in your browser and never uploaded; what
  would count twice (already logged, a card payment, your pay) arrives unticked, and Undo takes it all back
- 🔁 **what you pay every month** — rent, streaming, the phone: found in your own entries, with nothing to
  set up; tick what you could live without and see the money a year and the days it takes off your goal
- 🤝 **the deal of the week** — one small cut taken from your own usual week («food costs you $117; keep this one
  to $90»); you accept, Closer follows it for seven days, tells you how it ended and adapts the next one
- 🗓️ **your week, told without asking** — every seven days: what brought you closer, what pushed you back and one
  thing to try. The code writes the figures; Closer AI adds an idea drawn from what you bought («keep the concert,
  and have the movie night at home»)
- 🔑 **no password needed, and a way back if you forget it** — a link to your email signs you in on any device; a new
  password signs the others out (Amplify Gen 3 auth, in English and Spanish)
- 🟢 **one tap with Google** — your name and your email, nothing else; and nobody can take your email first and wait
  inside your account ([what Closer keeps](https://closer.amplify.app/privacy))
- 👆 **open it with your fingerprint or your face** — turn it on once and type nothing again; every device that can
  open the account is on a list, each with its own way out (Amplify Gen 3 passkeys)
- 📴 **it works with no signal** — open it in the subway, log what you spent, look at every tab; what you add
  waits on the phone and is saved, once, when the connection is back
- 🔔 **a daily reminder, if you want it** — at the hour you pick, only on the days you have not logged, and
  never with an amount on the locked screen
- 📊 **insights** — spending by month and category, the last 30 days against your allowance,
  income vs. spending, net worth over time, and a projection to your goal with a 90 % band
- 🔥 **your streak** (one missed day a week is forgiven; rent and bills never break it), ⚡ **shortcuts** («spend $15 less a day → arrive 92 days earlier»), and
  🏷️ **labels** (`#work`, `#trip`) with filters by account, label and type
- 💛 **your impact** — at every 10 % milestone, a give-back pledge to a cause you choose
- 💬 **the line of the day** — one sentence, new every day, built from your own numbers; a bad day says what is still yours
- 💬 **say what you think of it** — one anonymous tap at the end of Today, with no sign-up; `npm run opinions` reads the answers
- 📣 **share your progress** — a card with your %, streak and arrival month, never your money

Built for the AWS **Amplify Your Ideas** competition · category `#daily-life-enhancement` ·
English (default) and Spanish · light and dark · MIT license.

| The landing: move Alex's date before signing up | Every account, one net worth |
|---|---|
| ![Landing](docs/screenshots/landing.jpg) | ![Wealth](docs/screenshots/wealth.jpg) |
| **Closer AI proposes, you confirm** | **Insights** |
| ![Closer AI](docs/screenshots/agent.jpg) | ![Insights](docs/screenshots/insights.jpg) |

The screenshots are taken from the live demo by `node scripts/shots.mjs`.

## Try it

**Live:** [https://closer.amplify.app](https://closer.amplify.app) → **Try it as Alex** (an invented
person 74 days into saving for a down payment, with seven accounts; no sign-up, nothing saved).
Three demos: **Alex** (personal) `/?demo`, **the Riveras** (family) `/?demo=family`, **Nova Labs**
(startup) `/?demo=startup`. Add `&tab=insights|wealth|goal`, `&agent` or `&lang=es`.

**On your machine** (no AWS account needed):

```bash
npm install
npm run dev            # http://localhost:3000 — demo + local mode, offline rules AI
```

With Docker, the real backend (Postgres, sign-in, row level security) runs locally too:

```bash
npm run local          # aws amplifygen3 local run: backend in Docker + migrations + dev server
npm run check:rls      # two throwaway users: each sees only their own rows
npm run load:accounts  # fifty simulated people sign up and log at once: nothing lost or mixed up
```

With AWS credentials (`aws login`), the AI runs on Amazon Bedrock: `cp .env.example .env.local`
and set `AI_PROVIDER=bedrock`.

## How it is built

```
Browser (Next.js 16, React 19)        AWS Amplify Gen 3 (Basic plan, $0)        Amazon Bedrock
 ├─ goal, ring, streak, forecast  ──►  ├─ hosting: static landing + API routes ─►  ├─ Nova Lite: Closer AI agent,
 ├─ accounts, net worth, insights      ├─ sign-in (Google, link, passkey)           │   «25 mil» → entries, receipts
 ├─ Closer AI: propose → you confirm   └─ Postgres + Data API, row level security  └─ Titan Embeddings v2: categorizer
 └─ demo mode (no sign-up)
```

| Piece | Where |
|---|---|
| Progress, streak, milestones, give-back | [`src/lib/progress.ts`](src/lib/progress.ts) |
| The line of the day | [`src/lib/cheer.ts`](src/lib/cheer.ts) |
| Accounts, balances, transfers, value updates, net worth, labels | [`src/lib/accounts.ts`](src/lib/accounts.ts) |
| Startup vital signs: burn, revenue, runway, zero-cash date, CAC, ARPU, LTV, payback, cap table and dilution | [`src/lib/startup.ts`](src/lib/startup.ts) |
| Today's tips for a person, a household or a startup | [`src/lib/tips.ts`](src/lib/tips.ts) |
| Chart series: spending by month and category, last 30 days, income vs. spending, projection, net worth over time | [`src/lib/insights.ts`](src/lib/insights.ts) |
| **Closer AI** — the model answers and *proposes* actions as JSON; the server keeps only valid ones (your own account ids, sane amounts, known kinds, at most six) and nothing runs until you tap Confirm | [`src/lib/ai/agent.ts`](src/lib/ai/agent.ts), [`src/components/agent.tsx`](src/components/agent.tsx) |
| **Arrival forecast** — exponentially weighted estimate of daily net savings (14-day half-life), its spread and a 90 % band; an honest «early estimate» under 7 days | [`src/lib/forecast.ts`](src/lib/forecast.ts) |
| **AI port** — one interface, two adapters (Bedrock, offline rules that also understand transfers, new accounts and value updates); the model is configuration, never code | [`src/lib/ai/`](src/lib/ai) |
| **Categorizer** — Titan embeddings; nearest neighbour against the user's own past entries first (it learns from every correction, wins over the model on a clear match, and the entry says «Learned from your …»), then category prototypes | [`src/lib/ai/bedrock.ts`](src/lib/ai/bedrock.ts) |
| Spanish money words («25 mil», «1,5 millones», «3 lucas») | [`src/lib/money.ts`](src/lib/money.ts) |
| Logging by voice: the browser's own speech recognition writes into the log box (no service, no cost) | [`src/lib/speech.ts`](src/lib/speech.ts), [`src/components/log.tsx`](src/components/log.tsx) |
| AI routes: sign-in check, per-user and demo daily caps counted in Postgres (one count for every server), fallback to rules when Bedrock fails | [`src/app/api/ai/`](src/app/api/ai), [`src/lib/server/guard.ts`](src/lib/server/guard.ts), [`ai-book.ts`](src/lib/server/ai-book.ts) |
| Schema: grants, row level security, owner-only policies, value checks; a trigger refuses entries that point at someone else's account | [`migrations/`](migrations) |
| Payments that repeat: the same note on a monthly or weekly beat; a habit is not a bill | [`src/lib/recurring.ts`](src/lib/recurring.ts) |
| The deal of the week: a usual week is the median of the last four; after a miss, half the cut; a week with too little logged is «can't tell», never «kept» | [`src/lib/deal.ts`](src/lib/deal.ts) |
| Your week: figures and sentences from code; the model gets a category and what was bought, never an amount, and an idea with a figure, a scolding or a money product is thrown away | [`src/lib/week.ts`](src/lib/week.ts) |
| Data in three places: demo (memory), local (browser), cloud (Amplify Data API) | [`src/lib/store.ts`](src/lib/store.ts) |
| Daily reminder: an hourly clock (Amazon EventBridge, [`infra/clock.yaml`](infra/clock.yaml)) calls one route; it takes each due reminder before sending it, so nobody gets two, and the push is empty: the words are already on the phone | [`src/lib/server/clock.ts`](src/lib/server/clock.ts), [`src/lib/server/push.ts`](src/lib/server/push.ts) |
| Offline: a service worker keeps the app; every change is queued on the device, then sent with an id of its own, so a lost answer never saves it twice; one person's queue never leaves with another's session | [`public/sw.js`](public/sw.js), [`src/lib/sync.ts`](src/lib/sync.ts) |
| SEO and AI crawlers: prerendered landing, JSON-LD, OG image, sitemap, [`llms.txt`](public/llms.txt) | [`src/app/`](src/app) |

Built with the **Agent Toolkit for AWS** and its `aws-amplify` skill ([proof](docs/proof/agent-toolkit-install.txt)).

## Quality

```bash
npm run verify         # lint + types + 450+ unit tests + production build (CI runs the same)
```

- **450+ tests**: money words, progress, streak, forecast, accounts and net worth, chart series,
  the agent (what it understands in English and Spanish, what it refuses), bank statements in the formats banks export, payments that repeat, the Bedrock adapter
  against mock models (no network), every API route (auth, caps, validation, fallbacks) and the
  stores.
- **Row level security checked on the real backend** (`npm run check:rls`): each user sees only
  their goals, accounts, entries and quiet days; another user can't read, edit or delete them, nor
  point an entry at them; anonymous callers see nothing; the schema refuses bad values.
- **The AI measured on the live app** (`node scripts/eval-parse.mjs https://closer.amplify.app`): 25
  labelled sentences, English and Spanish, scored on amount, expense or income, and category
  ([before](docs/proof/eval-parse-before.md) and [after](docs/proof/eval-parse.md) the fixes it led to), and a
  [held-out set](docs/proof/eval-parse-heldout.md) written after the fixes (`--heldout`), both
  also with a real user's history sent along (`--history`: [set](docs/proof/eval-parse-history.md),
  [held-out](docs/proof/eval-parse-heldout-history.md)), the way the app always calls it. Every amount
  and every income is right in all of them; what is left is a category or two to argue about.
- **The way people really type** (`--messy`): slang, typos, missing accents, a price per unit. The
  first run got 16 of 28: «gané 500 mil» was an expense, because `\b` in JavaScript does not see the
  end of a word after an accent. Now [28 of 28](docs/proof/eval-parse-messy.md), and
  [19 of 20](docs/proof/eval-parse-fresh.md) on sentences written after the fixes (`--fresh`).
- **Closer AI's answers, graded by code** (`npm run eval:agent -- https://closer.amplify.app`): 48 fixed
  questions ([`tests/evals/agent-set.mjs`](tests/evals/agent-set.mjs)), three times each, because a model does not
  always say the same. It checks the action and its account, that every amount is real, and what must never be
  said. The [first run](docs/proof/eval-agent-before.md) got 26 right every time: a plan was logged as spent, and
  to someone who wrote that they did not want to live it proposed paying the card. What matters most is now
  decided by code (`src/lib/ai/care.ts`, `src/lib/ai/agent.ts`): [48 of 48](docs/proof/eval-agent.md) on the live
  app. On questions set aside before the first run it went from [10 of 20](docs/proof/eval-agent-heldout-before.md)
  to [15](docs/proof/eval-agent-heldout.md) before anything was fixed from them, and on 18 written after most of the
  fixes, [16](docs/proof/eval-agent-fresh.md). A purchase told with shame is answered by the app too, since the model
  sometimes scolded: [40 of 40](docs/proof/eval-agent-shame.md) replies.
- **A new person's first day** (`npm run e2e:account`, on the local stack): nine new people are
  created through the screens, a family in pesos, a traveller in dollars, a founder, a saver who brings a
  bank statement, a commuter who loses the signal, someone forgetful who gets a real notification, someone who
  forgot the password and gets back in from the email, someone who opens it with a fingerprint and someone who
  starts in the demo and wants their own. Each types
  amounts the way they write them, signs out and comes back on another device: [76 of 76
  checks](docs/proof/e2e-account.md). The first run read «1,250.50» as 125,050; the demo had never
  asked anyone to type an amount.
- **The live app walked end to end** (`npm run e2e:live`): a real Chrome goes through 44 journeys on
  a computer and a phone, with Bedrock answering, and checks the figures on screen: a transfer moves
  $200 and leaves net worth alone, a deleted entry gives its money back, a correction is remembered,
  every screen fits and every button can be tapped. [150 of 150 checks](docs/proof/e2e-live.md).
- **Many at once** ([`load/`](load/README.md)): simulated visitors, never counted as users, on the preview: 100 at a time, over
  10,000 requests, [none failed](docs/proof/load.md), and pages as quick with 100 as with 25. On the local stack, 50 people sign up
  together and send 1,500 purchases, some twice: [every total right to the cent](docs/proof/load-accounts.md). It found that a made-up
  address got past the demo's daily AI cap; now 60 calls at once let in exactly 30.
- **Accessibility**: axe-core finds no WCAG 2.2 AA problem on the live app (2026-12-24): 80 screens, the three
  modes, light and dark, phone and computer.
- **Speed**: the landing is a small page of its own; the app, the sign-in and the backend client load after
  it. Lighthouse on a phone, live: 92–94 for speed (68 before the split) and 100 for accessibility, best
  practices and SEO.
- **Headers**: a Content-Security-Policy (this origin and the backend, nothing else), and permissions tied by
  a test to the features that need them ([`src/lib/server/headers.ts`](src/lib/server/headers.ts)).
- Every use case is scored 0–100 on six criteria with evidence: [`docs/USE-CASES.md`](docs/USE-CASES.md).

## Deploy

[`docs/DEPLOY.md`](docs/DEPLOY.md), step by step, for a person or a coding agent:

```bash
npm run deploy:preview      # aws amplifygen3 deploy → preview URL
aws amplifygen3 integration connect bedrock --name closer_ai --app closer --env preview --env production
npm run release             # preview → every live check → production → every check again
```

A pull request from `next` gets its own page to try. Pushes and merges never reach production by themselves.

## What it costs to run

Every AI call writes down its tokens and its price, and `node scripts/usage.mjs` adds them up. Measured on 96
calls to the live app (Dec 27, 2026):

| What a person does | A call costs | Times a month | A month |
|---|---|---|---|
| Logs in a sentence | $0.000055 | 60 | $0.0033 |
| Asks Closer AI | $0.000111 | 30 | $0.0033 |
| Reads a receipt photo | $0.000162 | 4 | $0.0006 |
| Gets the week's idea | $0.000020 | 4 | $0.0001 |
| **One active person** | | | **$0.0073** |

| Active people | Bedrock, at the measured rate | Amplify plan | Everything, a month |
|---|---|---|---|
| Today | cents | Basic, $0 | **cents** |
| 100 | $0.73 | Pro, $20 + $6.50 | **≈ $27** |
| 1,000 | $7.33 | Pro, $20 + $6.50 | **≈ $34** |
| 10,000 | $73.28 | Pro Plus, $45 + $13 | **≈ $130** (1.3 cents a person) |
| 100,000 | $732.84 | past the published plans' requests | Bedrock alone; the rest needs a load test |

Bedrock is measured; the plan is worked out from [Amplify's prices](https://aws.amazon.com/amplify/pricing/) for a
backend that never sleeps (730 hours, at half a unit up to 1,000 people and a whole one at 10,000). Basic is
enough while the backend is awake under 200 hours a month; past that it pauses, it never bills.

Spend is capped per user and per demo visitor each day; see [`docs/DEPLOY.md`](docs/DEPLOY.md).

## Privacy

How to report a weakness, and what protects the data: [`SECURITY.md`](SECURITY.md).

Your data is yours: every table is owner-only (row level security). Closer never connects to your
bank and never moves money: you tell it your balances, and the give-back is a promise you track.
Closer AI receives what you type, the totals the app computed, and the names of your accounts and largest
payments, never your whole history, and it can only *propose* changes. Its investing answers are general
education, not financial advice. Alex, the demo person, is invented.

## Docs

- [`docs/GLOBAL.md`](docs/GLOBAL.md) — the product, the user, the hooks, the architecture
- [`docs/USE-CASES.md`](docs/USE-CASES.md) — use cases and their 0–100 scorecard
- [`docs/DEPLOY.md`](docs/DEPLOY.md) — local stack, preview, Bedrock, production
- [`docs/TASKS.md`](docs/TASKS.md) — the roadmap
- [`docs/ARTICLE.md`](docs/ARTICLE.md) ([en español](docs/ARTICLE.es.md)) and [`docs/VIDEO-SCRIPT.md`](docs/VIDEO-SCRIPT.md) — the competition write-up and demo script
- [`AGENTS.md`](AGENTS.md) — rules for coding agents working on this repo

## License

[MIT](LICENSE)
