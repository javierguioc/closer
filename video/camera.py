"""The on-camera scenes: from the raw takes (video/presenter/raw/takes.mp4, never committed) to one
finished clip per scene in video/.build/camera/, with its sound and the times of its captions.

  picture  HDR to SDR, colour and light; the TV shows backdrop.html frame by frame, the laptop stays
           on in every take (a still of itself); two framings, so a cut between takes reads as a cut.
  sound    echo out (WPE), noise out (DeepFilterNet), a little warmth and presence, one level.

The builder's face, body and words are never changed: takes are chosen and cut. The shirt's collar is
straightened at their request (collar.py; --as-worn leaves it as it was).

Needs numpy, scipy, soundfile, opencv-python-headless and nara_wpe, and for --sound a second Python with
deepfilternet (DFN_PYTHON). Usage: python video/camera.py --sound | --thumb | --still | (nothing: the clips)
"""
import json, os, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import cv2
import numpy as np
import scipy.signal as ss
import soundfile as sf
from collar import Collar

HERE = Path(__file__).resolve().parent
RAW = HERE / "presenter" / "raw"
OUT = HERE / ".build" / "camera"
FFMPEG = str(HERE.parent / "node_modules" / "ffmpeg-static" / ("ffmpeg.exe" if os.name == "nt" else "ffmpeg"))
FPS, W, H, SR = 30, 2880, 1620, 48000
GAP = 0.28

# Each phrase: from, to (seconds in the takes), its caption, its framing and how the framing moves.
# «wide» shows the room, «close» the builder, «tv» ends pushed in on the TV («pan»
# too, from the builder), and «desk» is the laptop
# and the TV under the voice, for a phrase read from the notes.
SCENES = {
    "00-intro": dict(tv=4.2, phrases=[
        (13.94, 16.08, "I’m Javier, a software engineer.", "wide"),
        (16.94, 18.69, "I wanted to manage my money better.", "desk"),
        (19.30, 22.07, "Should I travel, buy an apartment, or invest?", "wide"),
        (22.99, 25.02, "I wanted to see how close I really was.", "close"),
        (25.20, 26.78, "So I built Closer.", "tv"),
    ]),
    "12a-aha": dict(tv=9.0, phrases=[
        (88.06, 89.32, "This was my aha moment.", "wide"),
        (94.45, 96.33, "I taught it to learn from you.", "close"),
    ]),
    "14-close": dict(tv=5.0, phrases=[
        (233.84, 236.07, "Closer is not about having more money.", "wide"),
        (243.54, 246.53, "It is about getting closer to what matters most for you,", "close"),
        (158.05, 159.54, "your family, or your startup.", "wide"),
        (194.78, 196.07, "Every day, closer.", "pan"),
    ]),
}
HASHTAG = (161.48, 164.23)  # said over the end card

FRAMES = {"wide": (0, 0, 2880), "close": (30, 262, 1760), "tv": (0, 0, 2880), "pan": (30, 262, 1760), "tv-end": (1545, 520, 1330), "desk": (1330, 560, 1500)}
TV = np.float32([[1851.5, 643.5], [2862.5, 600], [2833, 1306], [1821.4, 1151.5]])
LAPTOP = np.float32([[1474, 767], [1825, 781], [1807, 1028], [1450, 1002]])
STILL = 235.0  # a moment with the laptop on
THUMB = 89.1  # the finger up at «aha»

TONEMAP = (f"scale={W}:{H}:flags=lanczos,zscale=t=linear:npl=203,format=gbrpf32le,zscale=p=bt709,"
           "tonemap=tonemap=mobius:param=0.3:desat=0,zscale=t=bt709:m=bt709:r=tv,format=yuv420p")


def frames(start, count):
    cmd = [FFMPEG, "-loglevel", "error", "-ss", f"{start:.3f}", "-i", str(RAW / "takes.mp4"), "-an",
           "-vf", f"fps={FPS},{TONEMAP},format=bgr24", "-frames:v", str(count), "-f", "rawvideo", "-"]
    p = subprocess.Popen(cmd, stdout=subprocess.PIPE, bufsize=W * H * 3)
    last = None
    for _ in range(count):
        b = p.stdout.read(W * H * 3)
        if len(b) == W * H * 3:
            last = np.frombuffer(b, np.uint8).reshape(H, W, 3)
        yield last
    p.stdout.close(); p.wait()


