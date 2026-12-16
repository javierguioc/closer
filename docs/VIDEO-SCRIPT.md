# Closer — demo video script (under 3 minutes)

> Superseded by [`video/STORYBOARD.md`](../video/STORYBOARD.md) (v2, with the hook psychology and
> the architecture beat). Kept as v1 for the record.

For the «Amplify Your Ideas» submission. Record the live Amplify URL on a phone-sized browser
window (about 400 px wide), in light mode, English. Read the lines at a calm pace; the times are
the latest each part should end.

## 0:00–0:15 · The hook

**On screen:** the landing page; the ring animates.

> "Expense trackers look backwards. They tell you what you spent last month. Closer looks
> forward: it tells you how close you are to the thing you're saving for — and whether today got
> you closer. Built on AWS Amplify for the Amplify Your Ideas competition."

## 0:15–0:40 · The demo, in one click

**On screen:** tap **Try it as Alex** (or open `/?demo` directly). Today: the ring,
"+$116.98 closer today", the streak, the arrival date.

> "This is Alex, an invented person saving for a down payment. 31 % of the way, 117 dollars
> closer today, an 18-day streak — rent and bills never break it — and a forecast, a small model
> in TypeScript, that says June 2028, with a confidence band."

**On screen:** drag the **Shortcuts** slider to $15.

> "Spend 15 dollars less a day, and Alex arrives three months earlier."

## 0:40–1:25 · Closer AI, the agent

**On screen:** tap the floating ✨ button (or open `/?demo&agent`).

1. Type *"lunch 14 and uber 9 on my card #work"* → the agent proposes two expenses on the
   credit card, with the label → tap **Confirm**.
   > "I talk to it like a friend. Amazon Nova Lite on Bedrock turns that into two labeled
   > expenses on the right account — and it only acts when I confirm."
2. Type *"Move 200 from checking to savings"* → **Confirm**.
   > "Transfers move money between accounts without touching the goal."
3. Tap the chip *"What's my net worth?"* → the answer with assets, debts and crypto share.
4. Tap *"Where could I invest?"*
   > "And it teaches the basics with Alex's own numbers: card debt first, an emergency fund,
   > keeping crypto small. It always says it's education, not advice."

## 1:25–1:45 · For your family, for your startup

**On screen:** back on the landing, tap **🚀 As a startup** (`/?demo=startup`): the runway ring
(14.8 of 18 months), burn, MRR, LTV:CAC, where the burn goes. Ask Closer AI *"What's our runway?"*.

> "And it isn't only personal. For a startup, the goal is runway. Closer shows burn, MRR, CAC, LTV
> and the cap table — and the AI answers like a CFO: cut this much a month to reach 18 months.
> Families get shared goals and see who spends what."

## 1:45–2:00 · Wealth and Insights

**On screen:** the **Wealth** tab → net worth, the split bar, the accounts grouped (bank,
investments, crypto, debts). Then **Insights**: spending by month, by category, the projection
to the goal with its band, and net worth over time.

> "Every account adds up to one net worth — bank, savings, cash, an index fund, crypto, a credit
> card and a student loan. Insights shows where the money goes and where it's taking you."

## 1:55–2:20 · Built on AWS

**On screen:** the "Built on AWS" section of the landing, then a quick look at `amplify.jsonc`
and `migrations/` on GitHub.

> "AWS Amplify Gen 3 gives Closer hosting, Postgres, sign-in and row-level security: every row
> belongs to its owner, and I tested that with two throwaway users. Amazon Bedrock runs Nova Lite
> for the agent and receipts, and Titan Embeddings learns my categories. I built it with the
> Agent Toolkit for AWS and its Amplify skill."

## 2:20–2:45 · Give back and close

**On screen:** the impact meter on Today, tap **Share my progress** (the card shows percentages, never money), then the dark theme toggle and the Spanish switch.

> "At every 10 % milestone, Alex's pledge to school meals in the neighbourhood grows. English
> and Spanish, light and dark, free and open source. Closer: every day, closer. Hashtag AWS
> Amplify Competition."

**End card:** the live URL, `github.com/javierguioc/closer`, `#AWSAmplifyCompetition`.
