"""Straightens the shirt's collar, at the builder's request: on camera it stood up and open on one side
only. The cloth around the neck moves a little (at most some 30 px of 2880), following the shirt frame
by frame; the head is locked, so the face, the jaw and the ears are the recorded ones.

`Collar(frames, at)` tracks one phrase; `fix(img, k)` returns its frame k with the collar straight.
"""
import cv2
import numpy as np

# Where the shirt is, in one frame of each phrase (seconds in the takes): the collar's peak, the edge
# of the neck, the left and the right lapel's tips, the button.
SHIRT = {
    14.9: [(610, 863), (577, 947), (498, 1170), (984, 1103), (785, 1270)],
    20.5: [(592, 855), (570, 930), (483, 1166), (974, 1096), (770, 1266)],
    24.0: [(585, 858), (549, 947), (480, 1170), (961, 1106), (763, 1269)],
    26.0: [(562, 860), (545, 947), (468, 1178), (961, 1110), (755, 1281)],
    88.6: [(599, 897), (564, 986), (490, 1200), (984, 1145), (792, 1314)],
    95.3: [(587, 898), (560, 977), (483, 1212), (978, 1157), (770, 1333)],
    235.0: [(569, 846), (542, 927), (475, 1165), (941, 1111), (753, 1296)],
    245.0: [(549, 848), (525, 935), (448, 1190), (914, 1120), (716, 1323)],
    158.8: [(543, 851), (548, 949), (463, 1180), (921, 1113), (730, 1304)],
    195.3: [(495, 861), (503, 949), (431, 1175), (897, 1110), (698, 1306)],
}
MOVE = np.float32([(6, 20), (22, 4), (8, -28), (0, 14), (0, 0)])
# In the later takes the collar's peak is right under the jaw: moved as much, it would make a step.
LATE = np.float32([(4, 6), (15, 3), (8, -28), (0, 14), (0, 0)])
# The jaw, the ear and the cheek at 14.9 s: they never move.
STILL = np.float32([(585, 700), (600, 790), (640, 820), (655, 868), (690, 905), (740, 935), (800, 945), (860, 920), (893, 860)])
OVAL = (np.float32([772, 700]), np.float32([146, 243]))  # the head: centre and half axes
R = 95.0  # reach of each point, px
X0, Y0, X1, Y1 = 200, 500, 1300, 1500  # what is tracked


def grey(img):
    g = cv2.cvtColor(img[Y0:Y1, X0:X1], cv2.COLOR_BGR2GRAY)
    return cv2.createCLAHE(4.0, (10, 10)).apply(cv2.LUT(g, (np.linspace(0, 1, 256) ** 0.5 * 255).astype(np.uint8)))


def follow(greys, start, mask):
    """The affine map from frame `start` to every frame, from the features under the mask."""
    pts = cv2.goodFeaturesToTrack(greys[start], 500, 0.004, 9, mask=mask)
    maps = [None] * len(greys)
    maps[start] = np.float32([[1, 0, 0], [0, 1, 0]])
    lk = dict(winSize=(31, 31), maxLevel=4, criteria=(3, 30, 0.01))
    for order in (range(start + 1, len(greys)), range(start - 1, -1, -1)):
        guess, m = pts.copy(), maps[start]
        for k in order:
            q, ok, _ = cv2.calcOpticalFlowPyrLK(greys[start], greys[k], pts, guess.copy(), flags=cv2.OPTFLOW_USE_INITIAL_FLOW, **lk)
            back, ok2, _ = cv2.calcOpticalFlowPyrLK(greys[k], greys[start], q, pts.copy(), flags=cv2.OPTFLOW_USE_INITIAL_FLOW, **lk)
            good = (ok[:, 0] & ok2[:, 0]).astype(bool) & (np.abs(back - pts).max((1, 2)) < 1.5)
            if good.sum() >= 12:  # a hand in front is left out as an outlier
                a, _ = cv2.estimateAffinePartial2D(pts[good], q[good], ransacReprojThreshold=5)
                if a is not None: m = a.astype(np.float32)
            maps[k] = m
            guess = cv2.transform(pts, m)
    # The shirt moves smoothly: so does its map.
    a = np.stack(maps); w = np.exp(-np.arange(-6, 7) ** 2 / (2 * 1.6 ** 2)); w /= w.sum()
    p = np.pad(a, ((6, 6), (0, 0), (0, 0)), mode="edge")
    return np.stack([np.tensordot(w, p[k:k + 13], 1) for k in range(len(a))])


