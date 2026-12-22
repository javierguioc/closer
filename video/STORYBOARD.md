# Closer — storyboard v2 (2:55)

*The first plan. The cut as it is now is [`script.mjs`](script.mjs), and what the builder says on
camera is in [`PRESENTER.md`](PRESENTER.md).*

**Format:** 16:9, 1080p, English, captions burned in. Footage: **FACE** = you on camera (phone
on a tripod, window light, eye level); **APP** = the live app recorded by `record.mjs`;
**MOTION** = a code-generated title or graphic in the brand's colours.
**Music:** one royalty-free track (YouTube Audio Library, licence checked), under the voice.

Each beat names the psychology it uses and the criterion it answers (**INN** innovation, **CRA**
craft, **USE** usefulness, **STO** storytelling). Every number on screen is real, from the live
app or a check we ran.

## The psychology, in one paragraph

Closer is built on the **goal-gradient effect**: people push harder the closer they feel to a goal
(Hull, 1932; Kivetz, Urminsky & Zheng, 2006). It adds **endowed progress**: counting what you have
already saved makes you more likely to finish (Nunes & Drèze, 2006). The video uses the same
levers on the viewer: a **curiosity gap** in the first seconds (Loewenstein, 1994), **loss
aversion** in the problem, **specific numbers** instead of adjectives, and the **peak-end rule**
(Kahneman), so it ends on its strongest moment and not on a list.

---

## 0:00–0:06 · Hook (FACE, then a hard cut to the ring) — STO

> «Your brain works harder the closer you get to a goal. Psychologists call it the goal-gradient
> effect. So I built an app that shows you exactly how close you are, every single day.»

**On screen:** the face for 3 seconds, then a cut to the ring filling to 31 %, and the
caption **"+$116.98 closer today"**.
**Why:** the first sentence states something surprising and true (pattern interrupt and a
curiosity gap); the first frames show a real person; the product appears before second 5.

**Spare hooks** (for A/B tests of the opening):
- «Every expense app tells you where your money went. None tells you how close you are.»
- «This ring moved 117 dollars today. Here's why that's the most motivating number in money.»

## 0:06–0:20 · The problem (MOTION over APP b-roll) — USE · STO

> «Expense trackers look backwards: a pie chart of last month, when it's too late to change it. And
> it is easy to stop opening them. I'm Javier, and this is Closer — built on AWS Amplify for
> the Amplify Your Ideas competition.»

**On screen:** a dull pie chart that fades out (loss aversion: the money is already gone), then the
Closer logo. **Says the competition's name in the first 20 seconds.**

## 0:20–0:55 · The demo, one click (APP) — USE · CRA

> «This is Alex, saving for a down payment. Thirty-one percent of the way, a hundred and seventeen
> dollars closer today, an eighteen-day streak, and a forecast — June 2028, with a confidence
> band.»

**On screen:** `/?demo` → Today. Zoom on the ring, the streak, the arrival date.

> «I log the way I talk.» (types: *almuerzo 25 mil y uber 12k*) «Spanish, slang, two expenses,
> categorized. Or a photo of the receipt.» (the receipt → $17.50, Café, food)

> «And if Alex spends fifteen dollars less a day…» (drags the slider) «…Alex gets there three months
> earlier.»

**Why:** endowed progress (31 % already done) and a small, concrete action with a visible payoff.

## 0:55–1:30 · Closer AI, the agent (APP) — INN · USE

> «Closer AI answers from your own numbers.» (*Move 200 from checking to savings* → the proposal →
> **Confirm**) «It proposes; I confirm. Nothing moves until I tap.»
> «They call compound interest the eighth wonder of the world.» (not attributed to anyone: the
> quote is popular, its author unknown)
> (*Where could I invest?*) «And it explains compounding (the rule of 72, at a hypothetical rate) and the basics with Alex's numbers: card debt first, an
> emergency fund, keep crypto small — always education, never advice.»

**Why:** trust before automation; the human in the loop is the feature.

## 1:30–1:50 · Family and startup (APP) — USE · INN

> «It isn't only personal. For a startup the goal is runway.» (`/?demo=startup`, the ring at 14.8
> of 18 months; asks *What's our runway?*) «And the AI answers like a CFO: 14.8 months, and payroll
> is the biggest burn.»

## 1:50–2:25 · How it's built on AWS (MOTION: the `/architecture` diagram, arrows flowing) — INN · CRA

> «Under the hood: AWS Amplify Gen 3 gives me hosting, Postgres, sign-in and row-level security.
> Every row belongs to exactly one person; I test it on every deploy with two throwaway users.
> Amazon Bedrock runs Nova Lite for the agent and the receipts, and Titan Embeddings for the
> categories. The AI sits behind one port, so the model is configuration, not code.»

> «And shipping is fast: from a terminal to a global URL in under a minute.»

**On screen:** the diagram, then the real log of the 2026-12-17 production deploy, labelled as a
replay («Deployment succeeded! (35s)», kept in `video/deploy.log`), then
`200 tests · 12/12 live AI checks · 36/36 use cases`.

## 2:25–2:45 · The aha moment (FACE, then MOTION) — STO

> «My favourite bug: the first live run failed. Nova read a 17-dollar-50 receipt as 1,750, and the
> categorizer didn't know that "doña rosa" is my lunch place. I measured it: 0.55 similar to my own
> history, 0.15 to "food". So now it keeps the cents, and learns from your corrections first. Two
> fixes, each tested, redeployed in a minute.»

**On screen:** what each bug was (the prompt asked for «whole units», so the cents became dollars;
«doña Rosa», a lunch place, had no category), the two numbers side by side (0.55 vs 0.15), and
both fixes with the green 12/12 check.
**Why:** an honest mistake builds trust, and the rubric asks for it.

## 2:45–2:55 · Close (FACE, then the end card) — STO

> «Expense apps tell you where your money went. Closer tells you how close you are. Try the demo
> — no sign-up. Every day, closer. Hashtag AWS Amplify Competition.»

**End card (5 s):** `closer.amplify.app` · `github.com/javierguioc/closer` · `#AWSAmplifyCompetition`.
**Why:** peak-end. It ends on the promise and one clear action.

---

## YouTube description (draft)

```
#AWSAmplifyCompetition
Closer — every day, closer to your goal. Built with AWS Amplify Gen 3 and Amazon Bedrock for the
Amplify Your Ideas competition (Daily life enhancement).

Live: https://closer.amplify.app  ·  Demo, no sign-up: https://closer.amplify.app/?demo
Architecture: https://closer.amplify.app/architecture  ·  Code (MIT): https://github.com/javierguioc/closer

0:00 The goal-gradient effect
0:06 The problem
0:20 Demo
0:55 Closer AI, the agent
1:30 Family and startup
1:50 How it's built on AWS
2:25 The aha moment
2:45 Try it
```

## Checklist before uploading

- [ ] Under 3:00 (target 2:55).
- [ ] The competition is named out loud (0:06–0:20 and the close).
- [ ] Description starts with `#AWSAmplifyCompetition`; captions (`.srt`) uploaded.
- [ ] Music: royalty-free, with its licence saved in `video/LICENSES.md`.
- [ ] Every number on screen matches the live app on the day of recording.
- [ ] Public, not unlisted.
