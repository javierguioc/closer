# On camera: the script, the backdrop and how to record

Three short clips of the builder, about 32 seconds in all: the opening, the aha moment and the
closing. Amazon Polly narrates the demo in between.

## The script (final, 2026-12-22)

Say it word for word: the captions use these words. Pause at every full stop.

### 1. `intro`, about 13 seconds: opens the video

> **I'm Javier, a software engineer. I wanted to manage my money better. Should I travel, buy an
> apartment, or invest? I wanted to see how close I really was. So I built Closer.**

- **Cómo suena:** «Aim Javier, a sóftuer enyiníer. Ai uónted tu mánach mai móni béder. Shud ai trável,
  bai an apártment, or invést? Ai uónted tu si jau *clous* ai ríli uos. Sou ai bilt *clóuser*.»
- **Qué significa:** Soy Javier, ingeniero de software. Quería manejar mejor mi dinero. ¿Viajo, compro
  un apartamento o invierto? Quería ver qué tan cerca estaba de verdad. Por eso creé Closer.
- Count the three options on your fingers.

### 2. `aha`, about 4 seconds: the aha moment

> **This was my aha moment. I taught it to learn from you.**

- **Cómo suena:** «Dis uos mai ajá móument. Ai tot it tu lern from yu.»
- **Qué significa:** Este fue mi momento «ajá». Le enseñé a aprender de ti.
- What happened is told on the next card, as the test records it: a lunch at doña Rosa's moved to
  fun, and the next one still came back as food.

### 3. `close`, about 11 seconds: ends the video

> **Closer isn't about having more money. It's about getting closer to what matters most: for you,
> your family, or your startup. Every day, closer. Hashtag AWS Amplify Competition.**

- **Cómo suena:** «*Clóuser* ísent abáut jáving mor móni. Its abáut guéting *clóuser* tu uát máters
  moust: for yu, yur fámili, or yur stártap. Évri dei, *clóuser*. Jáshtag ei-dábliu-es ámplifai
  competíshon.»
- **Qué significa:** Closer no se trata de tener más dinero. Se trata de acercarte a lo que más
  importa: para ti, tu familia o tu startup. Cada día, más cerca. Hashtag AWS Amplify Competition.
- A short pause between «for you», «your family» and «your startup». The hashtag stays: the rules ask
  for the competition to be named out loud.

## The backdrop

[`backdrop.html`](backdrop.html) is an animated background for a TV or a monitor behind you. The ring
fills like the one in the app, and sits behind your head like a halo.

![The ring, with Closer on one side and «Every day, closer.» on the other](backdrop.jpg)

Connect the TV, open the file in Chrome and click it for full screen.

| Key | What it does |
| --- | --- |
| 1 | The ring, with the middle free for you |
| 2 | The big logo in the middle, when you stand to one side |
| ↑ ↓ | Brightness |
| Esc | Leaves full screen |

## How to record

- A phone is enough: **horizontal**, at eye level, about a metre from you, with the TV a metre behind.
  Look at the camera, not at the screen, and keep your head in the middle of the ring.
- A lamp or a window in front of you, with no reflection on the TV. A light or grey shirt stands out
  from the dark backdrop.
- Hold your finger on your face on the phone's screen to lock focus and exposure.
- A quiet room, no music. A second of silence before and after you speak.
- Got a sentence wrong? Say it again without stopping: the bad one is cut.
- Record a 5-second test first. If the TV flickers or shows stripes, use 30 frames a second or move
  the phone a little farther away.

## From the takes to the video

Recorded on 2026-12-22 in one go, every phrase several times. The recording stays on the builder's PC
(`video/presenter/raw/takes.mp4`, never committed: it is personal media). [`camera.py`](camera.py)
makes the three scenes from it:

- **Takes:** one per phrase, the one a speech-to-text pass understood best, preferring the later ones.
  Its times are in `SCENES`, and the captions are the words said in the chosen takes.
- **Sound:** echo out (WPE dereverberation), noise out (DeepFilterNet), a little warmth and presence, and
  the narration's level. The voice is the builder's own: never cloned, never re-spoken.
- **Picture:** HDR to normal colour, a soft light, two framings, `backdrop.html` frame by frame on the TV,
  and the laptop's screen on in every take. The makers' logos on the desk are painted out (the rules
  allow no third-party trademarks). The builder's face and body are never touched.

```
node video/camera-assets.mjs                       # the TV's frames and the labels
DFN_PYTHON=<python with deepfilternet> python video/camera.py --sound
python video/camera.py                             # the three clips, into .build/camera/
python video/camera.py --thumb                     # the picture for the thumbnail
npm run video
```

Without the clips the video still builds: no camera scenes, and Polly says the last line.
