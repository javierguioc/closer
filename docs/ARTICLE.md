# Closer: don't just track expenses, get closer

*AWS Builder Center article for the «Amplify Your Ideas» competition. Category:
**#daily-life-enhancement**.*

**Try it now, no sign-up:** https://closer.amplify.app · **Code (MIT):**
https://github.com/javierguioc/closer · **Video (under 3 minutes):** linked on submission

![Closer on a computer: 31.0 % of the way to a down payment, $125.57 closer today, and the date it arrives](screenshots/today.jpg)

## Overview: what I built, why it matters, and the problem it solves

I'm Javier, a software engineer, and I wanted to manage my money better. Should I travel, buy an
apartment, or invest? Expense trackers answer a different question: *what did you spend?* Mine was
simpler: **how close am I to the thing I'm saving for, and did today get me closer?** So I built
Closer.

There is a name for why that matters, the **goal-gradient effect**: we push harder the closer we
see ourselves to a goal (Hull, 1932; Kivetz, Urminsky and Zheng, 2006, with coffee-shop loyalty
cards). Expense trackers hide the goal behind the past. **Closer** puts it first.

You pick one goal: a home, your first million, getting out of debt, 18 months of runway. Then you tell
**Closer AI** what you spend, the way you'd tell a friend: *"lunch 14 and uber 9.50 on my card"*,
*"move 200 to savings"*, *"almuerzo 25 mil y uber 12k"*. Type it, say it, or snap the receipt. Back
comes:

- **How much closer today got you.** *"$125.57 closer today."* Log lunch, and it says what lunch did:
  *"Now $102.07 closer today."*
- **The day you arrive**, with a 90 % range. *Spend $15 less a day and arrive 92 days earlier.* You can
  move that slider on the front page, before signing up for anything.
- **What you pay every month, found for you.** Rent, streaming, the phone: nothing to set up. Tick what
  you could live without: *"$29 a month back, $348 a year · you arrive 6 days earlier"*.
- **A deal, not a lecture.** *"A usual week of food costs you $117. Keep this one to $90."* You accept, Closer follows it for seven days, tells you how it ended, and adapts the next one.
- **It works with no signal.** Open it in the subway and log what you spent. It waits on your phone and is saved once, when the connection is back.
- **It reminds you only when you forget.** Pick an hour. If you have not logged by then, your phone tells you once. Amazon EventBridge keeps the time, and the notification never shows an amount.
- **Every account in one net worth**, and your bank's CSV imported **without uploading it**: the
  browser reads the file, and what would count twice arrives unticked.
- **Three modes on one engine:** *me*; *my family*, with spending by person; and *my startup*, where
  Closer AI answers like a CFO about runway, burn and the cap table.

It speaks English and Spanish, including the money words people in Colombia and Mexico actually use
(*25 mil*, *3 lucas*, *1,5 millones*).

## How it's built on AWS

**AWS Amplify Gen 3 is the whole backend.** One `amplify.jsonc` gives the app hosting with server
rendering for Next.js 16, a managed **Postgres** database behind a Data API, email **sign-in** and
**row-level security**. Every table has owner-only policies, and a trigger refuses an entry that points
at someone else's account. `npm run check:rls` signs up two throwaway users and proves each one sees
only its own rows.

**Amazon Bedrock does the AI, through one port.** Is the model worth it? The same 88 sentences, on the same
day: rules alone understood 52 completely, the live app 85 ([proof](proof/why-ai.md)).

- **Amazon Nova Lite** turns plain words and receipt photos into entries, and powers the agent.
- **Amazon Titan Text Embeddings v2** remembers your corrections: a new expense is compared with your
  own past entries first, so the category you chose last time wins next time.
- An offline rules engine implements the same interface. It runs the tests, and it takes over if
  Bedrock fails, so the app degrades instead of breaking.

**The agent proposes; you confirm.** The model returns a short answer plus a JSON list of actions. The
server keeps only the valid ones (your own accounts, sane amounts, known kinds, at most six), and
nothing runs until you tap Confirm. The figures it quotes are computed by Closer, not by the model.

![Closer AI proposes a $200 transfer and waits for Confirm](screenshots/agent.jpg)

