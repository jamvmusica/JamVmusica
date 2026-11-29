"""Split the front-view Pearl snare into exploded-view parts (+ head and snare wires from two other shots).

Coordinates are in the 3000x2250 source space (measured on grid overlays).
"""
import json
import os
import sys

import cv2
import numpy as np
from scipy import ndimage

SP, OUT, JS_OUT = sys.argv[1], sys.argv[2], sys.argv[3]
SCALE = 0.5
rng = np.random.default_rng(11)

img = cv2.imread(os.path.join(SP, 'raw', 'TwKGvKSAEI0.jpg'))
alpha = cv2.imread(os.path.join(SP, 'cut', 'TwKGvKSAEI0.png'), cv2.IMREAD_UNCHANGED)[:, :, 3]
H, W = alpha.shape
YY, XX = np.mgrid[0:H, 0:W]


def curve(points):
    xs, ys = zip(*points)
    return np.interp(np.arange(W), xs, ys)[None, :]


TOP = curve([(360, 700), (905, 700), (955, 714), (1045, 714), (1100, 656), (1850, 656), (1905, 714), (2005, 714), (2060, 700), (2640, 700)])
BOT = curve([(360, 1602), (905, 1604), (955, 1588), (1045, 1588), (1100, 1642), (1850, 1642), (1905, 1588), (2005, 1588), (2060, 1604), (2640, 1602)])
BOT_EDGE = curve([(360, 1812), (900, 1838), (1500, 1852), (2100, 1838), (2640, 1812)])
X_IN = (XX >= 365) & (XX <= 2640)


def rect(x0, y0, x1, y1, r=0):
    m = np.zeros((H, W), np.uint8)
    if r:
        cv2.rectangle(m, (x0 + r, y0), (x1 - r, y1), 255, -1)
        cv2.rectangle(m, (x0, y0 + r), (x1, y1 - r), 255, -1)
        for cx, cy in [(x0 + r, y0 + r), (x1 - r, y0 + r), (x0 + r, y1 - r), (x1 - r, y1 - r)]:
            cv2.circle(m, (cx, cy), r, 255, -1, cv2.LINE_AA)
    else:
        cv2.rectangle(m, (x0, y0), (x1, y1), 255, -1)
    return m


def union(*ms):
    out = np.zeros((H, W), np.uint8)
    for m in ms:
        out = cv2.max(out, m)
    return out


def poly(pts):
    m = np.zeros((H, W), np.uint8)
    cv2.fillPoly(m, [np.array(pts, np.int32)], 255, cv2.LINE_AA)
    return m


# ---------------------------------------------------------------- hardware
rods_up = union(*[
    union(rect(cx - 15, 528, cx + 15, 822), rect(cx - 25, 520, cx + 25, 614), rect(cx - 22, 790, cx + 22, 826))
    for cx in (1000, 1965)
], *[
    union(rect(cx - 15, 560, cx + 15, 822), rect(cx - 26, 556, cx + 26, 650), rect(cx - 22, 790, cx + 22, 826))
    for cx in (440, 2592)
])
rods_low = union(*[
    union(rect(cx - 15, 1490, cx + 15, 1720), rect(cx - 22, 1488, cx + 22, 1530), rect(cx - 27, 1698, cx + 27, 1804))
    for cx in (1000, 1965)
], *[
    union(rect(cx - 15, 1462, cx + 15, 1700), rect(cx - 24, 1640, cx + 24, 1738))
    for cx in (418, 2588)
])
rods_up = cv2.min(rods_up, alpha)
rods_low = cv2.min(rods_low, alpha)
lugs = {
    'lugL': rect(390, 806, 548, 1497, 26), 'lugFL': rect(936, 798, 1104, 1517, 26),
    'lugFR': rect(1860, 798, 2032, 1517, 26), 'lugR': rect(2466, 806, 2630, 1497, 26),
}
lugs = {k: cv2.min(cv2.subtract(v, union(rods_up, rods_low)), alpha) for k, v in lugs.items()}
strainer = cv2.min(poly([(2633, 700), (2805, 700), (2805, 1460), (2725, 1595), (2604, 1595), (2604, 1430), (2633, 1430)]), alpha)
strainer = cv2.subtract(strainer, union(rods_low, *lugs.values()))
butt = cv2.min(poly([(300, 1305), (392, 1305), (392, 1440), (470, 1440), (470, 1595), (365, 1595), (300, 1425)]), alpha)
butt = cv2.subtract(butt, rods_low)
hardware = union(rods_up, rods_low, strainer, butt, *lugs.values())

