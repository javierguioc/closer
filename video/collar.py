"""Straightens the shirt's collar, at the builder's request: on camera it stood up and open on one side
only, so the neck opened twice as far on the left as on the right. The left collar moves in (at most some
60 px of 2880) and the right one out a little, following the shirt frame by frame; then the left one is
drawn further over the neck, until both edges come down alike. The head is locked, a hand in front is
laid back as recorded or left uncovered, and the skin under the cloth stays: the face, the ears and the
hands are never reshaped.

`Collar(frames, at)` tracks one phrase; `fix(img, k)` returns its frame k with the collar straight.
"""
from concurrent.futures import ThreadPoolExecutor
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
MOVE = np.float32([(8, 18), (56, 2), (48, -32), (14, 14), (0, 0)])
# The outer edge of the left collar, from its peak, and how it moves.
EDGE = np.float32([(-62, 48), (-32, 14)]), np.float32([(8, 20), (8, 18)])
# In the later takes the collar's peak is right under the jaw: its outer edge stays as recorded.
LATE = np.float32([(0, 3), (56, 2), (48, -32), (14, 14), (0, 0)])
LATE_EDGE = np.float32([(-62, 48), (-32, 14), (-58, 78), (-116, 93)]), np.zeros((4, 2), np.float32)
# The jaw, the ear and the cheek at 14.9 s: they never move.
STILL = np.float32([(585, 700), (600, 790), (740, 935), (800, 945), (860, 920), (893, 860)])
# The phrase where fingers rest on the collar, so bending them would show; and its frames where the
# hand sweeps across the bare neck, too blurred to cut out and to see bent.
FINGERS, SWEEP = 20.5, (7, 31, 35, 36, 37, 71)
# While the little finger rests on the edge of the neck it is skin on skin: read by hand, by frame, the
# centre of its tip and its middle knuckle. It is a capsule some 22 px wide on each side.
LITTLE = {8: (580, 915, 526, 1000), 9: (571, 898, 523, 980), 10: (576, 895, 520, 986), 12: (590, 914, 520, 993), 14: (596, 944, 526, 1027),
          17: (591, 970, 524, 1058), 20: (593, 985, 526, 1070), 23: (595, 995, 529, 1080), 26: (596, 1008, 528, 1092), 27: (598, 1016, 530, 1100), 28: (606, 1039, 534, 1118), 29: (629, 1073, 548, 1129)}
# What the left side still opens more than the right once straightened, px, at ROWS above the button: the
# shirt is drawn that much further over the neck, so both edges come down alike.
ROWS = (60, 120, 180, 240, 300, 345, 410)
COVER = {14.9: (0, 8, 11, 21, 39, 39, 0), 20.5: (0, 5, 10, 19, 32, 32, 0), 24.0: (0, 8, 12, 25, 44, 44, 0), 26.0: (0, 5, 9, 18, 30, 32, 0),
         88.6: (0, 12, 22, 33, 45, 74, 0), 95.3: (0, 8, 11, 17, 28, 32, 0), 235.0: (0, 9, 17, 34, 46, 44, 0), 245.0: (0, 0, 5, 20, 34, 34, 0),
         158.8: (0, 0, 5, 20, 29, 26, 0), 195.3: (0, 0, 10, 29, 38, 30, 0)}
OPEN = (20, 58, 91, 120, 147, 155, 150)  # where the straightened left edge is, px left of the button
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


def skin(img, floor=50, warm=14):
    """Where the picture is skin, a blurred hand over the black shirt included."""
    i = cv2.GaussianBlur(img, (0, 0), 1.5).astype(np.int16)
    return ((i.max(-1) > floor) & (i[..., 2] - i[..., 0] > warm)).astype(np.uint8)


def put(pts, m):
    """Points of the reference frame, where the map m takes them."""
    off = np.float32([X0, Y0])
    return cv2.transform((np.float32(pts) - off).reshape(-1, 1, 2), m.astype(np.float32)).reshape(-1, 2) + off


ABOVE = np.arange(-200, 900)  # rows above the button


