"""Split the flat-lay Les Paul photo into exploded-view parts.

Outputs transparent WebP parts + a JS data module (positions normalised to the artboard).
Coordinates below are in the 3600x4500 source image space (measured on grid overlays).
"""
import json
import os
import sys

import cv2
import numpy as np

SP = sys.argv[1]
OUT = sys.argv[2]           # assets/parts/guitar
JS_OUT = sys.argv[3]        # js/motion/data/guitar-data.js
SCALE = 0.42

img = cv2.imread(os.path.join(SP, 'raw', 'lp.jpg'))
alpha = cv2.imread(os.path.join(SP, 'cut', 'lp.png'), cv2.IMREAD_UNCHANGED)[:, :, 3]
H, W = alpha.shape
rng = np.random.default_rng(7)

# ---------------------------------------------------------------- strings
samples = {  # y -> x of strings 0..5 (detected on scanlines)
    1250: [1657, 1703, 1747, 1793, 1838, 1883],
    1500: [1656, 1703, 1749, 1796, 1843, 1889],
    1990: [1654, 1704, 1752, 1802, 1851, 1901],
    3200: [1650, 1705, 1758, 1814, 1868, 1923],
}
ys = np.array(sorted(samples))
fits = []
for i in range(6):
    xs = np.array([samples[y][i] for y in ys])
    b, a = np.polyfit(ys, xs, 1)
    fits.append((a, b))


def sx(i, y):
    a, b = fits[i]
    return a + b * y


TAIL_Y = 3278
def saddle_y(x):  # tune-o-matic is slightly tilted (left end lower)
    return 3100 + (x - 1560) * (3065 - 3100) / (1998 - 1560)


string_mask = np.zeros((H, W), np.uint8)
for i in range(6):
    width = 11 if i < 3 else 9
    cv2.line(string_mask, (int(round(sx(i, 0))), 0), (int(round(sx(i, TAIL_Y))), TAIL_Y), 255, width, cv2.LINE_AA)
# shadows of strings sit slightly to the right on the body
shadow = np.roll(string_mask, 5, axis=1)
string_mask = cv2.max(string_mask, shadow)
roi = (slice(0, 3400), slice(1500, 2100))
clean = img.copy()
clean[roi] = cv2.inpaint(img[roi], string_mask[roi], 7, cv2.INPAINT_TELEA)

# ---------------------------------------------------------------- part masks
def capsule(p0, p1, r):
    m = np.zeros((H, W), np.uint8)
    cv2.line(m, p0, p1, 255, int(2 * r), cv2.LINE_AA)
    return m


def rrect(x0, y0, x1, y1, r):
    m = np.zeros((H, W), np.uint8)
    cv2.rectangle(m, (x0 + r, y0), (x1 - r, y1), 255, -1)
    cv2.rectangle(m, (x0, y0 + r), (x1, y1 - r), 255, -1)
    for cx, cy in [(x0 + r, y0 + r), (x1 - r, y0 + r), (x0 + r, y1 - r), (x1 - r, y1 - r)]:
        cv2.circle(m, (cx, cy), r, 255, -1, cv2.LINE_AA)
    return m


def circle(cx, cy, r):
    m = np.zeros((H, W), np.uint8)
    cv2.circle(m, (cx, cy), r, 255, -1, cv2.LINE_AA)
    return m


# neck: the fretboard strip (edges fitted on clean neck rows) down to the neck pickup
rows = list(range(700, 1700, 10))
lefts = [np.argmax(alpha[y] > 128) for y in rows]
rights = [W - 1 - np.argmax(alpha[y][::-1] > 128) for y in rows]
lf = np.polyfit(rows, lefts, 1)
rf = np.polyfit(rows, rights, 1)
NECK_END = 2188
pts = np.array([
    [np.polyval(lf, 0) - 2, 0], [np.polyval(rf, 0) + 2, 0],
    [np.polyval(rf, NECK_END - 18) + 1, NECK_END - 18], [np.polyval(rf, NECK_END) - 22, NECK_END],
    [np.polyval(lf, NECK_END) + 22, NECK_END], [np.polyval(lf, NECK_END - 18) - 1, NECK_END - 18],
], np.int32)
strip = np.zeros((H, W), np.uint8)
cv2.fillPoly(strip, [pts], 255, cv2.LINE_AA)
neck = strip.copy()
neck[:1790] = cv2.min(strip[:1790], alpha[:1790])