# ---- light and colour: fixed maps, so nothing flickers ----
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
# A soft light on the builder; the walls and the window fall off around it.
_d = np.sqrt(((xx - 830) / 1050) ** 2 + ((yy - 900) / 980) ** 2)
LIGHT = np.clip(1.0 - 0.46 * np.clip(_d - 0.62, 0, 1.15) ** 0.9, 0.45, 1)[..., None]
# The TV's green spills a little on the wall and the desk around it.
_t = np.exp(-(((xx - 2330) / 760) ** 2 + ((yy - 960) / 560) ** 2))[..., None]
SPILL = 1 + _t * (np.float32([0.03, 0.09, -0.07]))
x = np.linspace(0, 1, 256, dtype=np.float32)
CURVE = np.clip(np.where(x < 0.5, 0.5 * (2 * x) ** 1.07, 1 - 0.5 * (2 - 2 * x) ** 1.07), 0, 1)
LUT = np.stack([np.clip(CURVE * g, 0, 1) for g in (1.055, 1.0, 0.955)], -1)  # b g r: less yellow
GAIN = (LIGHT * SPILL).astype(np.float32)


def quad_mask(q, feather):
    m = np.zeros((H, W), np.float32)
    cv2.fillConvexPoly(m, np.round(q * 16).astype(np.int32), 1.0, cv2.LINE_AA, 4)
    return cv2.GaussianBlur(m, (0, 0), feather)[..., None]


TV_MASK = quad_mask(TV, 1.1)
# The microphone's foam covers the TV's lower left corner.
MIC = np.float32([[1770, 1110], [1785, 1103], [1800, 1099.5], [1815, 1099.5], [1830, 1103], [1845, 1112], [1855, 1122], [1864, 1136],
                  [1869, 1150], [1870, 1160], [1868, 1175], [1862, 1190], [1850, 1230], [1735, 1230], [1722, 1200], [1726, 1170], [1745, 1130]])
TV_MASK = TV_MASK * (1 - quad_mask(MIC, 1.0))
# A ghost of the TV's own text on its right frame: covered with the clean frame 125 px below.
GHOST = quad_mask(np.float32([[2844, 792], [2876, 792], [2872, 912], [2839, 912]]), 3)[780:925, 2830:2880]
# The rules allow no third-party trademarks: the makers' logos on the TV, the webcam and the
# microphone are painted over with what is around them (x0 y0 x1 y1).
LOGOS = [(2226, 1224, 2260, 1243), (2112, 583, 2146, 611), (2068, 588, 2100, 608), (1742, 1204, 1784, 1230)]
LAP_MASK = quad_mask(LAPTOP, 1.5)
TV_M = cv2.getPerspectiveTransform(np.float32([[0, 0], [1280, 0], [1280, 720], [0, 720]]), TV)
tb = (590, 1320, 1810, 2880)  # y0 y1 x0 x1 around the TV
lb = (750, 1050, 1435, 1845)


def look(img, tv, still):
    """One raw frame to a finished one, still at 2880 × 1620."""
    y0, y1, x0, x1 = lb
    f = img.copy()
    m = LAP_MASK[y0:y1, x0:x1]
    f[y0:y1, x0:x1] = (f[y0:y1, x0:x1] * (1 - m) + still[y0:y1, x0:x1] * m).astype(np.uint8)
    f[780:925, 2830:2880] = (f[780:925, 2830:2880] * (1 - GHOST) + f[905:1050, 2825:2875] * GHOST).astype(np.uint8)
    for lx0, ly0, lx1, ly1 in LOGOS:
        p = f[ly0 - 12:ly1 + 12, lx0 - 12:lx1 + 12]
        hole = np.zeros(p.shape[:2], np.uint8); hole[12:-12, 12:-12] = 255
        f[ly0 - 12:ly1 + 12, lx0 - 12:lx1 + 12] = cv2.inpaint(p, hole, 3, cv2.INPAINT_TELEA)
    f = cv2.merge([cv2.LUT(f[..., c], LUT[:, c]) for c in range(3)])
    grey = cv2.cvtColor(f, cv2.COLOR_BGR2GRAY)[..., None]
    f = (grey + (f - grey) * 1.0) * GAIN
    y0, y1, x0, x1 = tb
    m = TV_MASK[y0:y1, x0:x1]
    shift = np.array([[1, 0, -x0], [0, 1, -y0], [0, 0, 1]], np.float32) @ TV_M
    s = cv2.warpPerspective(tv, shift, (x1 - x0, y1 - y0), flags=cv2.INTER_AREA, borderMode=cv2.BORDER_REPLICATE).astype(np.float32) / 255
    s = cv2.GaussianBlur(s, (0, 0), 0.9)
    s = s * 0.93 + np.float32([0.05, 0.05, 0.045])  # a screen in a lit room is never black
    glow = cv2.GaussianBlur(s * m, (0, 0), 26)
    f[y0:y1, x0:x1] = f[y0:y1, x0:x1] * (1 - m) + s * m + glow * 0.10
    return f


