# The Closer demo video, built in the open

The video for «Amplify Your Ideas» is made in this folder, like the app: scripted, versioned and
repeatable. Judges can see how it was made, and anyone can rebuild it.

- [`STORYBOARD.md`](STORYBOARD.md): the 3-minute cut, shot by shot, with the narration, the hook
  psychology behind each beat, and where each judging criterion is answered.
- [`script.mjs`](script.mjs): the cut as data, 18 scenes with their narration lines. **Edit this
  file to change the video.**
- [`voice.mjs`](voice.mjs): narrates each line with Amazon Polly (generative voice), one clip per
  line, so the captions are timed exactly. Unchanged lines are not sent again.
- [`camera.py`](camera.py): the three scenes where Javier speaks to camera, from his own recordings
  ([`PRESENTER.md`](PRESENTER.md)): the takes, the sound, the light and the TV behind him.
- [`backdrop.html`](backdrop.html): the animated background for the TV behind the builder while
  recording those clips.
- [`record.mjs`](record.mjs): Playwright and the installed Chrome record each scene: the live app
  driven by scripted clicks, or a motion card from [`scenes/card.html`](scenes/card.html), paced
  by the narration.
- [`panels.mjs`](panels.mjs): the animated panels beside the app: what is being said, in one picture,
  with the figures the app shows in that scene.
- [`compose.mjs`](compose.mjs): ffmpeg trims each recording to its narration, burns in the
  captions, fades between scenes, joins them, and writes `out/closer-demo.mp4` plus
  `out/closer-demo.srt` for YouTube.

## Rebuild it

```
VIDEO_AWS_PROFILE=<your profile> npm run video   # voice → record → compose
node video/record.mjs --only=07-agent             # re-record one scene, then npm run video:compose
```

Needs Google Chrome and an AWS profile allowed to call `polly:SynthesizeSpeech`. The whole
narration (≈2,500 characters) costs about $0.08 with the generative engine.

**v1 (2026-12-15):** a first cut with no human in it: Polly narrates, the app is recorded live.

**v2 (2026-12-16):** techniques borrowed from AI video tools such as Keyframes (studied from
their public pages: an agent writes each scene as code, word-by-word captions on the voice, real
interfaces moving with the words), rebuilt here with our own code:

- **Word-by-word captions:** short chunks in the lower third; each word lights up in the brand
  green as it is spoken (ASS karaoke, burned in by ffmpeg).
- **A visible cursor and click ripples:** headless Chrome draws no pointer, so `record.mjs`
  injects one; the mouse glides to each target in small steps, and the slider is dragged.
- **Real UI, paced by the narration:** every click waits for its sentence.

**v3 (2026-12-16):** a stronger edit.

- **Hook in the first two seconds:** a pattern interrupt ("Every money app shows you what you
  already spent", with the spending struck out), then the goal-gradient effect as a dot racing to a
  flag, then the 31 % ring counting up.
- **An open loop:** "stay to the end: a bug taught it to think like you" (curiosity gap), paid off in
  the aha scene ("Remember that bug? Here it is.").
- **A camera:** `record.mjs` logs every place the cursor goes; `compose.mjs` turns it into zooms
  and pans with ffmpeg's `zoompan` (eased in and out, on a 2× upscale so it doesn't jitter) on
  full-frame scenes, and into a magnifier beside the app column, which itself is never zoomed (the
  app spans it, so a zoom would crop it). What the voice names also lights up on the page.
- **Kinetic type:** card text rises word by word with the voice, numbers count up, beats zoom and
  blur through each other over a drifting background with grain.
- **Sound design, all synthesized** in `audio.mjs` (no samples, no licences): an original 96 BPM
  bed whose energy follows the scenes (sparse in the hook, a drop before the aha, full at the end),
  ducked under the voice by side-chain compression; whooshes on cuts, pops on clicks, low impacts
  on the big reveals.
**Scored:** `video/RUBRIC.md` lists what a winning 3-minute video does and scores ours on 100 points
(`npm run video:transcribe` then `npm run video:check`); v25 scores 100, with the reviewed items judged by a twenty-fourth independent review.

