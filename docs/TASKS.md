# Closer — task list

Status: ✅ done · 🟡 in progress · ⬜ to do · 🔒 needs the maintainer (account, card, voice)

## 0. Setup
- ✅ Agent Toolkit for AWS + `aws-amplify` skill installed; log in `docs/proof/`
- ✅ Repo folder outside Jarvis; Next.js + TypeScript + Tailwind scaffold
- ✅ Global document (`docs/GLOBAL.md`) and this list
- 🟡 AWS account created; `aws login` session expired: sign in again
- ✅ AWS CLI updated to 2.44.0, which has `aws amplifygen3`
- 🔒 Builder Center profile; join the competition
- ✅ `aws amplifygen3 local init --type fullstack`; local stack runs; migrations applied

## 1. Product core
- ✅ Domain: goals, expenses, incomes, pledges; money in minor units; currencies
- ✅ Progress math: saved, distance, % , today's step, daily allowance
- ✅ Streak: on-track days, milestones (3, 7, 30, 100)
- ✅ Forecast (ML): EW regression → arrival date + band; shortcut simulator
- ✅ Natural-language amounts: «25 mil», «12k», «1,5 millones» (ported from Jarvis' parser)
- ✅ Store port: local (demo, offline) and Amplify (Data API + RLS)

## 2. UI (the hook)
- ✅ Landing: hero, the promise, «Try it as Alex», sign up
- ✅ Onboarding: pick your North Star (4 templates + custom), amount, date, pledge
- ✅ Dashboard: progress ring, distance today, streak flame, arrival date, milestones, impact meter
- ✅ Log: text box with live parsing chips, photo button, quick categories
- ✅ Closer AI: floating agent grounded on the user's numbers; proposes log / transfer / new account / value update / open, confirmed with one tap
- ✅ Wealth: accounts (9 kinds), net worth, transfers, value updates
- ✅ Activity: every entry with filters by type, account and #label; edit account and labels
- ✅ Insights: six charts (spending by month and category, last 30 days, income vs. spending, projection, net worth over time) with filters by account and label
- ✅ Links into the demo: `/?demo`, `&tab=`, `&agent`, `&lang=es`
- ✅ English by default; calm emerald palette
- ✅ Shortcuts: slider «what if I cut X» → new date
- ✅ Confetti at milestones; EN/ES; mobile first; light and dark themes (follows the system)

## 3. AI on AWS (server routes)
- ✅ AI port + local adapter (tests, offline) + Bedrock adapter (AI SDK, `@ai-sdk/amazon-bedrock`)
- ✅ `/api/ai/parse`: text → expenses (Nova Lite, JSON)
- ✅ `/api/ai/receipt`: photo → expense (Nova Lite vision)
- ✅ `/api/ai/categorize`: Titan Embeddings v2 + nearest neighbour over the user's own history (pgvector later, if it pays)
- ✅ `/api/ai/agent`: grounded answer + proposed actions, validated on the server (`sanitizeActions`)
- ✅ Auth check + per-user daily cap on every AI route; demo cap; one count for every server, in Postgres

## 4. Backend (Amplify Gen 3)
- ✅ `amplify.jsonc` (deploy + backend, sign-in on)
- ✅ Migrations: tables + grants + RLS + owner policies (applied on the first `local run`/`deploy`); accounts, transfers, value updates and labels, with a trigger against foreign accounts
- ⬜ Seed for local dev (optional: the demo covers it)
- ✅ Policy check script (two users see only their rows)
- ✅ Sign-in by password, by a link to the email, and by fingerprint or face (passkeys), each environment with its own address

## 5. Quality
- ✅ Unit tests (vitest): progress, streak, forecast, amount parser, local AI adapter
- ✅ Lint, typecheck, `npm run build`
- ✅ Run locally and check every screen in a browser (demo, log, shortcut, agent, wealth, insights, activity, EN/ES, light/dark; local AI)
- ✅ `CLOSER_BACKEND_TEST=1 npx vitest run tests/cloud.integration.test.ts`: CloudStore round trip on the local backend (accounts, transfer, labels, value update)
- ✅ Same check against the Amplify local backend (sign-up, goal, entries, reload, sign-out/in)
- ✅ `check:rls` on the local backend: owner-only on every table
- 🔒 Live Bedrock check (needs `aws login`)

## 6. Ship (🔒 with the maintainer)
- 🔒 `aws amplifygen3 deploy` to preview; Bedrock integration; check; production with the maintainer's go-ahead
- ✅ README with diagram, local run, measured costs
- ✅ Public GitHub repo (MIT), CI green
- 🔒 Demo video < 3 min (the maintainer's voice)
- 🔒 Article 500+ words on Builder Center (draft: `docs/ARTICLE.md`); submit with `#daily-life-enhancement`
- ✅ Video script: `docs/VIDEO-SCRIPT.md`
