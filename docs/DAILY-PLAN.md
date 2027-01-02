# Closer — daily plan, Dec 15 → Jan 8

One shippable commit a day until January 8, a week before the January 15 deadline, so the last
week is buffer, not panic. Every day names the judging criterion it moves (each is 25 %):

- **INN** technical innovation and originality
- **CRA** craft and execution (clean UI, error handling, organized repo, README)
- **USE** usefulness and impact for a named user
- **STO** creativity and storytelling (the article and the video)

**Rules for every day**

1. One commit (or a small series) that leaves `main` green: `npm run verify` locally, CI on GitHub.
2. If users can see the change, it goes to production the same day with `npm run release`,
   which checks it on the preview first and on the live app after.
3. `docs/USE-CASES.md` gets a new row or new evidence. A case only reaches 100 with live proof.
4. Days marked **(you)** need Javier: recording, publishing, anything signed with your name.

| Day | Date | Commit of the day | Criterion |
| --- | --- | --- | --- |
| 1 | Tue Dec 15 | `/architecture`: an accessible AWS diagram, the clean-architecture layers, SOLID with the file behind each principle, the decisions and their trade-offs. This plan. `video/` with the storyboard, hooks and tools. | INN · STO |
| 2 | Wed Dec 16 | Real cost from Billing into the article. `video/record.mjs`: Playwright drives the live app and records every demo scene (scripted clicks, so takes are repeatable). | STO · CRA |
| 3 | Thu Dec 17 | **(you)** Record the three face-and-voice clips (hook, aha, close), using `video/STORYBOARD.md`. In the repo: the final narration, an `.srt` captions file, and a draft narration from Amazon Polly to time the cut. | STO |
| 4 | Fri Dec 18 | `video/compose.mjs`: scenes, motion graphics (HTML rendered to video) and narration assembled with ffmpeg into cut v1 (under 3:00), with burned-in captions. | STO · INN |
| 5 | Sat Dec 19 | A "For judges: 60 seconds" section at the top of the README: live link, demo link, architecture link, a GIF, CI, license and live-check badges. | CRA |
| 6 | Sun Dec 20 | End-to-end Playwright tests of the main flows (demo, log, agent confirm, transfer, startup) running in CI. | CRA |
| 7 | Mon Dec 21 | Log by voice: the browser turns speech into text and Closer's parser does the rest (EN/ES). No new service, no new cost. | USE · INN |
| 8 | Tue Dec 22 | ✅ Done on Dec 24, as a card on Today you can tick. Subscriptions and recurring expenses detected from history (pure domain code with tests) and a tip: "Netflix, Spotify and the gym add $41 a month; cutting one gets you there 9 days sooner". | USE |
| 9 | Wed Dec 23 | Amazon Bedrock Guardrails on the agent (denied topics such as personalized investment advice, PII filters), shown on `/architecture`. | INN · CRA |
| 10 | Thu Dec 24 | ✅ At night: three new people created accounts and walked the app (`npm run e2e:account`, 21/21), which found and fixed amounts typed with commas or dots, family #labels given to every entry, and a taken email answered with a generic error. axe: 72 live screens, 0 problems after fixing 4 kinds. Light day: a Lighthouse and axe accessibility pass. Later the same day: the microphone allowed on the live app, the landing split from the app (Lighthouse on a phone 68 → 92–94), two columns on a computer, a slider to try on the landing, and article v2. | CRA |
| 11 | Fri Dec 25 | ✅ Sentences typed the way people type (`eval-parse --messy`): 16 of 28 right on the live app, 28 after. Incomes with an accent were expenses, zeros got lost, and a correction now holds for the same place. Rest. Optional: fix whatever the audit found. | — |
| 12 | Sat Dec 26 | ✅ The line of the day (`src/lib/cheer.ts`): one sentence under the ring, a different one each day, built by code from your own numbers; a bad day says what is still yours, and rent day is not a bad day. And the deal of the week (`src/lib/deal.ts`, UC-40), the idea shared by the winners of AWS's previous contest: advice that comes back to ask how it went. And Closer without a connection (`src/lib/sync.ts`, UC-41), the other thing a winner had. And a streak that forgives one missed day a week (UC-06), because the day after a slip is the day people quit. And the daily reminder (UC-42): one push at the hour you pick, only if you forgot, on Amazon EventBridge. And, live on Dec 27, observability: one line per AI call with its wait, who answered, tokens and price (`src/lib/server/watch.ts`), a report that adds them up (`scripts/usage.mjs`), and the measured cost, $0.0073 per active person a month, on `/architecture`, in the README and in the article. | INN · CRA |
| 13 | Sun Dec 27 | ✅ Done early, on Dec 23: import a bank statement (CSV). Read by rules in the browser instead of by Nova, so the file is never uploaded; the user reviews every row, then confirms. | USE |
| 14 | Mon Dec 28 | ✅ Done early, on Dec 27 (UC-43): «Your week», every seven days of the goal: what got you closer, what pushed you back, one thing to try. The code writes the three lines, because the model kept the amounts and changed their meaning; Closer AI adds one idea from what was bought. Also on Dec 27 (UC-44): a new password for whoever forgot it, and signing in with a link to the email; a check found two buttons too small to tap, fixed. And `npm run release`: nothing reaches the public before every live check passes on the preview. A pull request gets its own page (tried with #1). The first real person to ask for a link opened it 90 minutes later and it had expired: it lasts one hour now, and the screen says so. And on Dec 28 (UC-45): Closer opens with a fingerprint or a face. Trying to break in with one found that a passkey outlives a new password, so ours closes them (`SECURITY.md`). | USE · STO |
| 15 | Tue Dec 29 | ✅ Done early, on Dec 28: the daily AI caps move from server memory into Postgres (`src/lib/server/ai-book.ts`), so they hold across instances: 60 calls at once from two clients, exactly the cap got in. (The offline queue was done on Dec 26, UC-41.) Also on Dec 28 (UC-02, UC-03): «Start mine» takes the demo to one's own account in one tap, the app says whose account it is, and signing out holds even if the page closes at once. | CRA |
| 16 | Wed Dec 30 | ✅ Done early, on Dec 29: prompt evals, a fixed set of agent questions with expected answers (`tests/evals/`), run against Bedrock by one command (`npm run eval:agent`), with the report saved. 26 of 48 right every time at first, 48 after; the code now answers despair, plans, sums, withdrawals and a typed «yes». The last flaw, a reply in three that scolded someone who lost money betting, closed the same day: the app answers a purchase told with shame (40 of 40). Also on Dec 29: load tests with simulated visitors ([`load/`](../load/README.md)), 100 at once with no failure, which found and closed a way past the demo's daily AI cap. And on Dec 30 (UC-46): «Would Closer help you?», one anonymous tap at the end of Today, so what real people think of it stops getting lost. | CRA · INN · USE |
| 17 | Thu Dec 31 | ✅ Live on Jan 1: «Continue with Google» (UC-47) and a privacy page that says what Closer keeps, who can see it and how to delete it. Light day: article v2 with the real numbers (cost, latency, tests) and fresh screenshots. | STO |
| 18 | Fri Jan 1 | Rest. | — |
| 19 | Sat Jan 2 | ✅ Done early, on Dec 24. The link goes back in `README.md`, `ARTICLE.md` and `ARTICLE.es.md` before submitting. **(you)** Video v2, the final cut: changes from v1's feedback, a thumbnail, the description with chapters. Upload to YouTube as public (`#AWSAmplifyCompetition` first, accurate captions uploaded). | STO |
| 20 | Sun Jan 3 | Rest, or feedback from 3 to 5 people who tried the demo goes into the article and its Builder Center draft (saved on Dec 25). | USE · STO |
| 21 | Mon Jan 4 | (CSP and permissions done early, on Dec 24.) Security pass: dependency audit, input limits, `SECURITY.md`; each finding fixed or recorded. | CRA |
| 22 | Tue Jan 5 | **(you)** Publish the article on Builder Center (`#daily-life-enhancement`); the repo links to it. Mobile and Spanish polish: every screen at 360 px, every string reviewed by a native speaker (you). | CRA · USE |
| 23 | Wed Jan 6 | Stretch goal, only if days 1–22 are done: a shared family goal (invite a second account; new RLS policies for members), with a live two-user check. | USE · INN |
| 24 | Thu Jan 7 | Freeze: production deploy, the full live re-check (smoke, RLS, round trip), every use case re-verified, the budget alarm checked. | CRA |
| 25 | Fri Jan 8 | **(you)** Submit the entry on the hackathon page. Afterwards only fixes until Jan 15, and the app stays live through judging (late February). | — |

## Not on the list, on purpose

- No new AWS services just to show them: every service must do a job a user feels.
- No bank connections and no real money movement: trust is the product.
- Nothing that breaks the free tier or the USD 10 budget alarm.