parts = {
    'neck': neck,
    'pickupNeck': rrect(1534, 2193, 2010, 2430, 20),
    'pickupBridge': rrect(1537, 2745, 2014, 2980, 20),
    'bridge': capsule((1562, 3100), (1997, 3064), 37),
    'tailpiece': capsule((1552, 3306), (2004, 3306), 44),
    'knob1': circle(2410, 3154, 71),
    'knob2': circle(2186, 3290, 71),
    'knob3': circle(2401, 3475, 71),
    'knob4': circle(2190, 3602, 71),
}
taken = np.zeros((H, W), np.uint8)
for m in parts.values():
    taken = cv2.max(taken, m)
# The body keeps its full silhouette: what sat on top of it is filled in below (cavities, pocket, studs).
body_mask = alpha.copy()
body_mask[:1795] = 0  # neck owns everything above the body

# ---------------------------------------------------------------- body: fill what the parts covered
body = clean.copy()


def patch(dst, mask, dy, dx=0):
    """Fill a footprint with real wood copied from a clean area dy/dx px away (feathered)."""
    m = cv2.GaussianBlur(cv2.dilate(mask, np.ones((11, 11), np.uint8)), (0, 0), 4).astype(np.float32) / 255
    src = np.roll(np.roll(dst, dy, axis=0), dx, axis=1).astype(np.float32)
    dst[:] = np.clip(src * m[..., None] + dst.astype(np.float32) * (1 - m[..., None]), 0, 255).astype(np.uint8)


# sources were chosen on the grid so they only contain bare body wood
patch(body, parts['bridge'], -130)
patch(body, parts['tailpiece'], -120)
patch(body, parts['knob1'], 170)
patch(body, parts['knob2'], 170)
patch(body, parts['knob3'], -170)
patch(body, parts['knob4'], -170)


def inner_shadow_fill(dst, mask, color, depth=26):
    """Dark routed cavity with soft inner shadow and subtle wood grain."""
    m = (mask > 127).astype(np.uint8)
    dist = cv2.distanceTransform(m, cv2.DIST_L2, 5)
    shade = np.clip(dist / depth, 0, 1) ** 0.6
    base = np.array(color, np.float32)
    grain = (rng.normal(0, 3.0, (H, 1)).astype(np.float32) * np.ones((1, W), np.float32))
    val = base[None, None, :] * (0.35 + 0.65 * shade[..., None]) + grain[..., None] * shade[..., None]
    sel = m.astype(bool)
    dst[sel] = np.clip(val[sel], 0, 255).astype(np.uint8)


# pickup cavities (slightly inset from the mounting ring)
inner_shadow_fill(body, rrect(1560, 2212, 1986, 2410, 16), (22, 16, 12))
inner_shadow_fill(body, rrect(1563, 2765, 1990, 2960, 16), (22, 16, 12))
# neck pocket (set-neck tenon route)
pocket = np.zeros((H, W), np.uint8)
pocket[1780:NECK_END] = neck[1780:NECK_END]
pocket = cv2.erode(pocket, np.ones((5, 5), np.uint8))
inner_shadow_fill(body, pocket, (30, 48, 70), depth=40)


