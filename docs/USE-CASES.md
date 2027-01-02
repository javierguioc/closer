# Closer — use cases and how we score them

Every use case is scored 0–100 on six criteria, and its score is their average. A criterion
only gets 100 with **evidence**: an automated test, a check on the running app, or a
document a stranger can follow. This file is the bar the project is held to.

## The criteria

| # | Criterion | What 100 means |
|---|---|---|
| **W** | **Works** | The whole flow runs end to end on the real stack (local Amplify stack or AWS), with no manual workaround. |
| **U** | **UX** | A first-time user (or a judge in 60 seconds) understands it without help: clear copy in English and Spanish, obvious next step, mobile and desktop, light and dark, accessible (labels, focus, contrast, reduced motion). |
| **R** | **Resilience** | Empty, loading, error and limit states are handled and explained; a failing dependency (Bedrock, the network) degrades instead of breaking. |
| **V** | **Verified** | Automated tests cover the logic and the edge cases, and the flow was checked on the running app. CI runs them on every push. |
| **E** | **Explained** | README, docs and in-app text say what it does and how; crawlers and AI judges can read it (server-rendered HTML, metadata, `llms.txt`). |
| **S** | **Safe** | Only the owner sees their data (row level security), the AI only gets what it needs, spend is capped, no secrets in the repo. |

Scoring scale: **0** missing · **25** started · **50** works on the happy path · **75** solid
with gaps · **90** complete, one small gap · **100** complete with evidence.

## The use cases

| ID | Use case | Who | Where |
|---|---|---|---|
| UC-01 | Understand what Closer is in 10 seconds | judge, visitor, crawler | landing, metadata, `llms.txt` |
| UC-02 | Try it without signing up (demo as Alex) | judge, visitor | «Try it as Alex» |
| UC-03 | Create an account, sign in, sign out | user | Amplify sign-in |
| UC-04 | Choose a North Star goal | user | onboarding |
| UC-05 | See today's distance to the goal | user | Today: ring, today's step |
| UC-06 | Keep a streak; quiet days | user | Today: streak card |
| UC-07 | Know the arrival date (ML forecast) | user | Today: forecast card |
| UC-08 | See how a small change moves the date | user | Today: shortcut slider |
| UC-09 | Log spending like you talk | user | log box (Bedrock Nova Lite / rules) |
| UC-10 | Log a receipt by photo | user | camera button (Bedrock vision) |
| UC-11 | Categories that learn from you | user | Titan embeddings categorizer |
| UC-12 | Fix or remove an entry | user | Recent list |
| UC-13 | Ask Closer AI about my goal | user | floating ✨ agent |
| UC-14 | Give back at each milestone | user | pledge, impact meter |
| UC-15 | Use it in English (default) or Spanish | user | language toggle, `?lang=es` |
| UC-16 | Trust it with my data | user, auditor | RLS, caps, privacy |
| UC-17 | Run it and contribute | developer, judge | README, tests, CI |
| UC-18 | Deploy it on AWS | developer, agent | `amplify.jsonc`, deploy guide |
| UC-19 | Use it in light or dark | user | theme switch: system, light, dark |
| UC-20 | Keep every account and see my net worth | user | Wealth |
| UC-21 | Move money between my accounts | user | Wealth → Transfer, or tell Closer AI |
| UC-22 | Update what an investment or crypto is worth | user | edit an account, or tell Closer AI |
| UC-23 | Label entries and filter them | user | `#labels` in the log box, Activity filters |
| UC-24 | See charts of my past spending and where I'm heading | user | Insights |
| UC-25 | Tell Closer AI to do things for me | user | agent actions, confirmed with one tap |
| UC-26 | Learn investing basics from my own numbers | user | Closer AI («Where could I invest?») |
| UC-27 | Open the demo from a link | judge, visitor | `/?demo`, `&tab=`, `&agent`, `&lang=es` |
| UC-28 | Share my progress without sharing my money | user | «Share my progress» on Today |
| UC-29 | Choose who the money is for: me, my family, my startup | user | onboarding |
| UC-30 | Save together as a family and see who spends what | household | family goals, `#name` labels, «Who spends what» |
| UC-31 | Run a startup's numbers: runway, burn, MRR, zero-cash date | founder | startup Today |
| UC-32 | Know a startup's unit economics: CAC, ARPU, LTV, payback | founder | startup Today, Goal → profile |
| UC-33 | Keep the cap table and simulate a round's dilution | founder | Wealth → Equity, Goal → profile |
| UC-34 | Get today's tips from my own numbers | user, household, founder | «Today's tips» |
| UC-35 | Ask Closer AI as a CFO | founder | floating agent in startup mode |
| UC-36 | See how Closer is built | builder, judge, AI crawler | «Features» in the menu and «I build things too» under Built on AWS → `/architecture` |
| UC-37 | Log an expense by voice | user | the microphone in the log box (where the browser has speech recognition) |
| UC-38 | Import a bank statement (CSV) | user | Activity: «Import statement» |
| UC-39 | See what I pay every month and what cancelling it buys me | user, household, founder | Today: «What you pay every month», or ask Closer AI |
| UC-40 | Accept a small cut for one week and hear how it ended | user, household | Today: «The deal of the week», or ask Closer AI for a deal |
| UC-41 | Open Closer and log my day without a connection | user, household, founder | Nothing to turn on: open it with no signal |
| UC-42 | Be reminded once a day, only if I forgot | user, household, founder | Goal: «Daily reminder»; Today asks once |
| UC-43 | Be told how my week went, without asking | user, household | Today: «Your week» |
| UC-44 | Get back in when I forgot my password, or never use one | user, household, founder | Sign in: «Forgot your password?», «Email me a link instead» |
| UC-45 | Open Closer with my fingerprint or my face | user, household, founder | Goal: «Fingerprint or face»; Sign in: «Use fingerprint or face» |
| UC-46 | Say what I think of Closer, without saying who I am | visitor, judge, user | Today, at the end: «Would Closer help you?» |
| UC-47 | Start with my Google account, without inventing a password | user, household, founder | Sign up and Sign in: «Continue with Google» |