ease = lambda v: float(np.clip(v, 0, 1) ** 2 * (3 - 2 * np.clip(v, 0, 1)))


def crop(kind, k, n):
    """The framing at frame k of n: a slow push-in, or for «tv» and «pan» a move onto the TV at the end."""
    x0, y0, w = FRAMES[kind]
    p = k / max(1, n - 1)
    if kind in ("tv", "pan"):
        e = ease((p - 0.42) / 0.58)
        x1, y1, w1 = FRAMES["tv-end"]
        x0, y0, w = x0 + (x1 - x0) * e, y0 + (y1 - y0) * e, w + (w1 - w) * e
    elif kind == "desk":
        x0, w = x0 + 90 * p, w - 40 * p
    else:
        z = 1 - 0.035 * p
        cx, cy = (830, 760)
        x0, y0, w = cx + (x0 - cx) * z, cy + (y0 - cy) * z, w * z
    s = 1920 / w
    return np.float32([[s, 0, -x0 * s], [0, s, -y0 * s]])


def overlay(f, img, x, y, a):
    if a <= 0.01: return
    h, w = img.shape[:2]; x, y = int(round(x)), int(round(y))
    al = img[..., 3:].astype(np.float32) / 255 * a
    f[y:y + h, x:x + w] = f[y:y + h, x:x + w] * (1 - al) + img[..., :3].astype(np.float32) / 255 * al


pop = lambda v: 1 - (1 - np.clip(v, 0, 1)) ** 3


def graphics(scene, f, t, starts):
    """What slides in beside the builder. t: seconds in the scene; starts: when each phrase starts."""
    if scene != "00-intro": return
    g = lambda n: cv2.imread(str(OUT / f"{n}.png"), cv2.IMREAD_UNCHANGED)
    a = pop((t - 0.35) / 0.4) * (1 - pop((t - starts[1] + 0.12) / 0.12))
    if a > 0: overlay(f, g("name"), 925 + 60 * (1 - a), 205, a)
    # The question the video answers, there from the first frames.
    a = pop((t - 0.05) / 0.3) * (1 - pop((t - starts[1] + 0.12) / 0.12))
    if a > 0: overlay(f, g("hook"), 925 + 40 * (1 - a), 40, a)
    end = starts[3] - 0.12
    x = 880
    for n, at in zip(("chip-1", "chip-2", "chip-3"), CHIPS):
        img = g(n); v = pop((t - starts[2] - at) / 0.3) * (1 - pop((t - end) / 0.12))
        overlay(f, img, x, 60 + 50 * (1 - v), v); x += img.shape[1] - 34


CHIPS = (0.45, 1.05, 2.0)  # when each option is said, seconds into its phrase


def tv_frame(at):
    return cv2.imread(str(OUT / "tv" / f"{int(at * FPS) % 720:04d}.jpg"))


def plan(name):
    """The scene's phrases on whole frames: (from, frames, caption, framing, start)."""
    out, t = [], 0
    P = SCENES[name]["phrases"]
    for i, (a, b, text, kind) in enumerate(P):
        # A phrase that runs on in the same take keeps rolling instead of cutting to a pause.
        runs_on = i + 1 < len(P) and 0 <= P[i + 1][0] - b < 0.7
        lead = 0.0 if i and 0 <= a - P[i - 1][1] < 0.7 else 0.10
        tail = P[i + 1][0] - b if runs_on else (GAP if i + 1 < len(P) else 0.30)
        n = round((b - a + lead + tail) * FPS)
        out.append(dict(at=a - lead, n=n, text=text, kind=kind, start=t / FPS, say=(t / FPS + lead, t / FPS + lead + b - a)))
        t += n
    return out, t


