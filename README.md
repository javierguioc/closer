# Closer — your road to your first million

> **Stop tracking expenses. Start getting closer.**

[![CI](https://github.com/javierguioc/closer/actions/workflows/ci.yml/badge.svg)](https://github.com/javierguioc/closer/actions/workflows/ci.yml)
![License: MIT](https://img.shields.io/badge/license-MIT-7c5cff)
![AWS Amplify Gen 3](https://img.shields.io/badge/AWS-Amplify%20Gen%203-ff9900)
![Amazon Bedrock](https://img.shields.io/badge/AI-Amazon%20Bedrock-22d3ee)

Expense trackers are boring because they look backwards. Closer looks **forward**. Pick a goal
that matters — **your first million, your own home, a safety net for your family** — tell Closer
what you spend the way you'd tell a friend (*«almuerzo 25 mil y uber 12k»*) or snap the receipt,
and every day it shows you:

- 🎯 **how far you are** — a glowing ring with your % and how much closer *today* got you
- 🔥 **your streak** — days in a row you logged and stayed within your daily allowance
- 📅 **the day you arrive** — a forecast with a confidence band that moves as you do
- ⚡ **shortcuts** — «spend $15 less a day → arrive 36 days earlier»
- 💬 **a coach** that answers from *your* numbers, never invented ones
- 💛 **your impact** — at every 10 % milestone, a give-back pledge to a cause you choose

Built for the AWS **Amplify Your Ideas** competition · category `#daily-life-enhancement` ·
English and Spanish · light and dark · MIT license.

| Landing | Today | Log like you talk | Coach |
|---|---|---|---|
| ![Landing](docs/screenshots/landing.jpg) | ![Today](docs/screenshots/today.jpg) | ![Log](docs/screenshots/log.jpg) | ![Coach](docs/screenshots/coach.jpg) |

## Try it

**Live:** _the Amplify URL goes here after the first deploy_ → **Try it as Alex** (an invented
person, no sign-up, nothing saved).

**On your machine** (no AWS account needed):

```bash
npm install
npm run dev            # http://localhost:3000 — demo + local mode, offline rules AI
```

With Docker, the real backend (Postgres, sign-in, row level security) runs locally too:

```bash
npm run local          # aws amplifygen3 local run: backend in Docker + migrations + dev server
npm run check:rls      # two throwaway users: each sees only their own rows
```

With AWS credentials (`aws login`), the AI runs on Amazon Bedrock: `cp .env.example .env.local`
and set `AI_PROVIDER=bedrock`.

## How it is built

```
Browser (Next.js 16, React 19)        AWS Amplify Gen 3 (Basic plan, $0)        Amazon Bedrock
 ├─ goal, ring, streak, forecast  ──►  ├─ hosting: static landing + API routes ─►  ├─ Nova Lite: «25 mil» → entries,
 ├─ log by text / receipt photo        ├─ sign-in (email + password)              │   receipts (vision), coach
 └─ demo mode (no sign-up)             └─ Postgres + Data API, row level security  └─ Titan Embeddings v2: categorizer
```

| Piece | Where |
|---|---|
| Progress, streak, milestones, give-back | [`src/lib/progress.ts`](src/lib/progress.ts) |
| **Arrival forecast** — exponentially weighted estimate of daily net savings (14-day half-life), its spread and a 90 % band; an honest «early estimate» under 7 days | [`src/lib/forecast.ts`](src/lib/forecast.ts) |
| **AI port** — one interface, two adapters (Bedrock, offline rules); the model is configuration, never code | [`src/lib/ai/`](src/lib/ai) |
| **Categorizer** — Titan embeddings; nearest neighbour against the user's own past entries first (it learns from every correction), then category prototypes | [`src/lib/ai/bedrock.ts`](src/lib/ai/bedrock.ts) |
| Spanish money words («25 mil», «1,5 millones», «3 lucas») | [`src/lib/money.ts`](src/lib/money.ts) |
| AI routes: sign-in check, per-user and demo daily caps, fallback to rules when Bedrock fails | [`src/app/api/ai/`](src/app/api/ai), [`src/lib/server/guard.ts`](src/lib/server/guard.ts) |
| Schema: grants, row level security, owner-only policies, value checks | [`migrations/`](migrations) |
| Data in three places: demo (memory), local (browser), cloud (Amplify Data API) | [`src/lib/store.ts`](src/lib/store.ts) |
| SEO and AI crawlers: prerendered landing, JSON-LD, OG image, sitemap, [`llms.txt`](public/llms.txt) | [`src/app/`](src/app) |

Built with the **Agent Toolkit for AWS** and its `aws-amplify` skill ([proof](docs/proof/agent-toolkit-install.txt)).

## Quality

```bash
npm run verify         # lint + types + 109 unit tests + production build (CI runs the same)
```

- **109 tests**: money words, progress, streak, forecast, the offline AI, the Bedrock adapter
  against mock models (no network), every API route (auth, caps, validation, fallbacks) and the
  stores.
- **Row level security checked on the real backend** (`npm run check:rls`): each user sees only
  their goals, entries and quiet days; another user can't read, edit or delete them; anonymous
  callers see nothing; the schema refuses bad values.
- Every use case is scored 0–100 on six criteria with evidence: [`docs/USE-CASES.md`](docs/USE-CASES.md).

## Deploy

[`docs/DEPLOY.md`](docs/DEPLOY.md), step by step, for a person or a coding agent:

```bash
npm run deploy:preview      # aws amplifygen3 deploy → preview URL
aws amplifygen3 integration connect bedrock --name closer_ai --app closer --env preview --env production
npm run deploy:production   # after checking the preview
```

## What it costs to run

| Part | Cost |
|---|---|
| Amplify Gen 3, Basic plan (hosting, Postgres, sign-in, Data API) | $0 |
| Bedrock, Nova Lite (≈30 messages a month per active user) | ≈ $0.01 per user per month |
| Bedrock, Titan Text Embeddings v2 | ≈ $0.0001 per user per month |

Spend is capped per user and per demo visitor each day; see [`docs/DEPLOY.md`](docs/DEPLOY.md).

## Privacy

Your data is yours: every table is owner-only (row level security). The coach only receives
numbers the app computed (totals, categories, dates), never your raw entries. Alex, the demo
person, is invented. Closer never moves money; the give-back is a promise you track.

## Docs

- [`docs/GLOBAL.md`](docs/GLOBAL.md) — the product, the user, the hooks, the architecture
- [`docs/USE-CASES.md`](docs/USE-CASES.md) — use cases and their 0–100 scorecard
- [`docs/DEPLOY.md`](docs/DEPLOY.md) — local stack, preview, Bedrock, production
- [`docs/TASKS.md`](docs/TASKS.md) — the roadmap
- [`AGENTS.md`](AGENTS.md) — rules for coding agents working on this repo

## License

[MIT](LICENSE)