def stud(dst, cx, cy, r, ring=True):
    cv2.circle(dst, (cx, cy), r + 6, (150, 150, 152) if ring else (40, 40, 40), -1, cv2.LINE_AA)
    cv2.circle(dst, (cx, cy), r, (18, 18, 20), -1, cv2.LINE_AA)
    cv2.circle(dst, (cx - r // 3, cy - r // 3), max(2, r // 4), (90, 90, 95), -1, cv2.LINE_AA)


for cx, cy in [(1562, 3100), (1997, 3064)]:
    stud(body, cx, cy, 13)
for cx, cy in [(1552, 3306), (2004, 3306)]:
    stud(body, cx, cy, 17)
for cx, cy in [(2410, 3154), (2186, 3290), (2401, 3475), (2190, 3602)]:
    stud(body, cx, cy, 12)

# ---------------------------------------------------------------- export
AX0, AY0, AX1, AY1 = 900, 0, 2660, 4010
AW, AH = AX1 - AX0, AY1 - AY0
os.makedirs(OUT, exist_ok=True)


def export(name, src, mask, fade_top=0):
    m = mask.copy()
    m = cv2.min(m, alpha) if name != 'body' else m
    if fade_top:
        ramp = np.clip(np.arange(H, dtype=np.float32) / fade_top, 0, 1) ** 1.6
        m = (m.astype(np.float32) * ramp[:, None]).astype(np.uint8)
    ys_, xs_ = np.where(m > 8)
    x0, x1, y0, y1 = xs_.min(), xs_.max() + 1, ys_.min(), ys_.max() + 1
    rgba = cv2.cvtColor(src[y0:y1, x0:x1], cv2.COLOR_BGR2BGRA)
    rgba[:, :, 3] = m[y0:y1, x0:x1]
    w, h = max(1, int(round((x1 - x0) * SCALE))), max(1, int(round((y1 - y0) * SCALE)))
    small = cv2.resize(rgba, (w, h), interpolation=cv2.INTER_AREA)
    cv2.imwrite(os.path.join(OUT, f'{name}.webp'), small, [cv2.IMWRITE_WEBP_QUALITY, 86])
    return {'id': name, 'src': f'assets/parts/guitar/{name}.webp',
            'x': round((x0 - AX0) / AW, 5), 'y': round((y0 - AY0) / AH, 5),
            'w': round((x1 - x0) / AW, 5), 'h': round((y1 - y0) / AH, 5)}


layout = [export('body', body, body_mask)]
layout.append(export('neck', clean, parts['neck'], fade_top=900))
for key in ['pickupNeck', 'pickupBridge', 'bridge', 'tailpiece', 'knob1', 'knob2', 'knob3', 'knob4']:
    layout.append(export(key, clean, parts[key]))


def norm(x, y):
    return [round((x - AX0) / AW, 5), round((y - AY0) / AH, 5)]


strings = []
for i in range(6):
    xs_ = sx(i, saddle_y(sx(i, 3082)))
    strings.append({
        'gauge': [2.6, 2.2, 1.9, 1.5, 1.2, 1.0][i],
        'wound': i < 3,
        'nut': {'part': 'neck', 'pt': norm(sx(i, 0), 0)},
        'saddle': {'part': 'bridge', 'pt': norm(xs_, saddle_y(xs_))},
        'tail': {'part': 'tailpiece', 'pt': norm(sx(i, TAIL_Y), TAIL_Y)},
    })

data = {'aspect': round(AW / AH, 5), 'parts': layout, 'strings': strings}
with open(JS_OUT, 'w', encoding='utf-8') as fh:
    fh.write('// Generated by scripts/guitar_parts.py — exploded-view layout of the flat-lay Les Paul.\n')
    fh.write('// x/y/w/h are fractions of the artboard; string points are anchored to the part they ride on.\n')
    fh.write(f'export const GUITAR_DATA = Object.freeze({json.dumps(data, indent=2)});\n')

# preview of the cleaned body for QA
prev = body.copy()
prev[body_mask < 20] = (30, 30, 30)
cv2.imwrite(os.path.join(SP, 'qa_guitar_body.jpg'), cv2.resize(prev[1700:4050, 850:2700], None, fx=0.4, fy=0.4))
print(json.dumps([(p['id'], p['w'], p['h']) for p in layout]))