class Collar:
    def __init__(self, frames, at, fps, first):
        """frames: the phrase's raw frames; at: its first second; first: one frame at 14.9 s."""
        near = min(SHIRT, key=lambda t: abs(t - at - len(frames) / fps / 2))
        self.move = LATE if near > 150 else MOVE
        k = int(np.clip(round((near - at) * fps), 0, len(frames) - 1))
        g = [grey(f) for f in frames]
        self.shirt = np.float32(SHIRT[near])
        r = cv2.matchTemplate(frames[k][400:1100, 400:1100], first[560:900, 650:950], cv2.TM_CCOEFF_NORMED)
        _, _, _, l = cv2.minMaxLoc(r)
        self.head = np.float32([l[0] - 250, l[1] - 160])
        body = np.zeros(g[0].shape, np.uint8)
        off = np.float32([X0, Y0])
        q = self.shirt
        around = [q[0] + (-60, 60), q[3] + (-60, -190), q[3] + (60, 0), q[4] + (120, 90), q[4] + (-120, 90), q[2] + (-60, 20)]
        cv2.fillPoly(body, [np.int32(np.float32(around) - off)], 255)
        face = np.zeros(g[0].shape, np.uint8)
        c = OVAL[0] + self.head - off
        cv2.ellipse(face, (int(c[0]), int(c[1])), (135, 200), 0, 0, 360, 255, -1)
        body[face > 0] = 0
        self.body, self.skull = follow(g, k, body), follow(g, k, face)

    def fix(self, img, k):
        off = np.float32([X0, Y0])
        put = lambda pts, m: cv2.transform((np.float32(pts) - off).reshape(-1, 1, 2), m.astype(np.float32)).reshape(-1, 2) + off
        p = put(self.shirt, self.body[k])
        jaw = put(STILL + self.head, self.skull[k])
        centre = put([OVAL[0] + self.head], self.skull[k])[0]
        b = p[4]
        edge = p[1] * 0.45 + b * 0.55 + (-18, -8)  # the lapel's edge, half way down
        src = np.float32([*p, edge])
        mv = np.float32([*self.move, (10, 0)])
        still = np.float32([*jaw, b + (-330, -330), b + (-420, -60), b + (-260, 60), b + (300, 40), b + (330, -250), p[0] + (-150, -90), p[0] + (-20, -170), p[3] + (90, -190)])
        q = np.float32([*(src + mv), *still])
        d = np.float32([*-mv, *np.zeros_like(still)])
        near = np.exp(-((q[:, None] - q[None]) ** 2).sum(-1) / (2 * R * R)) + np.eye(len(q)) * 0.02
        w = np.linalg.solve(near, d)
        x0, y0 = (q.min(0) - 200).clip(0).astype(int)
        x1, y1 = (q.max(0) + 200).astype(int)
        y1 = min(y1, img.shape[0])
        X, Y = np.arange(x0, x1, dtype=np.float32), np.arange(y0, y1, dtype=np.float32)
        f = np.zeros((len(Y), len(X), 2), np.float32)
        for (qx, qy), ww in zip(q, w):
            f += (np.exp(-((Y - qy) ** 2) / (2 * R * R))[:, None] * np.exp(-((X - qx) ** 2) / (2 * R * R))[None])[..., None] * ww.astype(np.float32)
        # Nothing moves on the head: zero inside its oval and down to the ears' lobes, easing in below.
        r = np.sqrt(((X - centre[0]) / OVAL[1][0])[None] ** 2 + ((Y - centre[1]) / OVAL[1][1])[:, None] ** 2)
        s = np.clip((r - 1.03) / 0.22, 0, 1)
        h = np.clip((Y - centre[1] - 108) / 70, 0, 1)[:, None]
        f *= (s * s * (3 - 2 * s) * h * h * (3 - 2 * h))[..., None].astype(np.float32)
        yy, xx = np.mgrid[y0:y1, x0:x1].astype(np.float32)
        out = img.copy()
        out[y0:y1, x0:x1] = cv2.remap(img, xx + f[..., 0], yy + f[..., 1], cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
        return out