**The forecast is a small model in plain TypeScript:** an exponentially weighted estimate of your daily
net saving, with a 14-day half-life and a 90 % band. The [/architecture](https://closer.amplify.app/architecture)
page has the diagram and the trade-off behind each decision.

## The aha moment

The first live run against Bedrock read a **$17.50 receipt as $1,750**. The same run filed *"corrientazo
donde doña Rosa"*, a set lunch at a neighbourhood place, under the wrong category, even though I had
corrected that exact place before.

I measured instead of guessing. Titan scored the new note **0.55** against my own past entry and only
**0.15** against the category "food". My rule trusted my history only above 0.82, so it threw the right
answer away. **The aha: a user's past corrections are a better signal than any general category.**
"Learns from you" stopped being a slogan and became a measured rule.

So I measured everything else too, and each time I looked somewhere new, I found something broken:

| What I checked | What it found | After the fix |
| --- | --- | --- |
| 25 labelled sentences, English and Spanish, sent to the live app | Categories right 83 % of the time: "donated 25" was income, "tacos 85 pesos" was 8,500 | 98 %, and 95 % on 15 sentences it had never seen |
| 28 more, typed the way people type: slang, typos, accents | 16 right: "gané 500 mil" (I earned 500,000) was an **expense**, because `\b` in a JavaScript regex does not see the end of a word after an accent | 28 out of 28, and 19 of 20 new ones |
| "Lunch 14 and uber 9 on my card", again and again | The Confirm button came 3 times out of 8: the model closed its JSON with `]` instead of `}` | 40 out of 40 |
| "Move 200 from checking to savings", 60 times | About 1 answer in 60 said *"I've added the transfer"* and proposed nothing | 240 out of 240 |
| 48 fixed questions to Closer AI, three times each | 26 right every time. A plan was logged as spent, and to someone who wrote that they no longer wanted to live, it proposed **paying the card** | 48 out of 48; that person now gets a help line, written by code, never by a model |
| A sentence spoken into a real Chrome | Voice had **never worked** on the live app | It hears, splits and files both expenses |

The last one is my favourite. Voice logging had unit tests, and I had tried it with a stand-in for the
speech recognizer. Nobody had asked the real one. My own security header said `microphone=()`: *no page
may use the microphone, not even this one*. No error in the logs, nothing red in CI. It only showed when
a script opened the live site, gave Chrome a recording for a microphone and waited for the words to
appear. **A security header is code:
test what it allows, not only what it blocks.**

That script, `npm run e2e:live`, now walks 42 journeys on a computer and a phone and checks the figures
on screen, not just that pages load: **142 of 142 checks, in 43 seconds**.

## A tip for the builder community

**Make your AI propose, and let your code decide.**

1. Ask the model for JSON actions, and validate every field on the server.
2. Have the app compute the numbers; let the model add only the words.
3. Show a Confirm card.

It costs the user one tap and removes a whole class of "the AI did something weird" bugs. It also makes
the AI testable: the validator runs against mock models, with no network, in milliseconds.

I learned rule 2 twice. For the weekly summary I asked the model to retell my own correct sentences. It kept
every amount and changed what they meant: a week that brought you $821.66 closer became "you earned an extra
$821.66". Checking the numbers would not have caught it. Now the code writes every line with a figure, and the
model does what code can't: it looks at what you bought and gives you one idea, with no numbers in it.

And **count the calls, not the tokens.** Titan embeds one text per call, and my account allows 60 calls a
minute. One sentence on a cold server could use them all. The bill was cents; the quota was what broke.
Now the category vectors ship with the app, and at most 8 past notes are compared.

**The resource that helped most** was the **Amplify skill of the Agent Toolkit for AWS**. It drove the
backend setup, the migrations, the local Docker stack and every deploy
([proof of the install](https://github.com/javierguioc/closer/blob/main/docs/proof/agent-toolkit-install.txt)).
A production deploy takes under a minute.

## What I learned, and what I would do differently

- **A forward-looking number beats a backward-looking chart.** "$125.57 closer today" is the line that
  sticks.
- **Owner-only security is a schema decision, not a UI decision.** I wrote the row-level policies first,
  so every later feature was private by default.
- **Unit tests prove the code; only the live app proves the product.** 200 unit tests were green while
  voice was dead.
- **Try your safety net before you need it.** I turned Amplify's auto-promote off, to check each version before
  anyone saw it. I broke a word on purpose, and the release did stop, but for another reason: Closer AI had
  no permission to call Bedrock. A build made with auto-promote off did not get it, not even after promoting
  it. Now a release passes every live check on the preview first, and the broken word stops there.

What I'd do differently: write the AI evaluation and the live walk-through on day one, before tuning any
prompt. And start with one persona; three modes on one engine worked, but they tripled the demo data to
keep consistent.

## What it costs to run

Hosting, Postgres, sign-in and the Data API run on the **AWS Amplify free tier (Basic plan): $0**. The
only metered part is Bedrock, and I stopped guessing it: every AI call writes one log line with its wait,
who answered (the model or the stand-in rules), its tokens and its price. Never the text, the amounts or
the person. These are averages from 96 calls to the live app on December 27:

| What a person does | A call costs | Times a month | A month |
| --- | --- | --- | --- |
| Logs in a sentence | $0.000055 | 60 | $0.0033 |
| Asks Closer AI | $0.000111 | 30 | $0.0033 |
| Reads a receipt photo | $0.000162 | 4 | $0.0006 |
| Gets the week's idea | $0.000020 | 4 | $0.0001 |
| **One active person** | | | **$0.0073** |

What if it grows?

| Active people | Bedrock, at the measured rate | Amplify plan | Everything, a month |
| --- | --- | --- | --- |
| Today | cents | Basic, $0 | **cents** |
| 100 | $0.73 | Pro, $20 + $6.50 | **≈ $27** |
| 1,000 | $7.33 | Pro, $20 + $6.50 | **≈ $34** |
| 10,000 | $73.28 | Pro Plus, $45 + $13 | **≈ $130** (1.3 cents a person) |
| 100,000 | $732.84 | past the published plans' requests | Bedrock alone; the rest needs a load test |

Bedrock is measured; the plan is worked out from [Amplify's prices](https://aws.amazon.com/amplify/pricing/) for a
backend that never sleeps (730 hours, at half a unit up to 1,000 people and a whole one at 10,000). Basic is
enough while the backend is awake under 200 hours a month; past that it pauses, it never bills.

It can't run away: a signed-in user gets 80 AI calls a day, a demo visitor 30, the whole
demo 1,500, and an AWS Budgets alarm watches the account.

**Billed for the app by AWS Cost Explorer, December 1–19**, every live check, evaluation and demo visit
included: **$0.02**, all of it Bedrock. Narrating and captioning the video with Amazon Polly and Amazon
Transcribe cost another $0.62.

## Security, privacy and honest limits

- **Your data is yours.** Every table is owner-only, checked with two test users on a running backend.
- **The AI sees less than you might think:** what you type, the totals the app computed, the names of
  your accounts and largest payments, and a few past notes to match a category. Never your whole history.
- **Closer never moves real money** and never connects to your bank. A transfer is a record you confirm.
- **Investing answers are education, not advice.** The app strips any figure the model invents and says
  so at the end.
- **Not built yet:** bank connections, and a family goal shared across several sign-ins.

**Proof you can run:** more than 450 automated tests on every push; 142 live checks in 42 journeys; 13 live AI
checks (`npm run smoke:ai`); a load test with 100 simulated visitors at once, over 10,000 requests and none failed; no WCAG 2.2 AA problem found by axe-core on 80 live screens; and the AI
evaluation, with its first, bad scores, in [`docs/proof/`](https://github.com/javierguioc/closer/tree/main/docs/proof).

## Category

**#daily-life-enhancement.** Money decisions happen every day. Closer turns each one into a visible step
toward something you want.

## Try it

- **Live app:** https://closer.amplify.app. Press **Try it as Alex**, or open
  [the family](https://closer.amplify.app/?demo=family) or [the startup](https://closer.amplify.app/?demo=startup).
- **Code (MIT):** https://github.com/javierguioc/closer
- **Demo video:** linked on submission

#AWSAmplifyCompetition #daily-life-enhancement
