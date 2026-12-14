# Rumbo — use cases and how we score them

Every use case is scored 0–100 on six criteria, and its score is their average. A criterion
only gets 100 with **evidence**: an automated test, a check on the running app, or a
document a stranger can follow. This file is the bar the project is held to.

## The criteria

| # | Criterion | What 100 means |
|---|---|---|
| **W** | **Works** | The whole flow runs end to end on the real stack (local Amplify stack or AWS), with no manual workaround. |
| **U** | **UX** | A first-time user (or a judge in 60 seconds) understands it without help: clear copy in English and Spanish, obvious next step, mobile and desktop, accessible (labels, focus, contrast, reduced motion). |
| **R** | **Resilience** | Empty, loading, error and limit states are handled and explained; a failing dependency (Bedrock, the network) degrades instead of breaking. |
| **V** | **Verified** | Automated tests cover the logic and the edge cases, and the flow was checked on the running app. CI runs them on every push. |
| **E** | **Explained** | README, docs and in-app text say what it does and how; crawlers and AI judges can read it (server-rendered HTML, metadata, `llms.txt`). |
| **S** | **Safe** | Only the owner sees their data (row level security), the AI only gets what it needs, spend is capped, no secrets in the repo. |

Scoring scale: **0** missing · **25** started · **50** works on the happy path · **75** solid
with gaps · **90** complete, one small gap · **100** complete with evidence.

## The use cases

| ID | Use case | Who | Where |
|---|---|---|---|
| UC-01 | Understand what Rumbo is in 10 seconds | judge, visitor, crawler | landing, metadata, `llms.txt` |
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
| UC-13 | Ask the coach | user | Coach tab |
| UC-14 | Give back at each milestone | user | pledge, impact meter |
| UC-15 | Use it in English or Spanish | user | language toggle |
| UC-16 | Trust it with my data | user, auditor | RLS, caps, privacy |
| UC-17 | Run it and contribute | developer, judge | README, tests, CI |
| UC-18 | Deploy it on AWS | developer, agent | `amplify.jsonc`, deploy guide |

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

### After the hardening pass

_Filled in at the end of the pass, each 100 with its evidence._