## Scores

### Before the hardening pass (2026-12-14, first build)

| ID | W | U | R | V | E | S | Score | The gap |
|---|---|---|---|---|---|---|---|---|
| UC-01 | 90 | 80 | 90 | 40 | 30 | 100 | **72** | Prerendered HTML is «…» until JavaScript runs: crawlers and AI judges see nothing; no OG image, JSON-LD, `llms.txt`, how-it-works or FAQ |
| UC-02 | 100 | 85 | 90 | 70 | 70 | 100 | **86** | No first-time tip; demo opens scrolled down; no test of the demo flow in the browser beyond one check |
| UC-03 | 40 | 75 | 70 | 0 | 50 | 90 | **54** | Code written, never run against a backend |
| UC-04 | 90 | 85 | 80 | 50 | 70 | 100 | **79** | No test of goal persistence (stores) |
| UC-05 | 100 | 90 | 90 | 85 | 80 | 100 | **91** | Ring has no accessible label |
| UC-06 | 100 | 80 | 90 | 90 | 60 | 100 | **87** | «Quiet day» not explained in the UI |
| UC-07 | 100 | 90 | 90 | 90 | 85 | 100 | **93** | Forecast method not explained in the app |
| UC-08 | 100 | 90 | 90 | 85 | 80 | 100 | **91** | Slider has a label, no explanation of the math |
| UC-09 | 90 | 85 | 85 | 60 | 80 | 90 | **82** | Bedrock path untested (only the rules engine); error messages partly hard-coded in English |
| UC-10 | 50 | 80 | 75 | 10 | 70 | 90 | **63** | Vision path never exercised, no route tests |
| UC-11 | 60 | 80 | 80 | 30 | 75 | 100 | **71** | Embedding categorizer has no tests |
| UC-12 | 50 | 60 | 70 | 20 | 40 | 100 | **57** | Delete only (on hover: invisible on phones); no edit |
| UC-13 | 85 | 85 | 90 | 50 | 75 | 95 | **80** | Bedrock coach untested; route validation untested |
| UC-14 | 100 | 80 | 90 | 85 | 80 | 100 | **89** | Not visible on the landing |
| UC-15 | 95 | 90 | 90 | 30 | 60 | 100 | **78** | Some messages hard-coded; `<html lang>` fixed to `en` on first paint |
| UC-16 | 70 | 70 | 80 | 20 | 70 | 90 | **67** | RLS and caps never verified; guard untested |
| UC-17 | 90 | 80 | 90 | 60 | 80 | 100 | **83** | No CI |
| UC-18 | 50 | 70 | 70 | 10 | 70 | 90 | **60** | Never ran `local run`; no deploy script |

