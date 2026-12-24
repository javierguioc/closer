# Closer: don't just track expenses, get closer

*AWS Builder Center article for the «Amplify Your Ideas» competition. Category:
**#daily-life-enhancement**. Live app, code and video are linked at the end.*

## Overview: what I built, why it matters, and the problem it solves

Every budgeting app I tried asked me the same question: *what did you spend?* I answered it for two
weeks, looked at a pie chart of my past, and stopped. Knowing that I spent $412 on food last month
didn't change how I felt that morning. The question I actually cared about was simpler: **how far am
I from the thing I'm saving for, and did today get me closer?**

That gap has a name. Psychologists call it the **goal-gradient effect**: we push harder the closer
we see ourselves to a goal (Hull, 1932; Kivetz, Urminsky and Zheng, 2006, with coffee-shop loyalty
cards). Expense trackers hide the goal behind the past. **Closer** puts it first.

You pick one goal: a home, your first million, getting out of debt, or 18 months of runway for a
startup. Then you tell **Closer AI** what you spend, move and own, the way you'd tell a friend:
*"lunch 14 and uber 9.50 on my card"*, *"move 200 to savings"*, *"almuerzo 25 mil y uber 12k"*. You can
type it, say it out loud (the browser's own speech recognition, so no extra service or cost), or snap
the receipt. Every day it shows:

- **How far you are and how much closer today got you.** A ring with your percentage, and a
  sentence like *"$125.57 closer today"*. After you log, it says what the entry did: *"Added. Now
  $102.07 closer today (before $125.57)"*.
- **The day you arrive**, with a 90 % range, and a shortcut slider: *spend $15 less a day and arrive
  92 days earlier*.
- **Every account in one net worth**: bank, savings, cash, investments, crypto, cards and loans.
  A transfer moves money between accounts without changing your progress.
- **Today's tips from your own numbers**, a streak that rent and bills never break, and a give-back
  pledge at every 10 % milestone.
- **Your bank's CSV, without giving it away.** Import a statement and check every line. It is read in
  the browser and never uploaded, not even to the AI. What would count twice arrives unticked: a
  purchase you already logged, a card payment, the pay your goal already includes.
- **What you pay every month, found for you.** Rent, streaming, the phone: Closer spots what repeats in
  your own entries, with nothing to set up. Tick what you could live without: *"$29 a month back, $348 a
  year · you arrive 6 days earlier"*. It's a rule, not a model, so the sums are exact.
- **Three modes on one engine.** *Me*; *my family*, with one shared goal and spending by person
  through `#name` labels; and *my startup*, with runway, burn, MRR, CAC, LTV:CAC, payback and the cap
  table, where Closer AI answers like a CFO: *"ten percent off payroll gets you to 18 months"*.

It speaks English and Spanish, including Latin American money words (*25 mil*, *3 lucas*, *1,5
millones*), because that's how people in Colombia and Mexico actually talk about money.
Anyone can try it in one click as **Alex**, an invented person 74 days into saving for a down
payment. There's no sign-up, and nothing is saved to a server.

## How it's built on AWS

**AWS Amplify Gen 3 is the whole backend.** One `amplify.jsonc` gives the app:
- hosting with server rendering for the Next.js 16 app;
- a managed **Postgres** database behind a Data API;
- email and password **sign-in**;
- **row-level security**.

Every table has owner-only policies: goals, entries, accounts and quiet days. A trigger refuses an
entry that points at someone else's account. I developed against the local Amplify stack in
Docker. `npm run check:rls` signs up two throwaway users and proves that each one sees only its own
rows.

**Amazon Bedrock does the AI, through one port.**
- **Amazon Nova Lite** turns plain words and receipt photos into entries, and powers the agent.
- **Amazon Titan Text Embeddings v2** remembers your corrections. A new expense is compared first
  with your own past entries, so the category you chose last time wins next time.
- The AI sits behind an interface with two adapters: Bedrock, and an offline rules engine. The rules
  engine runs the tests and local development, and it takes over if Bedrock fails, so the app
  degrades instead of breaking. Changing the model is configuration, not code.

**The agent proposes; you confirm.** The model returns a short answer plus a JSON list of proposed
actions: log these, transfer that, create an account, update a value. The server keeps only valid
actions (your own account ids, sane amounts, known kinds, at most six), and nothing runs until you
tap Confirm. The figures it quotes are computed by Closer, not by the model.

**The forecast is a small model in plain TypeScript.** It is an exponentially weighted estimate of
your daily net saving, with a 14-day half-life, its spread and a 90 % band. It calls itself an early
estimate under 7 days of history.

The **/architecture** page of the live app has the diagram, the clean-architecture layers and the
trade-offs behind each decision.

## The aha moment

The first live run against Bedrock read a **$17.50 receipt as $1,750**. The prompt said amounts were
"whole units", so Nova Lite dropped the decimal point. The same run filed *"corrientazo donde doña
Rosa"*, a set lunch at a neighbourhood place, under the wrong category, even though I had corrected
that exact place before.

I measured instead of guessing. Titan scored the new note **0.55** against my own past entry and only
**0.15** against the category "food". My rule only trusted my history above 0.82, so the correction
was thrown away. Two fixes, each with a test:
- receipts keep their cents;
- your own history wins when it is clearly closer than any category.

A deploy later, both were live. **The aha: the user's past corrections are a better signal than any
general category.** "Learns from you" became a measured rule instead of a slogan.

This week I went further. I wrote `scripts/eval-parse.mjs`: 25 labelled sentences with 42 expenses
and incomes, in English and Spanish, sent to the live app.
- **The first run scored:** 95 % of amounts, 93 % of expense-or-income, 83 % of categories.
- **The misses:**
  - "donated 25" came back as income;
  - "tacos 85 pesos" came back as 8,500;
  - "droguería" (pharmacy) and "mercado" (groceries) came back as shopping.
- **The cause:** the general category vectors were overruling a model that was right. Now they only
  decide when the model is unsure, and income needs a word that says money came in.
- **The second run scored:** 98 % of amounts and 91 % of categories. One more fix taught the prompt
  Latin American words ("mercado" means groceries, "droguería" a pharmacy). **The third run:**
  42 out of 42.
- **A fair test:** a perfect score on the set I tuned against proves little. So I wrote 15 new
  sentences after the fixes: tips, "me consignaron el sueldo", "matrícula de la universidad". On
  that held-out set, 100 % of amounts and of expense-or-income were right, and 95 % of categories.
  The one miss was "a birthday gift" filed as giving instead of shopping, and either answer is
  defensible.
- **With a real user's history:** the app always sends the user's own past entries, and the same
  sets scored 100 % with them, the birthday gift included, because that history files a gift as
  shopping.
- **What the eval missed:** a correction no longer stuck. The tuned model was so sure (0.95) that a
  past note the user had re-filed (0.55 similar) never beat it, so "dinner at Rosa's" went back to
  food right after the user moved "Lunch at Rosa's" to fun. Now a clear match in your own history
  wins over the model, and the app says so on the entry: "Learned from your «Lunch at Rosa's»".

Then I stopped testing sentences and tested the app. `scripts/e2e-live.mjs` opens a real Chrome, walks
24 journeys on a computer and a phone (20 on the first run), and checks the figures on screen. The first run passed 38 of 51
checks. Three of the bugs it led to could never show up in a unit test:
- **A proposal with no Confirm button.** "Lunch 14 and uber 9 on my card" came back with its proposal
  only 3 times out of 8. Nova Lite wrote the right JSON and closed it with `]` instead of `}`, so my
  parser threw the whole action away and kept the sentence that says "would you like to confirm?".
  The parser now closes what is open. If an answer asks for a yes and carries no action, the rules
  engine's own reading takes its place. After the fix, 40 out of 40 commands came with their button.
- **A correction forgotten under load.** Titan embeds one text per call, and my account allows 60 calls
  a minute. I was sending the 15 categories plus up to 60 past notes, so one sentence on a cold server
  could use up the minute. Now the category vectors ship with the app, only the past notes that could
  change the answer are compared (8 at most), and if Titan is busy, matching words decide.

- **"I've added the transfer", with nothing to confirm.** One run failed on *"Move 200 from checking to
  savings"*, so I sent it 60 more times: about 1 answer in 60 claimed the money had moved and carried no
  action. Nothing had moved, but a money app can't say that. Now an answer without an action can't claim
  one, and an order to transfer always gets its button: 240 out of 240 after the fix.

The last run: **72 of 72 checks, in 16 seconds**. The lesson: **count the calls, not the tokens.** The
bill was a few cents, and the quota was still the thing that broke.

## A tip for the builder community

**Make your AI propose, and let your code decide.**
- Ask the model for JSON actions and validate every field on the server.
- Have the app compute the numbers, and let the model add only the words.
- Show a Confirm card.

It costs the user one tap, and it removes a whole class of "the AI did something weird" bugs. It
also makes the AI testable, because you can unit-test the validator with mock models and no network.
`tests/bedrock.test.ts` does that with a tiny hand-made vector space, so the categorizer's rules are
checked in milliseconds.

**The resource that helped most** was the **Amplify skill of the Agent Toolkit for AWS**. It drove
the backend setup, the migrations, the local Docker stack and every deploy. A production deploy
takes under a minute; the last one measured `real 0m44.6s`.

## What I learned, and what I would do differently

- **A forward-looking number beats a backward-looking chart.** "$125.57 closer today" is the line
  that sticks.
- **Owner-only security is a schema decision, not a UI decision.** I wrote the row-level policies
  first, so every later feature (accounts, transfers, family members) was private by default.
- **Measure the AI the way you test code.** The labelled evaluation found four real bugs in an hour
  that 200 unit tests had not.

What I'd do differently:
- I'd write that evaluation on day one, before tuning any prompt.
- I'd start with one persona and add family and startup modes later. Three modes on one engine
  worked, but they tripled the demo data to keep consistent.
- I'd record the demo video from the first deploy, because a scripted recording of the live app
  catches UI bugs a screenshot never shows.

## What it costs to run

Closer runs on the **AWS Amplify free tier (Basic plan)**. Hosting, Postgres, sign-in and the Data
API cost **$0**. The only metered part is Bedrock:

| Part | Price | Per active user per month |
| --- | --- | --- |
| Nova Lite: about 30 agent messages (≈2,500 tokens in, 200 out each) plus 60 logs | $0.06 / $0.24 per 1M tokens in / out | ≈ $0.007 |
| Titan Text Embeddings v2: about 60 notes | $0.02 per 1M tokens | < $0.0001 |
| **Total** | | **≈ $0.01** |

That is about **$1 a month for 100 active users, $10 for 1,000 and $100 for 10,000**, before the
Amplify plan limits. Spend can't run away, for three reasons:
- each signed-in user gets 80 AI calls a day;
- each demo visitor gets 30, and the whole demo 1,500;
- an AWS Budgets alarm watches the account.

**Billed so far** (AWS Cost Explorer, December 1–19, with every live check, evaluation and demo
visit included):

| Part | Billed |
| --- | --- |
| Amplify: hosting, Postgres, sign-in, Data API | **$0.00** |
| Bedrock: Nova Lite and Titan, every AI call | **$0.02** |
| Making the video: Amazon Polly (narration) and Amazon Transcribe (the caption check) | $0.28 + $0.34 |

The app itself has cost **two cents** so far. The AWS account is shared with another project of
mine, so its other charges are left out.

## Security, privacy and honest limits

- **Your data is yours.** Every table is owner-only, and `check:rls` proves it against the real
  backend.
- **Closer never moves real money.** It never connects to your bank, and it can't move money: a
  transfer is a record you confirm.
- **The AI sees less than you might think.** Closer AI receives only numbers the app computed
  (totals, categories, balances, dates), never your raw history.
- **Investing answers are general education, never advice.** The app strips any figure the model
  invents, removes praise such as "great plan", and ends with "this is not financial advice".
- **What's not built yet:**
  - there are no bank connections: you import a CSV, or tell Closer;
  - family mode shares one goal inside one account, not across several sign-ins.
- **Proof:**
  - 259 automated tests on every push;
  - 12/12 live AI checks (`npm run smoke:ai`);
  - 72/72 checks in 24 journeys through the live app (`npm run e2e:live`);
  - no WCAG 2.2 AA problem found by axe-core on 72 live screens;
  - the labelled evaluation (`docs/proof/`);
  - 38 of 39 use cases tried by hand on the live app (`docs/USE-CASES.md`); voice is the one left.

## Category

**#daily-life-enhancement.** Money decisions happen every day, and Closer turns each one into a
visible step toward something you want.

## Try it

- **Live app:** https://closer.amplify.app. Use **Try it as Alex**, or open `/?demo=family` or
  `/?demo=startup`.
- **Code (MIT):** https://github.com/javierguioc/closer
- **Demo video (under 3 minutes):** {{VIDEO}}

#AWSAmplifyCompetition #daily-life-enhancement