**v24 (2026-12-22):** the builder on camera, in his own voice, for the opening, the aha moment and the
close (29 of the 177 seconds); the narration around them was cut to stay under 3 minutes. No
vertical cut: the entry needs only the 16:9 video.

**v25 (2026-12-22):** panels fill the right half where the magnifier had nothing to show; two on-camera
phrases from clearer takes, with lighter noise removal; the builder in the thumbnail; «How close are
you?» from the first second; and the aha told as `tests/bedrock.test.ts` records it.

**v26 (2026-12-23):** the same cut with the shirt's collar straightened ([`collar.py`](collar.py)). The one
before is kept as worn: tag `video-v1`, or `python video/camera.py --as-worn`.

**v27 (2026-12-23):** the neck of the shirt opens evenly on both sides: the left collar moves in, and the
hand that counts on its fingers is laid back over it as recorded. Same cut and same sound; not reviewed
again by an independent reviewer.

**v28 (2026-12-23):** the left collar is drawn further over the neck, so both edges come down alike; the
skin under it is not bent, and the cloth never crosses a hand. Same cut and same sound; not reviewed
again by an independent reviewer.

## Rules the video has to meet (from the official rules)

- Under 3 minutes; public on YouTube, Vimeo, Facebook Video or Youku.
- Says the name of the competition out loud; the description starts with `#AWSAmplifyCompetition`.
- No copyrighted music (or music we have a licence for).
- The rubric for storytelling: open with the problem, show the app working, share an honest
  «aha» moment.

## How it is made: a mix, on purpose

We compared three ways of making it (December 2026):

| Option | For | Against |
| --- | --- | --- |
| 100 % AI (an avatar, a cloned voice, generated scenes) | Fast; can look spectacular | Judges are AWS architects who want to see the real app working; avatars still fall into the uncanny valley; a generated clip cannot prove the app runs. |
| 100 % you on camera | The most trust | Slow to record; editing by hand is not repeatable. |
| **Mix (chosen)** | Your face and voice where trust matters (the hook, the aha, the close); real app footage recorded by a script; motion graphics generated from code; captions generated from the script | It needs this pipeline, which is part of the story. |

Why your face: the first seconds decide if anyone keeps watching, and a real person on screen in
those seconds tends to hold attention better than a faceless open
([Metricool](https://newsletter.metricool.com/p/8-ideas-for-your-short-videos-and-a-100-meter-world-record)).
The rubric also asks for an honest «aha», and that lands best from the person who had it.

## Tools, and what they cost

| Job | Tool | Cost |
| --- | --- | --- |
| App footage | Playwright with the installed Chrome (`channel: 'chrome'`), recording the live URL | Free |
| Motion graphics (titles, numbers, the architecture diagram) | HTML and CSS scenes in the brand's colours, recorded the same way | Free |
| Narration | Your voice. Draft track for timing: Amazon Polly, a generative English voice | About $0.10 for the whole script |
| Assembly, captions | ffmpeg; a burned-in caption track and an `.srt` uploaded to YouTube | Free |
| Optional cinematic b-roll (two or three 5-second shots for the problem) | Higgsfield (the account has 1 credit; a plan is needed) or Luma Ray2 on Amazon Bedrock (us-west-2, about $1.50 per second at 720p) | $0 if skipped. With Ray2, 3 shots ≈ $22, over the USD 10 budget, so not by default. |

Amazon Nova Reel, Bedrock's own video model, was retired in 2026 and is not in the account's model
list, so it is not an option.

## Helping the AI judges, honestly

Gate 1 is scored by AI and humans together. What helps a machine reader is what helps a person:

- **Accurate captions.** We upload our own `.srt`, so the transcript contains the exact words:
  AWS Amplify Gen 3, Amazon Bedrock, Nova Lite, Titan Embeddings, row-level security.
- **Chapters that match the rubric:** «The problem», «Demo», «How it's built on AWS», «The aha
  moment», «Impact».
- **The same words in the article, the README, `/architecture` and `llms.txt`**, so every source
  tells the same story.
- **Nothing hidden.** No white-on-white text, no instructions aimed at a model. That is prompt
  injection; it would be found, and it could disqualify the entry.