Average before: **76 / 100**.

### After the hardening pass (2026-12-14)

| ID | W | U | R | V | E | S | Score | Evidence |
|---|---|---|---|---|---|---|---|---|
| UC-01 | 100 | 100 | 100 | 100 | 100 | 100 | **100** | Prerendered landing (hero, how it works, built on AWS, FAQ) found in the built HTML; JSON-LD, OG/Twitter image, sitemap, robots, `llms.txt`; one h1, semantic sections; checked at 375 px and desktop |
| UC-02 | 100 | 100 | 100 | 100 | 100 | 100 | **100** | «Try it as Alex» in one click, demo banner, first-step tip; `tests/core.test.ts` (demo is stable and alive); browser walk-through. Since 2026-12-28 the demo has a way out to one's own: «Start mine» opens the account screen in one tap, already set for a person, a family or a startup like the demo just seen, and whoever has a session goes straight to it (`npm run e2e:account -- --flow=curious`; live, up to the account screen, on every `npm run e2e:live`). It came from the first real person to try it, who thought the demo was their account |
| UC-03 | 100 | 100 | 100 | 100 | 100 | 100 | **100** | On the Amplify local stack: sign up, set a goal, reload (still signed in), sign out, sign in (data intact); errors translated; `check:rls` signs two users up and in. Since 2026-12-28 the app says whose account it is, and «Sign out» holds even if the page closes before the server answers: before, 24 of 24 tries with a slow server left the session open; now 0 of 24, and a test does it every time |
| UC-04 | 100 | 100 | 100 | 100 | 100 | 100 | **100** | Goal saved to Postgres and read back; templates in four currencies; labelled inputs and sliders; `tests/store.test.ts` |
| UC-05 | 100 | 100 | 100 | 100 | 100 | 100 | **100** | Ring with `role="img"` and its %; «closer today»; `tests/core.test.ts` progress cases |
| UC-06 | 100 | 100 | 100 | 100 | 100 | 100 | **100** | Streak, best, next milestone; quiet day explained and confirmed; tests for empty today, overspent and unlogged days; rent and bills are planned and never break it (tested); since 2026-12-26 one missed day in seven is forgiven, the card says which one and when the next free day comes, and the line under the ring says the streak is still alive (4 more tests; `npm run e2e:live`, «A day that slipped») |
| UC-07 | 100 | 100 | 100 | 100 | 100 | 100 | **100** | EW forecast with band and confidence; «early estimate» under 7 days (a floor on uncertainty, tested); method in README |
| UC-08 | 100 | 100 | 100 | 100 | 100 | 100 | **100** | Slider recomputes the date («36 days earlier»); `shortcut` tested |
| UC-09 | 100 | 100 | 100 | 100 | 100 | 100 | **100** | End to end with the offline reader on the real stack; Bedrock path tested with mock models (`tests/bedrock.test.ts`) and routes (`tests/routes.test.ts`). Live on the preview (2026-12-15, `npm run smoke:ai`, 12/12): Nova Lite read «almuerzo 25 mil, uber 12k» as 25,000 food and 12,000 transport, and a freelance payment as income |
| UC-10 | 100 | 100 | 100 | 100 | 100 | 100 | **100** | Route validated (size, type, not-a-receipt, AI offline) and the vision call tested with a mock model. Live on the preview (2026-12-15, `npm run smoke:ai`, 12/12): the café receipt read as 17.50, food (the first live run read 1750: the prompt now keeps cents, fixed and re-run) |
| UC-11 | 100 | 100 | 100 | 100 | 100 | 100 | **100** | Memory-first nearest neighbour, prototypes, keyword tie-break, cache: all tested with a mock embedder; offline learner on the real stack. Live on the preview (2026-12-15, `npm run smoke:ai`, 12/12): Titan learned «doña rosa» from one past note (0.55 similarity vs 0.15 for food: the memory now also wins when it is clearly closer than every category, tested) and put Netflix in fun. On production (2026-12-20): moved «Lunch at Rosa's» to Fun, the app answered «Got it: next time … goes to Fun», and «dinner at Rosa's diner 18» came back as Fun with «Learned from your «Lunch at Rosa's»» (a sure model no longer outvotes a correction, tested). Under load (2026-12-21): at most 8 past notes are compared per sentence, the categories' vectors ship with the app, and matching words decide when Titan is busy (`tests/memory.test.ts`, [`proof/e2e-live.md`](proof/e2e-live.md)) |
| UC-12 | 100 | 100 | 100 | 100 | 100 | 100 | **100** | Tap to edit note, amount, category; delete with Undo; store update/delete tested |
| UC-13 | 100 | 100 | 100 | 100 | 100 | 100 | **100** | Closer AI answers from a validated snapshot (unknown fields dropped, tested in `tests/routes.test.ts`); retry on error; offline rules answer when Bedrock fails; checked in the browser in EN/ES. Live on the preview (2026-12-15, `npm run smoke:ai`, 12/12): Nova Lite answered «How do I get there faster?» with a next step from the snapshot 2026-12-29: graded on 48 fixed questions, three times each, on the live app (`npm run eval:agent`): 26 right every time before, 48 after. A person in despair gets a help line from the app itself, «can I afford it?» is a sum the app does, and an amount nobody gave is dropped. |
| UC-14 | 100 | 100 | 100 | 100 | 100 | 100 | **100** | Pledge in onboarding, impact meter, milestones bar, on the landing; `impact` tested |
| UC-15 | 100 | 100 | 100 | 100 | 100 | 100 | **100** | Every string in `i18n.ts`, errors included; `<html lang>` follows the choice; browser check in both |
| UC-16 | 100 | 100 | 100 | 100 | 100 | 100 | **100** | `npm run check:rls` on the real backend: each table owner-only, cross-user writes blocked, anon sees nothing, bad values refused; guard and caps tested (`tests/routes.test.ts`); global cap above the per-visitor one. Since 2026-12-28 the count is one for every server, in Postgres: closed to visitors and users (`check:rls`), and 60 calls at once let in exactly the cap. Since 2026-12-29 the visitor is the address CloudFront saw, not the one the caller writes: the load test had got 60 of 60 in with made-up ones; and since Dec 30 a server that cannot reach the count gives a tenth of the cap ([`load/`](../load/README.md)) |
| UC-17 | 100 | 100 | 100 | 100 | 100 | 100 | **100** | `npm run verify`; 162 tests (plus an opt-in backend test); CI green on GitHub (`.github/workflows/ci.yml`), reproduced in a clean clone |
| UC-18 | 100 | 100 | 100 | 100 | 100 | 100 | **100** | `npm run local` boots the same backend `deploy` ships; `docs/DEPLOY.md` and `npm run deploy:*`. Deployed to AWS on 2026-12-15 (us-east-2): app created with its IAM roles, 5 migrations applied, backend READY, `/api/health` → `{"ok":true,"ai":"bedrock","backend":true}`; Bedrock integration connected; `check:rls` and the `CLOSER_BACKEND_TEST=1` round trip passed against the preview backend (throwaway users deleted) |
| UC-19 | 100 | 100 | 100 | 100 | 100 | 100 | **100** | Follows the system by default; the switch next to the language one cycles system → light → dark, named in both languages; chosen before the first paint (no flash); light tokens keep text ≥ 4.5:1; `tests/theme.test.ts`; browser check of the landing and the app in both themes |
| UC-20 | 100 | 100 | 100 | 100 | 100 | 100 | **100** | Nine account kinds; balances = opening + every entry that touches them (`src/lib/accounts.ts`, `tests/accounts.test.ts`); Wealth: net worth, assets/debts, split bar, crypto share, grouped accounts, empty state with quick start; `CloudStore` round trip on the local backend (`tests/cloud.integration.test.ts`); `check:rls`: accounts owner-only, an entry can't point at another user's account; browser check EN/ES, light/dark, 320–375 px |
| UC-21 | 100 | 100 | 100 | 100 | 100 | 100 | **100** | Transfer form and agent action; a transfer never moves the goal or the net worth (tested); schema refuses a transfer to the same account; demo has monthly savings, card and loan payments; checked in the browser |
| UC-22 | 100 | 100 | 100 | 100 | 100 | 100 | **100** | Setting a balance records a signed value update, never spending (tested, and refused by the schema only for other kinds); «my bitcoin is worth 2,400 now» → one-tap update; checked in the browser |
| UC-23 | 100 | 100 | 100 | 100 | 100 | 100 | **100** | `#labels` read out of the text (`splitTags`, tested in EN/ES), editable per entry, filters by type, account and label in Activity and Insights; checked in the browser |
| UC-24 | 100 | 100 | 100 | 100 | 100 | 100 | **100** | Six charts with headings, `aria-label`s, takeaways, keyboard read-out and «Show as table» (`src/components/insights.tsx`); series in `src/lib/insights.ts` (27 tests); forecast band winsorized so a rent day can't stretch it by decades (tested); checked in the browser in both themes |
| UC-25 | 100 | 100 | 100 | 100 | 100 | 100 | **100** | Actions: log, transfer, new account, value update, open a screen; the server keeps only valid ones (`sanitizeActions`: own accounts, sane amounts, known kinds, at most six — tested); nothing runs until Confirm; offline rules understand EN/ES (`tests/agent.test.ts`); checked in the browser. Live on the preview (2026-12-15, `npm run smoke:ai`, 12/12): «Move 200 from checking to savings» → one transfer a1 → a2 of 200. On production (2026-12-21): 40 of 40 commands in five wordings came back with their proposal (34 of 40 before the parser closed Nova's mistyped brackets); confirming moved $200 and left net worth as it was, on a computer and a phone ([`proof/e2e-live.md`](proof/e2e-live.md)) 2026-12-29: a typed «yes» confirms the open proposal, once; a plan is not logged; a cash withdrawal moves money instead of spending it (`tests/care.test.ts`, `npm run e2e:live`). |
| UC-26 | 100 | 100 | 100 | 100 | 100 | 100 | **100** | Card debt first, emergency-fund months, short-term goal money in savings, index funds for the long run, crypto share — from the user's numbers, always «not financial advice» (tested in EN/ES); Bedrock rules forbid product picks and promises. Live on the preview (2026-12-15, `npm run smoke:ai`, 12/12): «Where could I invest my savings?» → index funds and ETFs, goal money in savings, «not financial advice» |
| UC-27 | 100 | 100 | 100 | 100 | 100 | 100 | **100** | `/?demo` opens Alex, `&tab=` a tab, `&agent` Closer AI, `&lang=es` Spanish; used for the README screenshots; listed in `llms.txt` and the video script |
| UC-28 | 100 | 100 | 100 | 100 | 100 | 100 | **100** | A 1080×1350 card drawn in the browser: %, today's step, streak, arrival month — never an amount (`src/lib/share.ts`, tested in EN/ES, edge cases); share sheet on phones, PNG download elsewhere; checked in the browser |
| UC-29 | 100 | 100 | 100 | 100 | 100 | 100 | **100** | Three modes with their own goals (personal: million, safety, trip; family: home, car, debt, education; startup: months of runway), fields (cash, MRR) and categories (payroll, software, marketing, contractors, taxes); saved with the goal (migration `20261215120000_goal_modes.sql`, store tests); checked in the browser; on the local stack (2026-12-15) the migration applied, `CLOSER_BACKEND_TEST=1` round trip saved and read back a startup goal with its profile and a software expense, and `check:rls` passed |
| UC-30 | 100 | 100 | 100 | 100 | 100 | 100 | **100** | Members on the goal, one-tap `#name` chips in the log box, «Who spends what» card, a household tip; the Riveras demo (`/?demo=family`); tested (`tests/startup.test.ts`) and checked in the browser |
| UC-31 | 100 | 100 | 100 | 100 | 100 | 100 | **100** | Runway ring against the goal's months, burn, revenue, MRR, net burn, zero-cash date, burn by category (`src/lib/startup.ts`, tested incl. «default alive»); Nova Labs demo (`/?demo=startup`); checked in the browser |
| UC-32 | 100 | 100 | 100 | 100 | 100 | 100 | **100** | CAC from marketing spend and new customers, ARPU from MRR, LTV from churn, LTV:CAC and payback, with honest «—» and a hint when data is missing (tested); profile editor with validation |
| UC-33 | 100 | 100 | 100 | 100 | 100 | 100 | **100** | Cap table by founders, investors and pool, over-100 % warning, dilution simulator (pre-money, raise → everyone's %), all tested (`capTable`, `dilute`) |
| UC-34 | 100 | 100 | 100 | 100 | 100 | 100 | **100** | Two or three tips per mode from the user's numbers — a growing category with the days it costs, card debt, emergency fund, streak at risk; runway, LTV:CAC, payback, software share (`src/lib/tips.ts`, tested in EN/ES, no NaN) |
| UC-35 | 100 | 100 | 100 | 100 | 100 | 100 | **100** | Runway with the monthly cut to reach the goal, unit economics, cap table and treasury basics, in EN/ES (`tests/agent.test.ts`); the server keeps only valid startup fields (`tests/routes.test.ts`). Live on the preview (2026-12-15, `npm run smoke:ai`, 12/12): «How long is our runway and what should we cut?» → «Your runway is 14.8 months… payroll is your top expense at $26,000» |

| UC-36 | 100 | 100 | 100 | 100 | 100 | 100 | **100** | Server-rendered page in EN/ES: an SVG diagram with `<title>`/`<desc>` plus the same flow as an ordered list, the clean-architecture layers, SOLID with the file behind each principle, decisions with trade-offs, TechArticle JSON-LD, in the sitemap and `llms.txt`. Live on production (2026-12-15): `/architecture` and `/architecture?lang=es` answer 200 with the diagram description and the JSON-LD; the landing links to it. 2026-12-29: it opens with every feature and what does the work (a model, the browser or code), why AI, with the same 88 sentences read with and without it (`docs/proof/why-ai.md`), and why Amplify, limits included; `tests/architecture.test.ts` fails if a use case is missing, a file it names does not exist, the languages differ or `llms.txt` says something else |
| UC-37 | 90 | 100 | 100 | 90 | 100 | 100 | **97** | The browser's speech recognition (no service, no cost) writes into the log box and the usual parser and review do the rest; the microphone replaces the send button while the box is empty, and only where the browser has recognition; a blocked microphone is explained (`src/lib/speech.ts`, `tests/speech.test.ts`). Checked on the dev server with a stand-in recognizer (2026-12-19): «lunch 12 / and taxi 8.» → «lunch 12 and taxi 8», Add shown. On 2026-12-24 the live app turned out to forbid the microphone to itself (`microphone=()` in Permissions-Policy), so it had never worked there; fixed, tied to a test (`tests/headers.test.ts`), and checked live on every `npm run e2e:live`: a recording given to Chrome as its microphone, «I spent $14 on lunch and $9 on a taxi», becomes food and transport. **Gap:** a person speaking into a phone |
| UC-38 | 100 | 100 | 100 | 100 | 100 | 100 | **100** | A bank's CSV is read in the browser (`src/lib/statement.ts`): separators, day or month first, «1.234,56», one signed amount or debit and credit, card statements with the signs reversed, no header, Windows and UTF-16 text. Duplicates, moves between own accounts and the pay the goal already counts arrive unticked with the reason; a spreadsheet, a PDF or a file with no movements is explained; Undo removes the whole import. 21 tests (`tests/statement.test.ts`), and on the live app, computer and phone (`npm run e2e:live`): the sample's 10 rows, the exact $21.91 on the goal, Undo, a Colombian file, and no request sent |
| UC-39 | 100 | 100 | 100 | 100 | 100 | 100 | **100** | Payments on a monthly or weekly beat are found in the user's entries (`src/lib/recurring.ts`), whatever the bank adds to the name; two months need the same amount, a varying bill three; a habit (groceries every Sunday) is not a bill, and one that stopped is forgotten. It says when a steady price went up. Ticking shows money a month and a year, and days off the goal or months of runway; it only simulates. Closer AI answers «what subscriptions do I have?» with the same sums, computed by the app. 14 tests (`tests/recurring.test.ts`), and on the live app, computer and phone (`npm run e2e:live`): $1,318 a month, $29 back, 6 days earlier |
| UC-40 | 100 | 100 | 100 | 100 | 100 | 100 | **100** | The offer comes from the median of the user's last four weeks in food, transport, shopping or fun, never rent or health (`src/lib/deal.ts`); it needs two whole weeks of history. One tap accepts it and one drops it; seven days later it says kept, missed or «can't tell» when fewer than four days were logged, and a miss halves the next cut. Closer AI proposes the same deal and only the user confirms it. The table is owner-only and refuses a deal with no cut (`npm run check:rls`). A new person imported a bank statement, accepted a deal, found it on the phone and dropped it there (`npm run e2e:account`); on the live app, computer and phone: `npm run e2e:live` |
| UC-41 | 100 | 100 | 100 | 100 | 100 | 100 | **100** | A service worker (`public/sw.js`) keeps the page and its files; the network goes first, so a new version always wins. Every change goes to a queue on the device and then to the cloud (`src/lib/sync.ts`), with an id chosen here and writes that can be repeated: an answer lost with the signal never saves twice. Sentences and questions are read by the local rules, and the screen says so; only receipt photos need the network. A queue never leaves with another person's session, a change the cloud refuses is reported, and signing out waits for a connection and deletes the copy. 17 tests (`tests/sync.test.ts`). A new person lost the signal, logged, closed and reopened the app, and her computer showed it once when it came back (`npm run e2e:account -- --flow=commuter`); on the live app, computer and phone, Chrome with the network cut (`npm run e2e:live`) |
| UC-42 | 100 | 100 | 100 | 100 | 90 | 100 | **98** | An hourly Amazon EventBridge rule (`infra/clock.yaml`) calls one route with its key; the clock (`src/lib/server/clock.ts`) takes each due reminder before sending, so a second run finds nothing, skips who already logged by their own calendar, and stays quiet if it is more than three hours late. The push is empty and signed (`src/lib/server/push.ts`); the words are on the phone. 15 tests (`tests/reminder.test.ts`), with clock changes in four time zones. A new person got one real notification through Chrome's push service and none after logging (`npm run e2e:account -- --flow=forgetful`). Not yet seen on a real iPhone, where Closer must be on the home screen |
| UC-43 | 100 | 100 | 100 | 100 | 90 | 100 | **98** | Weeks count from the day the goal started, so the card changes once every seven days and the demo tells the same week on any date. Rent and bills are said as planned, health is never something to cut, and a week with fewer than four days logged is not judged (`src/lib/week.ts`, tests in `tests/week.test.ts`). The model writes only the idea; one with a figure, a scolding or a money product is asked again, then replaced by the app's own. Checked on the live app, computer and phone (`npm run e2e:live`). In Spanish the idea is sometimes plain rather than clever |
| UC-44 | 100 | 100 | 90 | 90 | 100 | 100 | **97** | On the local stack, one person forgot the password and got back in from the email, was signed out on the other device, reused a dead link and was offered another, and signed in with a link opened in another browser with the goal still there; another one joined with no password at all (`npm run e2e:account -- --flow=lockedout`, in both ways the session travels). On the live app the screens and the answers are checked, computer and phone, without making an account (`npm run e2e:live`). The live app's sign-in email reached a real inbox (2026-12-27). Opened 90 minutes later, the link had expired and the screen had not said how long it lasts: now it lasts one hour, like the password one, and the screen says so (`--flow=late` opens one after 12 minutes). Missing: a link opened in time on the live app, up to a first real account. A sign-in link used twice ends on Amplify's own page, not on ours, and the shared sender sends at most 100 emails a day |
| UC-45 | 100 | 100 | 90 | 100 | 100 | 100 | **98** | On the local stack, with Chrome's virtual fingerprint reader, one person proved the email, turned it on, signed out and came back typing nothing, with the goal still there; another finger and a phone that never turned it on stayed out; a new password closed the fingerprint on every device, and taking a device off the list closed it too (`npm run e2e:account -- --flow=touch`). A stranger who opened an account with somebody else's email and kept a passkey in it was left outside once the owner chose a new password (`SECURITY.md`). On the live app the button and its answer are checked on both screens, which also proves the passkeys belong to that address (`npm run e2e:live`). Missing: a real finger on a real phone. A passkey belongs to one address: with a domain of our own, people would turn it on again |
| UC-46 | 100 | 100 | 100 | 90 | 100 | 100 | **98** | One tap is an answer, and the same screen can change it or add words for an hour with a key only it has. It keeps the answer, the language and whether it came from the demo or an account, never who or from where; emails and long numbers are taken out of the words. Only the server's role reaches the table (`check:rls`), one visitor has 20 a day and everybody together 1,000 (`tests/opinion.test.ts`), and our own live checks are filed apart. If it cannot be saved, it says so. `npm run opinions` reads them. Verified stays at 90 until people other than us have used it. |
| UC-47 | 100 | 100 | 100 | 90 | 100 | 100 | **98** | One tap opens Google's page; it asks for the name, the email and the picture, nothing sensitive. Leaving Google's page, or any refusal, comes back to Closer with a sentence and the other ways in still there, in both languages (`tests/arrival.test.ts`). An email that somebody else signed up with and never proved is not joined: the screen offers a link instead (`tests/auth-config.test.ts`, `SECURITY.md`). `npm run e2e:live` opens Google's real page, computer and phone, and checks that Google accepts Closer; it never signs anyone in. Verified stays at 90 until a person has signed in with Google on the live app. A pull request's own page has another address, so Google does not work there |
Average after: **100 / 100** over 36 use cases (before: 76 over 18; UC-19, light mode, and
UC-20–27 — accounts, transfers, value updates, labels, charts, agent actions, investing basics and
demo links — UC-28, the share card, and UC-29–35, the family and startup modes with today's tips, were added on 2026-12-14 and 2026-12-15). The last gaps closed with the first deploy
(2026-12-15): `npm run smoke:ai -- https://preview-fm62--closer.amplify.app` passed 12/12 live
(parse, income, receipt, categorizer, the agent's answer, a transfer, investing basics and the CFO),
and `check:rls` and the backend round trip passed against the preview. The same three checks passed
again against production, https://closer.amplify.app, the same day.

On 2026-12-19 UC-37, logging by voice, was added at 97 until it is tried with a real microphone;
the average over 37 use cases is **99.9 / 100**, with 36 at 100.
On 2026-12-23 UC-38, importing a bank statement, was added: **99.9 / 100** over 38 use cases, with 37 at 100.
On 2026-12-24 UC-39, what repeats every month, was added: **99.9 / 100** over 39 use cases, with 38 at 100.
On 2026-12-26 UC-40, the deal of the week, was added: **99.9 / 100** over 40 use cases, with 39 at 100.
The same day UC-41, working without a connection, was added: **99.9 / 100** over 41 use cases, with 40 at 100.
And UC-42, the daily reminder: **99.8 / 100** over 42 use cases, with 40 at 100.
On 2026-12-27 UC-43, the week told without asking, was added: **99.8 / 100** over 43 use cases, with 40 at 100.
And UC-44, getting back in from the email: **99.8 / 100** over 44 use cases, with 40 at 100.
On 2026-12-28 UC-45, opening it with a fingerprint or a face, was added: **99.7 / 100** over 45 use cases, with 40 at 100.
On 2026-12-30 UC-46, saying what you think of it, was added: **99.7 / 100** over 46 use cases, with 40 at 100.
On 2027-01-01 UC-47, starting with Google, was added: **99.7 / 100** over 47 use cases, with 40 at 100.
