# Closer: I turned my expense tracker into a money agent that tells me how close I am

*Draft for the AWS Builder Center article — «Amplify Your Ideas» competition,
category #daily-life-enhancement. Fill the bracketed parts after the first deploy.*

## The problem: expense trackers look backwards

Every budgeting app I tried asked me the same thing: *what did you spend?* I answered for two
weeks, saw a pie chart of my past, and stopped. Knowing that I spent $412 on food last month
didn't change how I felt this morning. What I wanted to know was simpler and more human: **how
far am I from the thing I'm saving for, and did today get me closer?**

That question is the whole product, and it isn't only personal. A family saving for its first home
asks it. So does a founder watching the bank balance: *how many months do we have left?* **Closer**
asks you for one goal — your first million, a home, getting out of debt, or 18 months of runway —
and every day shows how far you are, how much closer today got you, tips from your own numbers, and
the day you'll arrive.

## What it does

- **Closer AI, a money agent.** You talk to it like a friend: *"lunch 14 and uber 9 on my
  card"*, *"move 200 from checking to savings"*, *"my bitcoin is worth 2,400 now"*, *"what's my
  net worth?"*. It answers from your own numbers and proposes **actions** — log these expenses,
  make this transfer, create this account, update that value — that you confirm with one tap. It
  speaks English and Spanish, including Latin American money words like *"25 mil"* or
  *"3 lucas"*.
- **Every account, one net worth.** Bank, savings, cash, investments, crypto, credit cards and
  loans, with transfers between them. A transfer never changes your net worth or your goal; it
  only changes where the money sits. A market move is a *value update*, not spending.
- **Charts and a forecast.** Spending by month and by category, the last 30 days against your
  daily allowance, income against spending, net worth over time, and a projection to your goal
  with a confidence band.
- **Three modes, one engine.** *For me*, *for my family* (shared goals, spending by person with
  `#name` labels) and *for my startup*: runway, burn, MRR, CAC, LTV, payback and the cap table with a
  dilution simulator, and Closer AI answering like a CFO — *"you have 14.8 months of runway; cut
  $4,061 a month of burn to reach 18"*. Startups get funded to build, not to run out of cash.
- **Today's tips.** Two or three recommendations from your own numbers every day: a category that
  grew, a card to pay off, an emergency fund that's too thin, a payback period that's too long.
- **Hooks that make you come back.** A daily streak, milestones every 10 % with confetti, a
  "spend $15 less a day → arrive 36 days earlier" slider, and a **give-back pledge**: at every
  milestone, a share goes to a cause you chose. Getting richer should make your neighbourhood a
  little richer too.
- **A demo anyone can open.** "Try it as Alex" loads an invented person, 74 days into saving for
  a down payment, with seven accounts. No sign-up, nothing saved to a server. A link opens it
  directly: `/?demo`, `/?demo&tab=wealth`, `/?demo&agent`.

## How it's built on AWS

**AWS Amplify Gen 3 is the core.** One `amplify.jsonc` gives the app hosting with server
rendering, a managed Postgres database with a Data API, email and password sign-in, and
**row-level security**: every table (goals, entries, accounts, quiet days) has owner-only
policies, and a trigger refuses an entry that points at someone else's account. I developed
against the local Amplify stack in Docker, and `npm run check:rls` creates two throwaway users
and proves each one only sees its own rows.

**Amazon Bedrock is the brain.**

- *Amazon Nova Lite* reads plain words and receipt photos, and powers the agent.
- *Titan Text Embeddings v2* is the categorizer. It compares each new expense first with your
  own past entries — so it learns from every correction — and then with category prototypes.

**The agent never touches your data.** The model returns a short answer plus a JSON list of
proposed actions. The server checks every action before you see it: only your own account ids,
amounts that make sense, categories and account kinds from a fixed list, at most six. Only your
tap runs an action.

**The forecast is a small model in plain TypeScript.** It is an exponentially weighted estimate
of your daily net savings with a 14-day half-life, plus its spread and a 90 % band. It is honest
about early estimates and covered by unit tests.

**No lock-in to one model.** The AI sits behind a port with two adapters: Bedrock, and an
offline rules engine. The rules engine runs the tests, local development, and the fallback when
Bedrock fails, so the app degrades instead of breaking.

I built it with the **Agent Toolkit for AWS** and its `aws-amplify` skill, which drove the
backend setup, the migrations, the local stack and the deploy.

## What it costs

| Part | Cost |
|---|---|
| Amplify Gen 3, Basic plan (hosting, Postgres, sign-in, Data API) | $0 |
| Bedrock, Nova Lite (≈30 agent messages per active user per month) | ≈ $0.01 per user per month |
| Bedrock, Titan Text Embeddings v2 | ≈ $0.0001 per user per month |
| **Total for the competition period** | **[fill in from the Billing console]** |

Spend is capped per user and per demo visitor each day, so a viral demo can't run up a bill.

## What I learned

- **A forward-looking number beats a backward-looking chart.** "+$117 closer today" is the
  sentence people repeat.
- **Agents should propose, not act.** Confirm cards cost one tap and remove a whole class of
  "the AI did something weird" failures.
- **Owner-only security is a schema decision, not a UI decision.** Writing the policies first
  made every later feature — accounts, transfers — safe by default.

## Try it

**Live:** https://preview-fm62--closer.amplify.app · **Code (MIT):** https://github.com/javierguioc/closer ·
**Video:** [link]

#AWSAmplifyCompetition #daily-life-enhancement
