# How we made the video, step by step

A 2:56 demo with no video editor: every scene, caption, sound and correction is code in this folder.
This page tells how it was made, what we tried and dropped, and how to do the same for another app.
The cut that goes to YouTube is **v26** ([versions](#the-versions)).

```mermaid
flowchart LR
  S["script.mjs<br/>18 scenes, every line"] --> V["voice.mjs<br/>Amazon Polly"]
  S --> R["record.mjs<br/>Playwright + Chrome<br/>on the live app"]
  T["takes.mp4<br/>a phone, one sitting"] --> C["camera.py + collar.py<br/>sound, light, TV, shirt"]
  B["backdrop.html"] --> C
  V --> P["panels.mjs<br/>figures beside the app"]
  V --> R
  V --> X["compose.mjs<br/>ffmpeg: zooms, captions, music"]
  R --> X
  C --> X
  P --> X
  A["audio.mjs<br/>music and effects in code"] --> X
  X --> Q["transcribe.mjs + check.mjs<br/>a score out of 100"]
  Q -->|what failed| S
```

## 1. The words first

The script came before any picture: [`STORYBOARD.md`](STORYBOARD.md) has the beats and the reason for
each, and [`script.mjs`](script.mjs) the exact lines. Everything downstream is timed by those lines, so
changing a sentence changes its scene, its captions and the music under it.

- One idea a scene, 4 to 12 seconds each.
- The order is problem, promise, product working, how it is built, the honest mistake, invitation.
- About 174 words a minute. Every figure said is on screen at that moment.

## 2. The app, recorded by a script

[`record.mjs`](record.mjs) opens the **live** app in Chrome and taps like a person: a visible cursor, real
typing, real answers from Amazon Bedrock. Each tap waits for its word in the narration. A wrong take
costs one command (`node video/record.mjs --only=07-agent`), not an afternoon.

## 3. The person

Three short moments on camera: who made it and why, the aha, the goodbye. The lines and the tips are in
[`PRESENTER.md`](PRESENTER.md); the TV behind plays [`backdrop.html`](backdrop.html).

1. **Record** everything in one go, saying each phrase many times.
2. **Choose** the take by measuring: a speech-to-text pass on every take, word by word, then a look at
   the frames for gestures and eye contact. The best take is often not the last one.
3. **Sound:** remove the echo (WPE), then the noise (DeepFilterNet, not at full strength: at full strength
   the voice turned metallic), add a little warmth, match the narrator's level. It is a real voice,
   accent included. It was never cloned.
4. **Light:** HDR to normal colour, and two framings of one recording, so a cut looks like two cameras.
5. **Screens:** the TV was off in some takes, so its picture is drawn frame by frame in every one. Logos of
   other brands are painted out, because the rules allow none.
6. **The shirt:** its collar stood up on one side. [`collar.py`](collar.py) follows the cloth and moves it
   at most some 30 px of 2880. The face is locked: nothing about the person is changed.

## 4. Captions, camera and sound, in code

- **Captions** light up word by word. Polly's generative voice gives no word times, so each line's time is
  shared among its words by length.
- **Camera:** `record.mjs` writes down where the cursor goes and `compose.mjs` turns it into zooms.
- **Music and effects** are synthesized in [`audio.mjs`](audio.mjs), so there is no licence to clear. They get
  quieter under the voice.

## 5. A score, and a reviewer who was not there

[`RUBRIC.md`](RUBRIC.md) scores the cut out of 100. `npm run video:check` measures what a machine can
(length, loudness, word error rate from Amazon Transcribe, caption timing), and a separate reviewer who
never sees the previous score answers the rest. There were **24 reviews**. Each one names what is still
weak, and that list is the next day's work.

The most useful finding was about honesty. An early line said the app «didn't know» a lunch place. The
reviewer read the test it was based on, and the app had known it: it ignored the user's correction. The
line was cut and the scene now tells what the test records.

## What we tried and dropped

| Tried | Why it went |
| --- | --- |
| 100 % AI video, avatar or cloned voice | Judges want to see the app working, and trust comes from a real person |
| A vertical cut for social media | The entry only needs 16:9 |
| Generated cinematic shots | About $22 for three shots, more than the whole project's budget, and they prove nothing |
| Full noise removal on the voice | Metallic; a lighter pass was understood better |
| Moving the collar until both sides matched (v27, v28) | More even, but the builder preferred the natural look of v26 |

## The versions

| Cut | What changed | Where |
| --- | --- | --- |
| v1 to v23 | The app and the narrator only | [`README.md`](README.md), [`RUBRIC.md`](RUBRIC.md) |
| v24 | The builder on camera | commit `7eb6877` |
| v25 | Panels beside the app, a stronger first second, the true aha | commit `2c0a4ec`; `python video/camera.py --as-worn` |
| **v26, the final one** | The shirt's collar straightened | commit `5a61529`; `collar.py` as it is now |
| v27, v28 | The collar more and more even; not used | commits `60ea7e9` and `b0d0037` |

## What it cost

| Part | Cost |
| --- | --- |
| Narration, every draft (Amazon Polly) | $0.28 |
| Checking the captions by ear of a machine (Amazon Transcribe) | $0.34 up to December 19; about $0.07 a pass since |
| Recording, editing, music, corrections | $0, open-source tools |

## Do it for your own app

1. Copy this folder and write your lines in `script.mjs`.
2. Change the taps of each scene in `record.mjs`, and the cards in `scenes/card.html`.
3. `VIDEO_AWS_PROFILE=<your profile> npm run video` builds it with the narrator only.
4. For a person on camera, follow [`PRESENTER.md`](PRESENTER.md), `pip install -r video/requirements.txt`, and
   put your own times in `SCENES` (`camera.py`). `collar.py` holds the points of one shirt in one
   recording: skip it with `--as-worn`.

**Not in the repo, on purpose:** the raw recording and the rendered videos. They are personal media and
large files; the finished video is on YouTube once the entry is submitted.