def clip(name):
    phrases, total = plan(name)
    starts = [p["start"] for p in phrases]
    still = cv2.GaussianBlur(next(frames(STILL, 1)), (0, 0), 1.6)
    enc = subprocess.Popen([FFMPEG, "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", "1920x1080", "-r", str(FPS), "-i", "-",
                            "-c:v", "libx264", "-preset", "medium", "-crf", "14", "-threads", "6", "-pix_fmt", "yuv420p", str(OUT / f"{name}.mp4")], stdin=subprocess.PIPE)
    k = 0
    # Consecutive phrases of the same framing are one shot, so its push-in doesn't restart.
    shots = []
    for i, p in enumerate(phrases):
        joined = i and p["kind"] == phrases[i - 1]["kind"]
        shots.append(shots[-1] if joined else i)
    collar = "--as-worn" not in sys.argv
    first = next(frames(14.9, 1)) if collar else None
    def one(job):
        img, k, m = job
        t = k / FPS
        f = cv2.warpAffine(look(img, tv_frame(SCENES[name]["tv"] + t), still), m, (1920, 1080), flags=cv2.INTER_AREA if m[0, 0] < 0.8 else cv2.INTER_CUBIC)
        graphics(name, f, t, starts)
        return (np.clip(f, 0, 1) * 255 + 0.5).astype(np.uint8).tobytes()
    with ThreadPoolExecutor(6) as pool:
        for i, p in enumerate(phrases):
            group = [q for j, q in enumerate(phrases) if shots[j] == shots[i]]
            size = sum(q["n"] for q in group); before = sum(q["n"] for q in group if q["start"] < p["start"])
            batch = []
            shot = frames(p["at"], p["n"])
            if collar and p["kind"] != "desk":  # the shirt is in the picture
                shot = list(shot)
                fixer = Collar(shot, p["at"], FPS, first)
                shot = pool.map(fixer.fix, shot, range(len(shot)))
            for j, img in enumerate(shot):
                batch.append((img, k, crop(p["kind"], before + j, size))); k += 1
                if len(batch) == 12 or j == p["n"] - 1:
                    for b in pool.map(one, batch): enc.stdin.write(b)
                    batch = []
    enc.stdin.close(); enc.wait()
    print(name, f"{total / FPS:.2f} s")


# ---- sound ----
def dry():
    spans = [(p[0], p[1]) for s in SCENES.values() for p in s["phrases"]] + [HASHTAG]
    done = OUT / "dry.json"  # the slow part runs again only when the phrases change
    if done.exists() and done.read_text() == json.dumps(spans): return
    from nara_wpe.wpe import wpe_v8
    subprocess.run([FFMPEG, "-y", "-loglevel", "error", "-i", str(RAW / "takes.mp4"), "-map", "0:a:0", "-ar", str(SR), str(OUT / "takes.wav")], check=True)
    a, _ = sf.read(OUT / "takes.wav"); a = a.T
    out = np.zeros_like(a[0])
    for s, e in spans:  # each phrase with a few seconds around it, so the filter learns the room
        i, j = int(max(0, s - 3) * SR), int((e + 3) * SR)
        _, _, X = ss.stft(a[:, i:j], SR, nperseg=1536, noverlap=1152)
        Y = wpe_v8(X.transpose(1, 0, 2), taps=10, delay=3, iterations=3)
        _, y = ss.istft(Y.transpose(1, 0, 2), SR, nperseg=1536, noverlap=1152)
        u, v = int((s - 0.35) * SR), int((e + 0.45) * SR)
        out[u:v] = y.mean(0)[u - i:v - i]
    sf.write(OUT / "wpe.wav", out.astype(np.float32), SR)
    code = ("import torch,soundfile as sf;from df.enhance import enhance,init_df;m,s,_=init_df();a,r=sf.read('wpe.wav',dtype='float32');x=torch.from_numpy(a)[None];n=r*20;"
            "sf.write('dry.wav',torch.cat([enhance(m,s,x[:,i:i+n],atten_lim_db=16) for i in range(0,x.shape[1],n)],1)[0].numpy(),r)")
    subprocess.run([os.environ.get("DFN_PYTHON", sys.executable), "-c", code], cwd=OUT, check=True, capture_output=True)
    done.write_text(json.dumps(spans))


# Warmth, less box, presence, a de-esser and gentle compression; the level is set per phrase.
VOICE = ("highpass=f=75,equalizer=f=170:t=q:w=0.9:g=2.5,equalizer=f=380:t=q:w=1.1:g=-3,equalizer=f=3400:t=q:w=1:g=2.5,"
         "highshelf=f=9000:g=2,deesser=i=0.35,acompressor=threshold=0.09:ratio=2.8:attack=8:release=140:makeup=1.6")


