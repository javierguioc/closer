# Closer — global document

> **Your road to your first million.** Pick a goal that matters (your first $1,000,000, your
> own home, a safety net for your family), log what you spend in plain words or with a photo,
> and Closer tells you every day how far you are, how long your streak is and when, at your
> pace, you will get there.

Built for the AWS **Amplify Your Ideas** competition (Dec 7, 2026 – Jan 15, 2027), category
`#daily-life-enhancement`. Open source (MIT). Everything runs on AWS: Amplify Gen 3 is the core
(hosting, Postgres, sign-in, Data API, row level security); Amazon Bedrock is the AI.

## 1. The problem and the user

**Valentina, 27, Bogotá.** She earns in pesos, pays with cash, card and transfers, and every
month ends with the same question: *where did the money go?* Budget apps ask her for discipline
she doesn't have time for, and none of them tells her the only thing she cares about: **how far
is my dream, today?**

Expense trackers are boring because they look backwards. Closer looks **forward**: every peso
you don't spend is a step towards the goal, and the app shows that step.

## 2. The hooks (why people come back every day)

| Hook | What the user sees |
|---|---|
| **North Star goal** | «My first $1,000,000», «My own home», «Safety net», «Dream trip» or your own; amount, currency, date |
| **Distance today** | A big ring: «You're **23.4%** of the way. Today you got **$18,000** closer» |
| **Arrival forecast (ML)** | «At your pace you arrive in **March 2029**», with a confidence band; it moves as you do |
| **Streak** 🔥 | Days in a row you logged and stayed under your daily allowance; one missed day a week is forgiven; milestones at 3, 7, 30, 100 |
| **Shortcuts** | «Skip one delivery a week → arrive **4 months earlier**»: a slider that recomputes the date |
| **Log like you talk** | «almuerzo 25 mil y uber 12k» → two expenses, categorized; or a photo of the receipt |
| **Closer AI agent** ✨ | «lunch 14 on my card», «move 200 to savings», «my bitcoin is worth 2,400», «what's my net worth?»: it answers from *your* numbers and proposes actions you confirm with one tap; investing basics as education, never advice |
| **Net worth** | Every account (bank, savings, cash, investments, crypto, cards, loans) in one number, with transfers and value updates |
| **Insights** | Spending by month and category, last 30 days vs. allowance, income vs. spending, net worth over time, projection to the goal |
| **Give-back pledge** | At every 10% milestone you choose to give 1% to a cause you pick: your **impact meter** grows with your goal |

The give-back pledge is a promise the user makes to themselves and tracks in the app; Closer
never moves money.

## 3. Architecture

```
Browser (Next.js, React)          Amplify Gen 3 (Basic plan, $0)          Amazon Bedrock
 ├─ dashboard, goal, streak  ──►   ├─ hosting (SSR + API routes)  ──►      ├─ Nova Lite: Closer AI agent, «25 mil»
 ├─ accounts, net worth, charts   ├─ sign-in (email + password)           ├─ Nova Lite (vision): read receipts
 ├─ log by text / photo / agent   │                                       │
 └─ demo mode (no sign-up)        ├─ Postgres + Data API (RLS)            └─ Titan Embeddings v2: categorize
                                  └─ pgvector: category memory
```

- **Data**: Postgres tables `goals`, `expenses`, `incomes`, `pledges`, `category_memory`, each
  with grants, row level security and owner-only policies (`migrations/`). The browser talks to
  the Data API with the publishable key and the user's session; RLS keeps each user in their
  own rows.
- **AI** (server-side only, `src/app/api/ai/*`): every route checks the signed-in user (or the
  demo session), caps calls per user and day, and goes through one port (`src/lib/ai/port.ts`)
  with two adapters: Bedrock (AI SDK) and a deterministic local one for tests and offline dev.
  The model is configuration, never code.
- **ML**:
  1. *Categorizer*: Titan Text Embeddings v2 turns «almuerzo en el corrientazo» into a vector;
     the nearest of the user's past expenses (pgvector) or of the category prototypes decides.
     It learns from every correction.
  2. *Forecast*: an exponentially weighted regression of daily net savings gives the arrival
     date and a confidence band (`src/lib/forecast.ts`, pure TypeScript, unit tested).
- **Demo mode**: «Try it as Alex» runs on invented data in the browser (no sign-up), so judges
  can use it in one click; its AI calls have their own small daily cap.

## 4. Cost (for the article)

| Part | Cost |
|---|---|
| Amplify Gen 3, Basic plan | $0 (hosting, Postgres, sign-in, Data API) |
| Bedrock, Nova Lite | ≈ $0.01 per active user per month (30 chats) |
| Bedrock, Titan Embeddings v2 | ≈ $0.0001 per user per month |
| Total during the competition | expected under $5, covered by new-account credits |

Measured numbers replace these before submitting.

## 5. Competition checklist

- [x] Agent Toolkit for AWS with the `aws-amplify` skill installed (`docs/proof/`)
- [ ] App on Amplify Gen 3, Basic plan, live at a public URL through Feb 12, 2027
- [ ] Public GitHub repo, MIT license, README that lets anyone run it
- [x] Demo video < 3 min ([on YouTube](https://youtu.be/YJ6lNboz3CU)), says the competition's name, `#AWSAmplifyCompetition` first in the description
- [ ] Article 500+ words on Builder Center: problem, aha, tip, lessons, cost, category, links
- [ ] Tag `#daily-life-enhancement`
- [ ] Original, never published before (new repo; no code or data from private projects' history)

## 6. Rules for this repo

- English code and commits; the app in **English and Spanish** (English by default).
- No real personal data anywhere: demo and tests use invented people.
- No secrets in the repo (`.secrets/`, `.env*` are ignored). The publishable key is the only key
  that reaches a browser.
- Every table: grants, RLS and policies in its own migration. Never disable RLS.
- Keep the Basic plan's allowances in mind: build locally, deploy on purpose.