def smooth(t):
    """A value given at ROWS, for every row of ABOVE."""
    return cv2.GaussianBlur(np.interp(ABOVE, ROWS, t).astype(np.float32).reshape(1, -1), (0, 0), 14, borderType=cv2.BORDER_REPLICATE)[0]


def ball(n):
    return cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (n, n))


class Collar:
    def __init__(self, frames, at, fps, first):
        """frames: the phrase's raw frames; at: its first second; first: one frame at 14.9 s."""
        near = min(SHIRT, key=lambda t: abs(t - at - len(frames) / fps / 2))
        self.fingers, self.cover = near == FINGERS, COVER[near]
        self.move, self.edge = (LATE, LATE_EDGE) if near > 150 else (MOVE, EDGE)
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
        self.choose(frames)
        self.ease(frames)

    def choose(self, frames):
        """The frame with the least hand in it: what the shirt looks like behind one."""
        x, y = np.int32(self.shirt[4])
        self.clean = min(range(len(frames)), key=lambda j: int(skin(frames[j][y - 330:y + 60:3, x - 420:x + 260:3]).sum()))
        self.plate = frames[self.clean].copy()

    def hand(self, img, k, head, box):
        """The hand in front of the shirt in frame k (0 to 1), and the same place without it; or None."""
        x0, y0, x1, y1 = box
        a, b = (np.vstack([self.body[j], [0, 0, 1]]) for j in (self.clean, k))
        o = np.array([[1, 0, X0], [0, 1, Y0], [0, 0, 1.0]])
        m = (np.array([[1, 0, -x0], [0, 1, -y0], [0, 0, 1.0]]) @ o @ b @ np.linalg.inv(a) @ np.linalg.inv(o))[:2]
        plate = cv2.warpAffine(self.plate, m, (x1 - x0, y1 - y0), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
        now = img[y0:y1, x0:x1]
        neck = cv2.dilate(skin(plate), ball(5))
        diff = cv2.GaussianBlur(cv2.absdiff(now, plate), (0, 0), 3).max(-1)
        out = skin(now) & (neck == 0) & (head > 1.2)
        out = cv2.morphologyEx(out.astype(np.uint8), cv2.MORPH_OPEN, ball(9))
        n, ids, stats, _ = cv2.connectedComponentsWithStats(out)
        big = [j for j in range(1, n) if stats[j, cv2.CC_STAT_AREA] > 2500]
        if not big: return None
        seed = np.isin(ids, big).astype(np.uint8)
        both = (seed | (skin(now) & (diff > 17) & (head > 1.2))).astype(np.uint8)
        both = cv2.morphologyEx(both, cv2.MORPH_CLOSE, ball(9))
        # A finger is wide; the sliver left where the neck's edge drifted from the clean frame is not.
        wide = cv2.morphologyEx(both, cv2.MORPH_OPEN, ball(27))
        both &= cv2.dilate(wide, ball(5))
        _, ids = cv2.connectedComponents(both)
        keep = np.unique(ids[(seed > 0) & (both > 0)])
        full = np.isin(ids, keep[keep > 0]).astype(np.uint8)
        # Round the finger there is shirt, not the bit of neck that was next to it.
        rim = cv2.dilate(skin(plate), ball(13)) & (1 - cv2.erode(wide, ball(3)))
        top = cv2.dilate(full, ball(9)) & (1 - rim)
        if min(LITTLE) <= k <= max(LITTLE):
            v = np.array([np.interp(k, list(LITTLE), [q[j] for q in LITTLE.values()]) for j in range(4)]) - (x0, y0, x0, y0)
            tip, knuckle = np.int32(v[:2] * 16), np.int32(v[2:] * 16)
            line = lambda a, b, n: cv2.line(np.zeros(full.shape, np.uint8), tuple(map(int, a)), tuple(map(int, b)), 1, n, cv2.LINE_8, 4)
            around = line(tip + (tip - knuckle) // 3, (tip + knuckle) // 2, 130)
            finger = line(tip, knuckle, 44)
            around[:, :max(int(v[0]) - 30, 0)] = 0  # only on the side of the neck
            full |= finger | (around & skin(now) & (diff > 12))
            top = np.where(around > 0, 0, top).astype(np.uint8) | finger
        return full, top, plate

    def over(self, k, X, Y):
        """For the box X, Y of frame k: px left of the button, the row above it, and the left edge there."""
        a = np.vstack([self.body[k], [0, 0, 1]])
        o = np.array([[1, 0, X0], [0, 1, Y0], [0, 0, 1.0]])
        m = np.linalg.inv(o @ a @ np.linalg.inv(o)).astype(np.float32)
        x, y = np.meshgrid(X, Y)
        u = self.shirt[4][0] - (m[0, 0] * x + m[0, 1] * y + m[0, 2])
        v = self.shirt[4][1] - (m[1, 0] * x + m[1, 1] * y + m[1, 2])
        at = np.clip(v + 200, 0, len(ABOVE) - 1).astype(np.int32)
        return u, v, at, smooth(OPEN)[at]

    def room(self, new, u, v, edge, r):
        """Row by row, the px of cloth between the neck and a hand over the collar; None without a hand."""
        there = (u > edge + 6) & (v < 370) & (r > 1.03) & (cv2.GaussianBlur(new[..., 0].astype(np.float32), (0, 0), 1.5) < 165)  # not the face; the wall is warm too, but light
        n, ids, stats, _ = cv2.connectedComponentsWithStats(cv2.morphologyEx(skin(new.astype(np.uint8)) * there.astype(np.uint8), cv2.MORPH_OPEN, ball(5)))
        big = [j for j in range(1, n) if stats[j, cv2.CC_STAT_AREA] > 4000]
        return np.where(np.isin(ids, big), u - edge, 400).min(1).astype(np.float32) if big else None

    def ease(self, frames):
        """How far the cloth may go in each frame: never across a hand, easing off towards it in the
        picture and in time, so the edge stays a clean line and doesn't jump when a hand comes by."""
        def cap(job):
            img, k = job
            new, X, Y, r = self.straight(img, k)[:4]
            u, v, at, edge = self.over(k, X, Y)
            free = self.room(new, u, v, edge, r)
            if free is None: return np.full(len(ABOVE), 400, np.float32)
            row = v[:, v.shape[1] // 2]
            free[row < 60] = 400  # below, the edges already meet
            cap = np.where(free < 400, 1.6 * np.maximum(free - 32, 0), 400)
            cloth = (new[..., 2] < 125) & (u > edge - 30) & (u < edge + free[:, None])
            across = np.flatnonzero((free < 40) & (cloth.sum(1) < 3))
            if len(across) > 30: cap[max(across[0] - 110, 0):across[-1]] = 0  # it goes on over the neck
            far = np.arange(len(cap))
            cap = (cap[None] + 0.5 * np.abs(far[:, None] - far[None])).min(1).astype(np.float32)
            cap = cv2.blur(cap.reshape(-1, 1), (1, 25))[:, 0]
            return np.interp(ABOVE, row[::-1], cap[::-1])
        with ThreadPoolExecutor(6) as pool: caps = np.float32(list(pool.map(cap, zip(frames, range(len(frames))))))
        caps = np.minimum(caps, 80)
        n = 3  # the least of the frames around, then their mean: never more than the frame itself allows
        caps = cv2.erode(caps, np.ones((2 * n + 1, 1)), borderType=cv2.BORDER_REPLICATE)
        self.caps = cv2.blur(caps, (1, 2 * n + 1), borderType=cv2.BORDER_REPLICATE)

    def close(self, new, k, X, Y, r):
        """Draws the left collar further over the neck: only cloth moves, the skin under it stays."""
        u, v, at, edge = self.over(k, X, Y)
        d, wide = np.minimum(smooth(self.cover), self.caps[k])[at], np.interp(v, (240, 340), (150, 85)).astype(np.float32)
        free = self.room(new, u, v, edge, r)
        if free is not None:  # the cloth is drawn from between the hand and the neck
            wide = np.minimum(wide, np.maximum(cv2.erode(free.reshape(-1, 1), np.ones((25, 1))) - 8, 1))
            d = np.minimum(d, 1.6 * wide)
        s = np.clip((edge + wide - u) / (wide + d), 0, 1)
        d = d * s * s * (3 - 2 * s) * np.clip((u - 5) / 20, 0, 1) * np.clip((r - 1.0) / 0.12, 0, 1)
        d = d.astype(np.float32)
        xx, yy = np.meshgrid(np.arange(len(X), dtype=np.float32), np.arange(len(Y), dtype=np.float32))
        red, blue = new[..., 2].astype(np.float32), new[..., 0].astype(np.float32)
        # Cloth is black, neutral and wide; the shadows between the fingers are warm or thin.
        solid = cv2.morphologyEx(((red < 100) & (red - blue < 16)).astype(np.uint8), cv2.MORPH_OPEN, ball(21))
        cloth = np.clip((115 - red) / 60, 0, 1) * cv2.dilate(solid, ball(9)) * (u > 0) * (r > 1.08)
        near = lambda z, f: cv2.remap(z, xx - d, yy, f, borderMode=cv2.BORDER_REPLICATE)
        on = near(cloth.astype(np.float32), cv2.INTER_LINEAR)[..., None]
        return new * (1 - on) + near(np.clip(new, 0, 255).astype(np.uint8), cv2.INTER_CUBIC) * on

    def straight(self, img, k):
        """The box round the collar with it straightened, and the hand to lay over it."""
        p = put(self.shirt, self.body[k])
        jaw = put(STILL + self.head, self.skull[k])
        centre = put([OVAL[0] + self.head], self.skull[k])[0]
        b = p[4]
        mid = p[1] * 0.45 + b * 0.55  # half way down the opening
        right = np.float32([(b[0] + 88, p[1][1] + 45), (b[0] + 58, mid[1])])  # its right edge
        src = np.float32([*p, mid + (-18, -8), *right, *(p[0] + self.edge[0])])
        mv = np.float32([*self.move, (40, 0), (16, 0), (12, 0), *self.edge[1]])
        still = np.float32([*jaw, b + (-420, -330), b + (-520, -60), b + (-300, 80), b + (320, 40), b + (350, -250), p[0] + (-190, -60), p[0] + (-20, -170), p[3] + (100, -190)])
        q = np.float32([*(src + mv), *still])
        d = np.float32([*-mv, *np.zeros_like(still)])
        near = np.exp(-((q[:, None] - q[None]) ** 2).sum(-1) / (2 * R * R)) + np.eye(len(q)) * 0.05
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
        warp = lambda z: cv2.remap(z, xx + f[..., 0], yy + f[..., 1], cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
        now = img[y0:y1, x0:x1]
        xx -= x0; yy -= y0
        new = warp(now)
        found = self.fingers and k not in SWEEP and self.hand(img, k, r, (x0, y0, x1, y1))
        if found:
            full, top, plate = found
            soft = lambda z, n: cv2.GaussianBlur(cv2.dilate(z, ball(n)).astype(np.float32), (0, 0), 2.5)[..., None]
            away = np.clip((r - 1.06) / 0.1, 0, 1)[..., None].astype(np.float32)  # the head stays out of it
            gone = away * soft((warp(full.astype(np.float32)) > 0.3).astype(np.uint8), 17)  # where the bent hand was
            new = new * (1 - gone) + warp(plate) * gone
            top = soft(top, 1)
        return new, X, Y, r, now, top if found else None

    def fix(self, img, k):
        new, X, Y, r, now, top = self.straight(img, k)
        new = self.close(new, k, X, Y, r)
        if top is not None: new = new * (1 - top) + now * top
        out = img.copy()
        y0, x0 = int(Y[0]), int(X[0])
        y1, x1 = y0 + len(Y), x0 + len(X)
        out[y0:y1, x0:x1] = np.clip(new + 0.5, 0, 255).astype(np.uint8)
        return out
