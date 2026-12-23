# What makes a winning, professional 3-minute demo video, and how ours is scored

This file has three parts: what the best hackathon and product videos of late 2026 do (and with
which tools), a 100-point rubric where every point has a test, and the current score with its
evidence. `node video/check.mjs` runs the tests that a machine can run and prints the score; the
rest are reviewed on the frames it extracts (`video/.build/review/`), and their verdicts are
recorded below with the evidence.

## 1. What winning demo videos do

**Story (what judges and viewers remember)**
- **Hook in the first 3 seconds**, spoken and on screen at once: a claim that runs against what
  the viewer expects (a pattern interrupt), never a logo intro.
- **One arc:** problem → product → proof → how it's built → the aha → call to action.
- **An open loop** early ("stay to the end…") paid off late: the curiosity gap keeps people watching.
- **One memorable moment** with a concrete number (a bug, a before/after).
- **Show, don't tell:** the real product, live, doing real work: no mock-ups, no stock footage.
- **Clear call to action** at the end: the URL on screen long enough to read, plus the hashtag.

**What hackathon judges look for** (Amplify Your Ideas: innovation, craft, usefulness,
storytelling, 25 % each; judges are AWS solutions architects)
- The AWS services named **and why** each was chosen, an architecture diagram on screen.
- The category's problem (daily life) through a persona, and who it helps.
- Evidence of craft: tests, live checks, numbers that can be verified.

**Production (what makes it look professional)**
- 1080p or better, 30/60 fps, no black or frozen stretches, under the time limit.
- **Loudness for YouTube:** about −14 LUFS integrated, true peak below −1 dBTP; the music well
  under the voice (side-chain ducking).
- **Word-by-word captions**, burned in and readable on any background, plus an `.srt` file.
- **Screen recordings with a camera:** auto-zoom to clicks, a smooth visible cursor (the look of
  tools such as Screen Studio).
- **Kinetic typography and motion graphics** in one brand (colour, font, easing).
- **Sound design:** a music bed with an arc (quiet hook, build, drop before the reveal, lift at the
  end), whooshes on cuts, pops on clicks, impacts on reveals.
- **Pacing:** something changes on screen at least every few seconds.

**Delivery**
- A designed thumbnail (1280×720) with a short hook and a face or a big number.
- Title and description with chapters (from 0:00, each ≥ 10 s), links and the hashtag.

**Current tools (December 2026; check before relying on any of them)**
| Need | Paid / hosted | What we use, in code |
|---|---|---|
| AI voice | ElevenLabs, OpenAI TTS | Amazon Polly generative (Matthew), about $0.08 per cut |
| Generated footage | Google Veo, OpenAI Sora, Runway, Kling, Luma Ray (on Bedrock) | none: the real app is the footage |
| Avatars / your face | HeyGen, Synthesia | none (v1–v3 have no human, by choice) |
| Screen polish (zoom, cursor) | Screen Studio, Tella | Playwright + an injected cursor + ffmpeg `zoompan` |
| Editing / motion | Remotion, After Effects, CapCut, Descript | HTML/CSS cards recorded by Playwright, ffmpeg |
| Captions | CapCut, Submagic | ASS karaoke from the narration timing |
| Music | Suno, Udio, stock libraries (licences vary) | an original bed synthesized in `audio.mjs` |
| Transcription check | Amazon Transcribe, Whisper | Amazon Transcribe |

## 2. The rubric (100 points)

Each criterion is pass or fail at its full weight. **Auto** = checked by `check.mjs`; **Review** =
checked on the extracted frames and the narration, with the evidence written in section 3.

### A. Hook and story (25)
| ID | Criterion | Test | Pts |
|---|---|---|---|
| A1 | Hook in the first 3 s, spoken and on screen | Auto: first line starts ≤ 0.5 s; Review: frame at 1.5 s shows the claim | 5 |
| A2 | Full arc: problem, product, proof, build, aha, CTA | Review: every part has a scene | 5 |
| A3 | An open loop, paid off | Auto: the promise and the payoff lines are both in the script | 3 |
| A4 | One aha moment with a concrete number | Review: the before/after number on screen | 4 |
| A5 | CTA: URL and hashtag on screen ≥ 3 s | Auto: the close's URL and hashtag beats last ≥ 3 s | 3 |
| A6 | Pacing: no still picture ≥ 3 s | Auto: `freezedetect` at −50 dB on a 96×54 copy finds none (calibrated: a clip of the bare animated background counts as still at −50 dB, so only real changes count) | 5 |