# ---------------------------------------------------------------- badge (die-cut plaque on the shell)
gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY).astype(np.float32)
SX0, SX1, SY0, SY1 = 488, 2562, 640, 1652
col_med = np.median(gray[1250:1450], axis=0)
box = np.zeros((H, W), bool)
box[876:1214, 1280:1696] = True
diff = np.abs(gray - col_med[None, :]) > 32
badge = (diff & box).astype(np.uint8) * 255
badge = cv2.morphologyEx(badge, cv2.MORPH_CLOSE, np.ones((21, 21), np.uint8))
badge = ndimage.binary_fill_holes(badge > 0)
lab, n = ndimage.label(badge)
sizes = ndimage.sum(badge, lab, range(1, n + 1))
badge = ((lab == (np.argmax(sizes) + 1)) * 255).astype(np.uint8)
badge = cv2.dilate(badge, np.ones((5, 5), np.uint8))

# ---------------------------------------------------------------- hoops
hoop_top = ((alpha > 20) & (YY < TOP) & X_IN).astype(np.uint8) * 255
hoop_top = cv2.min(hoop_top, alpha)
hoop_top = cv2.subtract(hoop_top, union(rods_up, strainer))
hoop_bot = ((alpha > 20) & (YY > BOT) & (YY < BOT_EDGE) & X_IN).astype(np.uint8) * 255
hoop_bot = cv2.min(hoop_bot, alpha)
hoop_bot = cv2.subtract(hoop_bot, union(rods_low, strainer, butt))
# heal where rods passed in front of the hoops
hoops_img = cv2.inpaint(img, cv2.dilate(union(rods_up, rods_low), np.ones((7, 7), np.uint8)), 6, cv2.INPAINT_TELEA)

# ---------------------------------------------------------------- shell: rebuild a clean cylinder
shell_rect = np.zeros((H, W), bool)
shell_rect[SY0:SY1, SX0:SX1] = True
covered = ((YY < TOP + 4) | (YY > BOT - 4) | (hardware > 0) | (badge > 0)) & shell_rect
clean = shell_rect & ~cv2.dilate(covered.astype(np.uint8), np.ones((9, 9), np.uint8)).astype(bool)
# A matte cylinder: horizontal lighting profile fitted on columns the hardware never touches,
# a mild vertical falloff, and photo-matched grain. Fully rebuilt, so no lug/badge ghosts survive.
xs_all = np.arange(SX0, SX1)
good = np.ones(len(xs_all), bool)
for a, b in [(370, 568), (915, 1125), (1262, 1718), (1836, 2056), (2446, 2648)]:
    good &= ~((xs_all >= a) & (xs_all <= b))
prof = np.median(img[1250:1450, SX0:SX1].astype(np.float32), axis=0)
xn = (xs_all - SX0) / (SX1 - SX0)
prof_s = np.zeros_like(prof)
for c in range(3):
    coef = np.polyfit(xn[good], prof[good, c], 8)
    prof_s[:, c] = np.polyval(coef, xn)
rows_l = np.array([np.median(gray[y, SX0:SX1][good]) for y in range(SY0, SY1)])
rows_l = ndimage.gaussian_filter1d(rows_l, 18)
fac = np.clip(rows_l / np.median(rows_l), 0.9, 1.06)
grain_sigma = float(np.std(gray[1300:1400, 700:860] - cv2.GaussianBlur(gray[1300:1400, 700:860], (0, 0), 6)))
syn = prof_s[None, :, :] * fac[:, None, None]
syn += rng.normal(0, max(1.0, grain_sigma), syn.shape[:2])[..., None].astype(np.float32)
syn = cv2.GaussianBlur(syn, (0, 0), 0.6)
shell = img.copy()
shell[SY0:SY1, SX0:SX1] = np.clip(syn, 0, 255).astype(np.uint8)
# bearing edges + mounting holes revealed once the hardware is off
for y, c in [(SY0, 60), (SY0 + 1, 40), (SY1 - 1, -40), (SY1 - 2, -25)]:
    shell[y, SX0:SX1] = np.clip(shell[y, SX0:SX1].astype(int) + c, 0, 255)