def phrase(at, length, name):
    f = OUT / f"{name}.wav"
    base = ["-ss", f"{at:.3f}", "-t", f"{length:.3f}", "-i", str(OUT / "dry.wav")]
    subprocess.run([FFMPEG, "-y", "-loglevel", "error", *base, "-af", f"{VOICE},alimiter=limit=0.8:level=false", "-ar", str(SR), "-ac", "1", str(f)], check=True)
    a, _ = sf.read(f)
    loud = a[np.abs(ss.hilbert(a)) > 0.02 * np.abs(a).max()] if len(a) else a
    a = a * (10 ** (-21.2 / 20) / (np.sqrt(np.mean(loud ** 2)) + 1e-9))
    peak = np.abs(a).max()
    if peak > 0.85: a = np.tanh(a / peak * 1.15) / np.tanh(1.15) * 0.85
    n = int(0.012 * SR); a[:n] *= np.linspace(0, 1, n); n = int(0.06 * SR); a[-n:] *= np.linspace(1, 0, n)
    return a


def sound():
    dry()
    for name in SCENES:
        ph, total = plan(name)
        track = np.zeros(round(total / FPS * SR))
        for i, p in enumerate(ph):
            y = phrase(p["at"], p["n"] / FPS, "tmp"); s = round(p["start"] * SR); y = y[:len(track) - s]
            track[s:s + len(y)] += y
        sf.write(OUT / f"{name}.wav", track, SR)
        (OUT / f"{name}.json").write_text(json.dumps(dict(duration=total / FPS, lines=[dict(text=p["text"], start=p["say"][0], end=p["say"][1]) for p in ph])))
        print(name, round(total / FPS, 2), "s")
    sf.write(OUT / "hashtag.wav", phrase(HASHTAG[0] - 0.08, HASHTAG[1] - HASHTAG[0] + 0.3, "tmp"), SR)


if __name__ == "__main__":
    if "--sound" in sys.argv: sound()  # prints each scene's length
    elif "--thumb" in sys.argv:  # the thumbnail's picture: one frame, for the thumb card in card.html
        still = cv2.GaussianBlur(next(frames(STILL, 1)), (0, 0), 1.6)
        s = 1920 / 2700
        img = next(frames(THUMB, 1))
        if "--as-worn" not in sys.argv:
            p = next(q for q in plan("12a-aha")[0] if q["at"] <= THUMB < q["at"] + q["n"] / FPS)
            shot = list(frames(p["at"], p["n"]))
            k = round((THUMB - p["at"]) * FPS)
            img = Collar(shot, p["at"], FPS, next(frames(14.9, 1))).fix(shot[k], k)
        tv = tv_frame(9)  # without its tagline, which the picture's edge would cut
        hole = np.zeros(tv.shape[:2], np.uint8); hole[200:470, 1000:] = 255
        tv = cv2.GaussianBlur(cv2.inpaint(tv, hole, 5, cv2.INPAINT_TELEA), (0, 0), 14) * (hole[..., None] > 0) + tv * (hole[..., None] == 0)
        f = cv2.warpAffine(look(img, tv.astype(np.uint8), still), np.float32([[s, 0, -150 * s], [0, s, 0]]), (1920, 1080), flags=cv2.INTER_AREA)
        cv2.imwrite(str(OUT / "thumb.jpg"), np.clip(f, 0, 1) * 255, [cv2.IMWRITE_JPEG_QUALITY, 95])
    elif "--still" in sys.argv:
        still = cv2.GaussianBlur(next(frames(STILL, 1)), (0, 0), 1.6)
        for n, (at, kind, s, t) in enumerate([(14.6, "wide", 8, 1), (21.6, "wide", 8, 7), (74, "wide", 12, 0), (105, "close", 12, 0)]):
            f = cv2.warpAffine(look(next(frames(at, 1)), tv_frame(s), still), crop(kind, 0, 2), (1920, 1080), flags=cv2.INTER_AREA)
            if n < 2: graphics("00-intro", f, t, [0, 2.5, 4.6, 7.6, 9.8])
            cv2.imwrite(str(OUT / f"still{n}.png"), np.clip(f, 0, 1) * 255)
    else:
        only = [a for a in sys.argv[1:] if a in SCENES]
        for name in only or SCENES: clip(name)