### B. Fit with the judging (25)
| ID | Criterion | Test | Pts |
|---|---|---|---|
| B1 | The real app, live, doing real work | Review: app scenes are recordings of closer.amplify.app | 5 |
| B2 | AWS services named and why | Auto: narration names Amplify, Bedrock, Nova, Titan; Review: the why is said | 5 |
| B3 | Architecture diagram on screen ≥ 8 s | Auto: the architecture scene lasts ≥ 8 s | 4 |
| B4 | A persona and a daily-life problem | Review: Alex, a family, a startup | 4 |
| B5 | Technical innovation stated plainly | Review: agent that confirms, embeddings that learn | 4 |
| B6 | Evidence of craft with numbers | Review: tests, live checks, use cases on screen | 3 |

### C. Production (30)
| ID | Criterion | Test | Pts |
|---|---|---|---|
| C1 | 1920×1080, 30 fps, H.264/AAC, no decode errors, no black ≥ 0.4 s | Auto: ffprobe, decode, `blackdetect` | 4 |
| C2 | Length 2:30–2:59.5 | Auto | 3 |
| C3 | Loudness −15…−13 LUFS, true peak ≤ −1 dBTP | Auto: `ebur128` | 4 |
| C4 | Music ≥ 12 LU under the voice | Auto: loudness of the voice and ducked-music stems | 3 |
| C5 | Word-by-word captions, short chunks, plus `.srt` | Auto: `.ass` chunks ≤ 32 characters, `.srt` cue per line | 4 |
| C6 | Camera: zooms to clicks (beside the app column, a magnifier, so the app is never cropped), visible smooth cursor | Auto: every app scene has camera moves and clicks logged | 4 |
| C7 | Kinetic type and motion graphics, one brand | Review: card frames | 3 |
| C8 | Sound design: music with an arc, SFX on cuts and clicks | Auto: an SFX on every cut and click | 3 |
| C9 | Transitions with motion, no hard cuts | Review: beats zoom-blur, scenes fade with a whoosh | 2 |

### D. Voice and copy (10)
| ID | Criterion | Test | Pts |
|---|---|---|---|
| D1 | Clear narration: a speech-to-text pass understands it | Auto: Amazon Transcribe word error rate ≤ 8 % | 4 |
| D2 | Tight script: 140–175 words per minute | Auto: words over spoken time | 3 |
| D3 | Numbers on screen match what is said | Review | 3 |

### E. Delivery (10)
| ID | Criterion | Test | Pts |
|---|---|---|---|
| E1 | Thumbnail 1280×720 | Auto: `video/out/thumbnail.png` | 3 |
| E2 | Description: hashtag first, chapters from 0:00 each ≥ 10 s, links | Auto: `video/out/youtube.txt` | 3 |
| E3 | Captions burned in and as `.srt` | Auto | 2 |
| E4 | Rebuilt and scored from the repo with one command | Auto: `npm run video` runs voice, record, compose, transcribe and check | 2 |

## 3. Score

`npm run video:check` prints the table; `video/review.json` holds the reviewed verdicts with their
evidence. History:

| Iteration | Score | What was missing | What changed |
|---|---|---|---|
| v3 (2026-12-16) | 68 (33 automatic + 35 reviewed) | C3 loudness −22 LUFS; C4 no stems; C6 no camera in Today and Architecture; C8 no marks; D1 never transcribed; E1 no thumbnail; E2 no description; B2 Bedrock's why unsaid; D3 the live page said 35/35 | (baseline) |
| v4.1 | 89 | C4 music only 8.4 LU under the voice | two-pass loudnorm to −14 LUFS; stems; camera on the ring and on each diagram box as it is named; thumbnail card; `youtube.txt` with chapters from the script; Amazon Transcribe check (3.6 % WER); «pay per call, no GPUs to run»; /architecture redeployed with 36/36 |
| v4.2 | 100, self-reviewed (rejected) | the reviewed items were the author's own verdicts | music bed 4.5 dB lower (12.9 LU under the voice) |
| v4.2, review 1 | 97 | D3: 86 % confidence on Today vs a 90 % range in Insights; the startup agent header said 100.0 %; the stats card read 180 and 35/36 | from here the 11 reviewed items are judged by a fresh independent agent that never sees `review.json`; the app's band and agent header fixed and redeployed |
| v4.3, review 2 | 93 | B4 no family on screen; D3 the 183 counter landed after it was said, «31 % closer today» vs «of the way», $100 vs $99.90 left, net worth never framed, «left to spend today» on a startup | checks made stricter (C1, C5, C6, C8, B3, E4, calibrated A6); the agent shows the cent and a startup's net burn; counters lead their line by 1 s; the net worth framed |
| v5, review 3 | 90 | B4 the family looked like Alex; C7 gradient headlines piled their glyphs while animating; D3 «18 months of runway» beside 14.8, and the CFO reply showed as raw JSON with «cuts» filed as expenses | the agent never shows raw JSON and proposes entries only for real money; persona banners (Ana and Leo, Nova Labs); the family's «Who spends what»; «Goal: 18 months»; per-word gradients |
| v6, review 4 | 94 | C7 gradient words cut their descenders; D3 the day tip said $100 beside $99.90, the invest answer called a choice good and offered a move, the landing page flashed between personas, 36/36 had two labels | educationOnly guard for investing questions; the tip shows cents; family and startup are two scenes; descender padding; one label; true-peak limiter after AAC overshoot |
| v7, review 5 | 97 | D3 only: the live CFO answer offered to log the cuts as expenses, and the invest answer quoted none of Alex's numbers | a question never logs money (code guard, tested); investing answers quote two snapshot figures; the wealth scene opens on Wealth |
| v8, review 6 | **100** | none (the reviewer's remaining weaknesses: camera crops the shortcut amount and the family's names at the edge, Confirm is visible about 1 s, the 183 counter lands 0.1 s into its line, two burn figures, the family shares Alex's «Day 74») | both live answers re-recorded after the guards |
| v8.1, review 7 | 97 | D3: the CFO named a «log» tab the app calls Activity and miscomputed a 10 % cut; the invest answer opened «you could consider» against «never advice» | screens by their on-screen names; the server computes cut10/cut20 for the CFO to quote; the narration says what the invest answer is (general guidance, always marked not advice) |
| v8.2, review 8 | 100 | none; it noted «about 9 months» used a different average than Insights | the invest answer opens with the user's figures computed by the app, only those Wealth shows |
| v9, review 9 | **100** | none (remaining weaknesses: the deploy card leaves before the URL finishes, the CFO's cut amounts are not on screen, «first.» wraps alone, the shortcut's $18 touches the edge) | compound-interest line added (user request) |
| v10, review 10 | 97 | D3: the narration said the invest answer explains compounding «with Alex's numbers» and «always» marks it not advice; the answer gave generic compounding after his figures | the app states compound interest the same way every time (rule of 72, hypothetical rate); «You could invest in» rewritten impersonally; narration says what the answer does |
| v11, review 11 | 97 | D3: the CFO answer was readable for about 1.2 s | the CFO's figures come from the app (cash, net burn, runway, the two biggest costs, the runway each 10 % cut buys, the cut that reaches the goal); the model's own numbers, questions and actions dropped; praise dropped; deploy card finishes its URL; 195 tests everywhere |
| v12, review 12 | 97 | D3: the Spanish split was readable for about 1.2 s | the CFO answer held about 5 s while its result is said; «on the right card» dropped (never shown) |
| v13, review 13 | **100** | none (remaining weaknesses: the split rows leave 1.5 s before «picks the categories» ends, takes reset between scenes, the receipt-total fix is never explained, the architecture «why» table scrolls past, captions over page headings) | the 11 weaknesses fixed (next row) |
| v14, review 14 | **100** | none (remaining weaknesses: entries are never added so the ring never moves, Nova vs Titan for categories reads as a contradiction, the aha is told only on cards, zoom crops at column edges, in-app transitions are dips to black) | the split rows stay to the end of their line and are not added, so every Alex scene shows the same balances; the aha card says what each bug was and both fixes; /architecture sits in a frame above its own caption band and holds on the per-service table; the terminal card is the real log of the 2026-12-17 deploy, labelled as a replay; «Amplify and Bedrock do the work»; each agent answer names its source (Nova Lite on Bedrock or local rules); «Runway math: cash ÷ net burn»; a pending action is never told as done; investing answers end with the app's disclaimer; 200 tests; larger receipt; the hook lands within a second; the pointer leaves the text |
| v15, review 15 | 97 | D3: «from a terminal to a global URL in under a minute» lands on the next card, whose counters are still ticking (the deploy log left 0.7 s early) | the stats card no longer counts up ahead of its line; the receipt and the invest question go in sooner; net worth follows the agent; startup chips; «Log it like you'd say it» |
| v16, review 16 | 97 | C9: one pure-black frame in the app pane at every app-scene join (a 2-frame fade), read as a flicker nine times | the joins are only the push-in and blur (no fade; whole-frame scene lengths); slow eased scrolls on /architecture; the receipt photo fades in and out; no spell-check squiggles; «great plan» dropped as praise |
| v17, review 17 | **100** | none (remaining weaknesses: the log's step times add to about a minute, the live demo's figures drift from the recording's, the receipt upload is not shown, the cursor on Confirm, the AI button over content, crops on /architecture and the demo banner) | the demo shows the same figures on any day and the landing's example card is computed from it; the Closer AI button is docked in the tab bar and its panel slides up opaque; the receipt being read shows as a thumbnail; the deploy card is a log timed with `time` (real 0m51.857s), on screen before «under a minute»; eased scrolls; the diagram never cropped at its sides; the banners read whole; «Don't just track expenses. Get closer.»; «AWS services in the request path»; shorter investing answers; no filler in parsed notes |
| v18, review 18 | **100** | none (remaining weaknesses: the hook's text lands 0.7 s after the voice, entries are never added so the ring never moves, the aha is told on cards, the app sits in a narrow column, crops while the camera pans, 36/36 unexplained) | «Most money apps»; «a bug taught it to learn from you»; the split expenses are added and the log box says what they did to today («Added. Now $102.07 closer today, before $125.57»); the receipt's camera button is tapped; the $200 Confirm is tapped inside the button; the slider is tapped, not dragged; the first beat of every card is on screen from its first frame; the app column is never zoomed, a magnifier beside it enlarges what the camera looks at; what the voice names lights up; the test card shows the real `npm test` and `smoke:ai` output; the voice joins as PCM, so the picture is exactly 30 fps; a 0.35 s final fade |
| v19, review 19 | 97 | D3: the diagram's highlight one beat behind the words («row-level security» on Auth), the magnifier cut «$200» and showed nothing at «MRR» and «eighteen months» | the recording's start is pinned by a time stamp in the corner (Chrome's video starts a variable moment after the page), so highlights land on their word; the magnifier frames a box whole, or shows none; Net burn, MRR, LTV:CAC and «107 days earlier» framed as said |
| v20, review 20 | 94 | B1: the expenses added in 04 vanished in the next scene (separate takes); D3: «Net burn» said over the MRR highlight, 36/36 against 12/12 never reconciled | the later Alex scenes start after 04's expenses (logged off camera with the same words), so the balances carry on; Net burn framed as said; the test card names 36/36 as the use cases tried by hand; the diagram is never zoomed (its title stays); content under the tab bar fades out |
| v21, review 21 | **100** | none (remaining weaknesses: a scroll stutter on /architecture, the magnifier still crops some tiles, the right half is empty during the agent, the aha told on cards, «Nova Labs» next to Nova Lite, the receipt is read but not added, an abrupt end) | the app re-recorded after the AI fixes: the log box offers the microphone, the placeholder follows the currency, amounts carry their sign; 209 tests and 36/37 use cases (voice waits for a real microphone) on the test card and /architecture; recorded with the owner's key, so the visitors' demo cap is never spent |
| v22, review 22 | 97 | D3: «MRR» lit for 0.3 s, then the camera left for LTV:CAC while the word was still said; the magnifier mixed two crops for half a second | Net burn, MRR and LTV:CAC lit on the word times Transcribe measured; a magnifier never outlasts the next one, which fades in on top in 0.15 s |
| v23, review 23 | **100** | none (remaining weaknesses: the right half empty while the magnifier is off, the magnifier crops some tiles, 36/37 and «1 skipped» unexplained, the aha told on cards, the receipt not added, the demo banner beside the Postgres and sign-in claims, no address bar, a synthetic voice and no face) | — |
| v24 (2026-12-22) | 100, not reviewed again | the reviewed items keep the verdicts of review 23, given to v23: the opening, the aha and the close have changed since | the builder on camera for the opening, the aha moment and the close; the expense-list hook, the receipt bug card and the «old vs new» card are gone |
| v25, review 24, first pass | 95 | A1: no claim in the first 3 s. Outside the rubric: the aha's spoken line contradicted the test it cites, some magnifier crops, panels ahead of the app | «How close are you?» from the first second; the aha told as the test records it; panels with the app's own figures in the empty right half |
| v25, review 24, second pass (2026-12-22) | **100** | none (remaining weaknesses in `review.json`) | — |

## 4. Limits of this score

- It measures the cut against this rubric, not how the judges will react: the rubric is our reading
  of what wins, and every point has a test.
- The app scenes depend on live Nova answers, which vary per run: re-check the frames after each
  rebuild (`video/.build/review/`).
- The builder's face and voice (since v24) are outside the rubric: it gives no points for them.