def hole(cx, cy, r, ring=None):
    if ring:
        cv2.circle(shell, (cx, cy), r + 6, ring, -1, cv2.LINE_AA)
    cv2.circle(shell, (cx, cy), r, (20, 20, 22), -1, cv2.LINE_AA)
    cv2.circle(shell, (cx - r // 3, cy - r // 3), max(2, r // 4), (70, 70, 74), -1, cv2.LINE_AA)


for cx in (1020, 1946):
    hole(cx, 872, 9)
    hole(cx, 1442, 9)
hole(1488, 930, 13, ring=(185, 185, 190))
shell_mask = np.zeros((H, W), np.uint8)
shell_mask[SY0:SY1, SX0:SX1] = 255

# ---------------------------------------------------------------- stand (everything left behind the drum)
stand = ((alpha > 20) & (YY > 1440)).astype(np.uint8) * 255
stand = cv2.subtract(stand, union(hoop_bot, rods_low, strainer, butt, *lugs.values(), shell_mask))
stand[(YY < BOT_EDGE + 6) & X_IN & (YY > 1440)] = 0
stand = cv2.min(stand, alpha)

# ---------------------------------------------------------------- export
AX0, AY0, AX1, AY1 = 150, 480, 2880, 2250
AW, AH = AX1 - AX0, AY1 - AY0
os.makedirs(OUT, exist_ok=True)


def export(name, src, mask, scale=SCALE):
    ys_, xs_ = np.where(mask > 8)
    x0, x1, y0, y1 = xs_.min(), xs_.max() + 1, ys_.min(), ys_.max() + 1
    rgba = cv2.cvtColor(src[y0:y1, x0:x1], cv2.COLOR_BGR2BGRA)
    rgba[:, :, 3] = mask[y0:y1, x0:x1]
    w, h = max(1, int(round((x1 - x0) * scale))), max(1, int(round((y1 - y0) * scale)))
    small = cv2.resize(rgba, (w, h), interpolation=cv2.INTER_AREA)
    cv2.imwrite(os.path.join(OUT, f'{name}.webp'), small, [cv2.IMWRITE_WEBP_QUALITY, 86])
    return {'id': name, 'src': f'assets/parts/snare/{name}.webp',
            'x': round((x0 - AX0) / AW, 5), 'y': round((y0 - AY0) / AH, 5),
            'w': round((x1 - x0) / AW, 5), 'h': round((y1 - y0) / AH, 5)}


layout = [
    export('shell', shell, shell_mask),
    export('badge', img, cv2.min(badge, ((YY > 860) & (YY < 1230)).astype(np.uint8) * 255)),
    export('hoopBottom', hoops_img, hoop_bot),
    export('hoopTop', hoops_img, hoop_top),
    export('rodsUpper', img, rods_up),
    export('rodsLower', img, rods_low),
    export('strainer', img, strainer),
    export('butt', img, butt),
] + [export(k, img, v) for k, v in lugs.items()]

# ---------------------------------------------------------------- batter head (from the 3/4 shot): warp the ellipse to a flat disc
himg = cv2.imread(os.path.join(SP, 'raw', '7V_0OSQiO_E.jpg'))
halpha = cv2.imread(os.path.join(SP, 'cut', '7V_0OSQiO_E.png'), cv2.IMREAD_UNCHANGED)[:, :, 3]
hg = cv2.cvtColor(himg, cv2.COLOR_BGR2GRAY)
bright = ((hg > 165) & (halpha > 128)).astype(np.uint8)
bright = cv2.morphologyEx(bright, cv2.MORPH_CLOSE, np.ones((25, 25), np.uint8))
lab, n = ndimage.label(bright)
sizes = ndimage.sum(bright, lab, range(1, n + 1))
blob = (lab == (np.argmax(sizes) + 1)).astype(np.uint8)
cnts, _ = cv2.findContours(blob, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
(ecx, ecy), (ea, eb), eang = cv2.fitEllipse(max(cnts, key=cv2.contourArea))
R = int(max(ea, eb) / 2 * 0.985)
D = 2 * R
t = np.deg2rad(eang)
# affine: rotate ellipse axes onto x/y, stretch to a circle of radius R, move to the centre of a DxD tile
rot = np.array([[np.cos(t), np.sin(t)], [-np.sin(t), np.cos(t)]])
stretch = np.diag([D / ea, D / eb])
Mlin = stretch @ rot
M = np.hstack([Mlin, (np.array([R, R]) - Mlin @ np.array([ecx, ecy]))[:, None]])
disc = cv2.warpAffine(himg, M, (D, D), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
dmask = np.zeros((D * 4, D * 4), np.uint8)
cv2.circle(dmask, (D * 2, D * 2), int(R * 4 * 0.985), 255, -1, cv2.LINE_AA)
dmask = cv2.resize(dmask, (D, D), interpolation=cv2.INTER_AREA)
head = cv2.cvtColor(disc, cv2.COLOR_BGR2BGRA)
head[:, :, 3] = dmask
head = cv2.resize(head, (720, 720), interpolation=cv2.INTER_AREA)
cv2.imwrite(os.path.join(OUT, 'head.webp'), head, [cv2.IMWRITE_WEBP_QUALITY, 86])

# ---------------------------------------------------------------- snare wires (from the bottom shot): rotate flat, keep the dark mesh
wimg = cv2.imread(os.path.join(SP, 'raw', '5rgvY2-1-KI.jpg'))
p0, p1 = np.array([1235.0, 580.0]), np.array([2050.0, 1570.0])
ctr = (p0 + p1) / 2
ang = np.degrees(np.arctan2(p1[1] - p0[1], p1[0] - p0[0]))
Mr = cv2.getRotationMatrix2D((float(ctr[0]), float(ctr[1])), ang, 1.0)
rot_img = cv2.warpAffine(wimg, Mr, (W, H), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
L = np.linalg.norm(p1 - p0)
x0, x1 = int(ctr[0] - L / 2 - 78), int(ctr[0] + L / 2 + 78)
y0, y1 = int(ctr[1] - 118), int(ctr[1] + 118)
strip = rot_img[y0:y1, x0:x1]
sg = cv2.cvtColor(strip, cv2.COLOR_BGR2GRAY).astype(np.float32)
local_max = cv2.dilate(sg, np.ones((27, 27), np.uint8))
wire_a = np.clip((local_max - sg - 22) / 38, 0, 1)
sw = strip.shape[1]
plate = np.zeros_like(sg)
plate[:, :112] = 1
plate[:, sw - 112:] = 1
band = np.zeros_like(sg)
band[22:-22, :] = 1
a = np.maximum(wire_a * band, plate * (sg > 115))
a = cv2.GaussianBlur(a, (0, 0), 0.8)
wires = cv2.cvtColor(strip, cv2.COLOR_BGR2BGRA)
wires[:, :, 3] = (np.clip(a, 0, 1) * 255).astype(np.uint8)
ws = 1100 / sw
wires = cv2.resize(wires, (1100, int(strip.shape[0] * ws)), interpolation=cv2.INTER_AREA)
cv2.imwrite(os.path.join(OUT, 'wires.webp'), wires, [cv2.IMWRITE_WEBP_QUALITY, 88])

data = {
    'aspect': round(AW / AH, 5),
    'shell': {'x': round((SX0 - AX0) / AW, 5), 'w': round((SX1 - SX0) / AW, 5),
              'top': round((SY0 - AY0) / AH, 5), 'bottom': round((SY1 - AY0) / AH, 5)},
    'parts': layout,
    'head': {'src': 'assets/parts/snare/head.webp'},
    'wires': {'src': 'assets/parts/snare/wires.webp', 'aspect': round(wires.shape[1] / wires.shape[0], 4)},
}
with open(JS_OUT, 'w', encoding='utf-8') as fh:
    fh.write('// Generated by scripts/snare_parts.py — exploded-view layout of the Pearl snare (front view).\n')
    fh.write(f'export const SNARE_DATA = Object.freeze({json.dumps(data, indent=2)});\n')
print(json.dumps([(p['id'], p['w'], p['h']) for p in layout]))
