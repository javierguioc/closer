# Javier on camera: two short lines

The video can open and close with the builder on camera: his face in a round frame on the card, his
own voice, his words as the captions. Polly narrates everything in between. Until the clips exist,
Polly says those two lines too, so the video always builds.

## What to say (English, about 5 seconds each)

| Clip | When it plays | Say exactly |
| --- | --- | --- |
| `intro` | 0:12, right after the hook, on the «Don't just track expenses. Get closer.» card | **Hi, I'm Javier, and I built Closer. Don't just track expenses. Get closer.** |
| `close` | the last line of the video, on the «Every day, closer.» card | **Every day, closer. Thanks for watching. Hashtag AWS Amplify Competition.** |

Say them a little slower than feels natural, and smile at the start of `intro`. Your accent is fine;
it reads as real. If you want to change the words, change `say` in `PRESENTER` (`video/script.mjs`);
the captions follow it.

The whole video must stay under 3 minutes: the two lines should each take 5 seconds or less. The
check (`npm run video:check`, C2) says if it went over.

## How to record

- A phone is enough. Hold it **horizontally**, at eye level, about an arm's length away. Only the
  middle square of the frame is used (your face and shoulders), so keep your face centred.
- Face a window or a lamp; no light behind you.
- A quiet room. Hold the phone close enough that your voice is clear (or use earphones with a mic).
- Leave a second of silence before and after you speak: the build trims it. One take per clip; record
  a few and keep the best.

## Where to put the files

Copy them as `video/presenter/intro.mp4` and `video/presenter/close.mp4` (`.mov` from an iPhone also
works). The folder is not committed: it is your personal media.

Then rebuild: `npm run video`. `voice.mjs` takes your voice from each clip (from the first to the last
sound, levelled to the narration), `compose.mjs` puts your face in the round frame while you speak, and
`transcribe.mjs` checks the captions against what you said.
