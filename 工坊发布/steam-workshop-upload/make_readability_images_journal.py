# -*- coding: utf-8 -*-
import os, math, random
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageOps

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.environ.get('WR_GAME', 'D:/steam/steamapps/common/魔女黏糊笔记')
SHOTS = os.environ.get('WR_SHOTS', 'D:/360/魔女黏糊笔记Mod工作区/Mod源码与发布/WitchReadability/tools')
OUT = os.environ.get('WR_OUT', HERE + '/previews_readability_v2')
os.makedirs(OUT, exist_ok=True)

F_TITLE = GAME + '/asset/font/站酷快乐体2016修订版.ttf'
F_BOLD = GAME + '/asset/font/荆南波波黑-Bold.ttf'
F_BODY = GAME + '/asset/font/Source_Han_Sans.ttf'
if not os.path.exists(F_TITLE):
    F_TITLE = '/usr/share/fonts/truetype/arphic/ukai.ttc'
    F_BOLD = '/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc'
    F_BODY = '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc'

W, H = 1280, 720
PAPER = (242, 230, 207)
PAPER_LT = (251, 244, 228)
PAPER_DK = (226, 207, 173)
INK = (40, 26, 21)
INK2 = (88, 63, 47)
RED = (185, 44, 37)
RED_DK = (121, 28, 29)
GOLD = (217, 151, 31)
GOLD_LT = (246, 205, 101)
PLUM = (86, 35, 61)
PINK = (214, 63, 119)
CREAM = (253, 246, 231)
GREEN = (52, 101, 77)
KRAFT = (206, 170, 116)

_FC = {}
_MEAS = ImageDraw.Draw(Image.new('RGB', (8, 8)))
def font(p, s):
    k = (p, s)
    if k not in _FC:
        _FC[k] = ImageFont.truetype(p, s)
    return _FC[k]
def tw(t, f):
    return _MEAS.textlength(t, font=f)
def fit(p, t, mw, s):
    while s > 18 and tw(t, font(p, s)) > mw:
        s -= 2
    return font(p, s)
def rgba(c, a=255):
    return (c[0], c[1], c[2], a)
def txt(img, xy, t, f, fill=INK, stroke=None, sw=0, anchor='la'):
    d = ImageDraw.Draw(img)
    d.text(xy, t, font=f, fill=rgba(fill), stroke_width=sw, stroke_fill=rgba(stroke) if stroke else None, anchor=anchor)
def shadow_text2(img, xy, t, f, fill=INK, stroke=CREAM, sw=3, shadow=(105, 61, 38), off=(4, 4)):
    d = ImageDraw.Draw(img)
    d.text((xy[0] + off[0], xy[1] + off[1]), t, font=f, fill=rgba(shadow), stroke_width=sw, stroke_fill=rgba(shadow))
    d.text(xy, t, font=f, fill=rgba(fill), stroke_width=sw, stroke_fill=rgba(stroke))
def text_layer(t, f, fill, stroke=None, sw=0):
    pad = 8
    bb = _MEAS.textbbox((0, 0), t, font=f, stroke_width=sw)
    w = int(bb[2] - bb[0] + pad * 2)
    h = int(bb[3] - bb[1] + pad * 2)
    lay = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    ImageDraw.Draw(lay).text((pad - bb[0], pad - bb[1]), t, font=f, fill=rgba(fill), stroke_width=sw, stroke_fill=rgba(stroke) if stroke else None)
    return lay
def rot_txt(img, cx, cy, t, f, fill=INK, stroke=None, sw=0, angle=0):
    lay = text_layer(t, f, fill, stroke, sw)
    if angle:
        lay = lay.rotate(angle, resample=Image.BICUBIC, expand=True)
    img.alpha_composite(lay, (int(cx - lay.width / 2), int(cy - lay.height / 2)))

def make_paper(seed=1, grid=True):
    rnd = random.Random(seed)
    g = Image.new('RGB', (1, H))
    gp = g.load()
    for y in range(H):
        t = y / float(H - 1)
        gp[0, y] = (int(PAPER_LT[0] * (1 - t) + PAPER[0] * t), int(PAPER_LT[1] * (1 - t) + PAPER[1] * t), int(PAPER_LT[2] * (1 - t) + PAPER[2] * t))
    img = g.resize((W, H), Image.BILINEAR).convert('RGBA')
    noise = Image.effect_noise((W, H), 26).convert('L')
    noise_rgb = ImageOps.colorize(noise, black=(118, 82, 52), white=(255, 248, 232))
    img = Image.blend(img.convert('RGB'), noise_rgb, 0.13).convert('RGBA')
    layer = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    for _ in range(18):
        x = rnd.randint(-80, W + 80)
        y = rnd.randint(-80, H + 80)
        rx = rnd.randint(100, 340)
        ry = rnd.randint(70, 230)
        col = rnd.choice([(168, 126, 76), (196, 158, 105), (255, 247, 232)])
        d.ellipse((x - rx, y - ry, x + rx, y + ry), fill=col + (rnd.randint(6, 14),))
    layer = layer.filter(ImageFilter.GaussianBlur(85))
    img.alpha_composite(layer)
    layer = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    for _ in range(1100):
        x = rnd.randint(0, W - 1)
        y = rnd.randint(0, H - 1)
        d.point((x, y), fill=(72, 46, 28, rnd.randint(12, 32)))
    for _ in range(90):
        x = rnd.randint(0, W)
        y = rnd.randint(0, H)
        ln = rnd.randint(16, 80)
        ang = rnd.uniform(-0.22, 0.22)
        d.line([(x, y), (x + ln * math.cos(ang), y + ln * math.sin(ang))], fill=(118, 82, 46, rnd.randint(10, 22)), width=1)
    if grid:
        for gx in range(24, W, 38):
            for gy in range(24, H, 38):
                d.point((gx, gy), fill=(108, 78, 52, 24))
    img.alpha_composite(layer)
    e = Image.new('L', (W, H), 0)
    ImageDraw.Draw(e).rectangle((0, 0, W - 1, H - 1), outline=255, width=44)
    e = e.filter(ImageFilter.GaussianBlur(38))
    dark = Image.new('RGBA', (W, H), (90, 56, 26, 0))
    dark.putalpha(e.point(lambda v: int(v * 0.38)))
    img.alpha_composite(dark)
    return img

def torn_pts(w, h, amp, seed):
    rnd = random.Random(seed)
    pts = []
    n = 16
    for i in range(n + 1):
        pts.append((w * i / n, rnd.uniform(-amp, amp)))
    for i in range(1, n + 1):
        pts.append((w + rnd.uniform(-amp, amp), h * i / n))
    for i in range(1, n + 1):
        pts.append((w - w * i / n, h + rnd.uniform(-amp, amp)))
    for i in range(1, n):
        pts.append((rnd.uniform(-amp, amp), h - h * i / n))
    return pts

def torn_card(img, box, fill=PAPER_LT, angle=0.0, amp=3.0, seed=1, outline=INK, ow=3, inner_lines=None, shadow=True):
    x0, y0, x1, y1 = box
    w = x1 - x0
    h = y1 - y0
    pad = 34
    poly = torn_pts(w, h, amp, seed)
    lay = Image.new('RGBA', (int(w + pad * 2), int(h + pad * 2)), (0, 0, 0, 0))
    pts = [(pad + p[0], pad + p[1]) for p in poly]
    if shadow:
        sh = Image.new('RGBA', lay.size, (0, 0, 0, 0))
        ImageDraw.Draw(sh).polygon([(p[0] + 5, p[1] + 7) for p in pts], fill=(34, 18, 10, 105))
        sh = sh.filter(ImageFilter.GaussianBlur(8))
        lay.alpha_composite(sh)
    d = ImageDraw.Draw(lay)
    d.polygon(pts, fill=rgba(fill))
    if inner_lines:
        for yy in inner_lines:
            d.line([(pad + 10, pad + yy), (pad + w - 10, pad + yy)], fill=(126, 96, 66, 48), width=1)
    d.line(pts + [pts[0]], fill=rgba(outline), width=ow, joint='curve')
    d.line([(p[0] + 1, p[1] + 1) for p in pts + [pts[0]]], fill=rgba(outline, 105), width=1)
    if angle:
        lay = lay.rotate(angle, resample=Image.BICUBIC, expand=True)
    cx = (x0 + x1) / 2.0
    cy = (y0 + y1) / 2.0
    img.alpha_composite(lay, (int(cx - lay.width / 2), int(cy - lay.height / 2)))

def add_tape_local(lay, cx, cy, w, h, angle=0.0, color=KRAFT + (198,), stripes=True):
    pad = 16
    t = Image.new('RGBA', (int(w + pad * 2), int(h + pad * 2)), (0, 0, 0, 0))
    d = ImageDraw.Draw(t)
    x0, y0, x1, y1 = pad, pad, pad + w, pad + h
    tooth = h / 4.0
    pts = [(x0, y0), (x1, y0), (x1, y0 + tooth), (x1 - 7, y0 + 2 * tooth), (x1, y0 + 3 * tooth), (x1, y1),
           (x0, y1), (x0, y1 - tooth), (x0 + 7, y1 - 2 * tooth), (x0, y1 - 3 * tooth), (x0, y0)]
    d.polygon(pts, fill=color)
    if stripes:
        for yy in (y0 + h * 0.30, y0 + h * 0.70):
            d.line([(x0 + 3, yy), (x1 - 3, yy)], fill=(176, 64, 50, 70), width=2)
    d.line([(x0, y0), (x1, y0)], fill=(92, 62, 36, 40), width=1)
    if angle:
        t = t.rotate(angle, resample=Image.BICUBIC, expand=True)
    lay.alpha_composite(t, (int(cx - t.width / 2), int(cy - t.height / 2)))

def tape(img, cx, cy, w, h, angle=0.0, color=KRAFT + (198,), stripes=True):
    add_tape_local(img, cx, cy, w, h, angle, color, stripes)

def photo_card(img, shot, center, width, angle=0.0, matte=10, ink_w=5, tapes=True, shadow_alpha=105):
    w = width
    h = int(round(shot.height * width / float(shot.width)))
    shot_r = shot.resize((w, h), Image.LANCZOS).convert('RGBA')
    ww = w + 2 * matte
    hh = h + 2 * matte
    pad = 24
    lay = Image.new('RGBA', (ww + pad * 2, hh + pad * 2), (0, 0, 0, 0))
    sh = Image.new('RGBA', lay.size, (0, 0, 0, 0))
    ImageDraw.Draw(sh).rounded_rectangle((pad + 5, pad + 8, pad + ww + 5, pad + hh + 8), radius=8, fill=(34, 18, 10, shadow_alpha))
    sh = sh.filter(ImageFilter.GaussianBlur(9))
    lay.alpha_composite(sh)
    d = ImageDraw.Draw(lay)
    d.rounded_rectangle((pad, pad, pad + ww, pad + hh), radius=4, fill=rgba(PAPER_LT), outline=rgba(INK), width=ink_w)
    d.rectangle((pad + matte - 2, pad + matte - 2, pad + matte + w + 2, pad + matte + h + 2), outline=rgba(INK), width=2)
    lay.alpha_composite(shot_r, (pad + matte, pad + matte))
    if tapes:
        add_tape_local(lay, pad + 58, pad + 3, 96, 27, 29)
        add_tape_local(lay, pad + ww - 58, pad + hh - 2, 94, 27, -26, (229, 213, 180, 205))
    if angle:
        lay = lay.rotate(angle, resample=Image.BICUBIC, expand=True)
    img.alpha_composite(lay, (int(center[0] - lay.width / 2), int(center[1] - lay.height / 2)))

def tag(img, cx, cy, t, f, bg=PAPER_LT, fg=INK, border=INK, angle=0.0, padx=12, pady=6, shadow=True):
    bb = _MEAS.textbbox((0, 0), t, font=f)
    w = int(bb[2] - bb[0] + padx * 2)
    h = int(bb[3] - bb[1] + pady * 2)
    lay = Image.new('RGBA', (w + 24, h + 24), (0, 0, 0, 0))
    if shadow:
        sh = Image.new('RGBA', lay.size, (0, 0, 0, 0))
        ImageDraw.Draw(sh).rounded_rectangle((16, 17, 16 + w, 17 + h), radius=8, fill=(36, 18, 9, 95))
        lay.alpha_composite(sh.filter(ImageFilter.GaussianBlur(4)))
    d = ImageDraw.Draw(lay)
    d.rounded_rectangle((12, 12, 12 + w, 12 + h), radius=7, fill=rgba(bg), outline=rgba(border), width=2)
    d.text((12 + padx - bb[0], 12 + pady - bb[1]), t, font=f, fill=rgba(fg))
    if angle:
        lay = lay.rotate(angle, resample=Image.BICUBIC, expand=True)
    img.alpha_composite(lay, (int(cx - lay.width / 2), int(cy - lay.height / 2)))

def stamp(img, cx, cy, t, size=21, angle=-3.0, color=RED, alpha=205, padx=13, pady=7, double=True):
    f = font(F_BOLD, size)
    bb = _MEAS.textbbox((0, 0), t, font=f)
    w = int(bb[2] - bb[0] + padx * 2)
    h = int(bb[3] - bb[1] + pady * 2)
    lay = Image.new('RGBA', (w + 18, h + 18), (0, 0, 0, 0))
    d = ImageDraw.Draw(lay)
    d.rounded_rectangle((9, 9, 9 + w, 9 + h), radius=8, outline=rgba(color, alpha), width=3)
    if double:
        d.rounded_rectangle((5, 5, 13 + w, 13 + h), radius=10, outline=rgba(color, int(alpha * 0.55)), width=1)
    d.text((9 + padx - bb[0], 9 + pady - bb[1]), t, font=f, fill=rgba(color, alpha))
    if angle:
        lay = lay.rotate(angle, resample=Image.BICUBIC, expand=True)
    img.alpha_composite(lay, (int(cx - lay.width / 2), int(cy - lay.height / 2)))

def circle_badge(img, cx, cy, r, t, f, fill=RED, fg=CREAM, outline=INK, angle=0.0):
    lay = Image.new('RGBA', (r * 2 + 14, r * 2 + 14), (0, 0, 0, 0))
    d = ImageDraw.Draw(lay)
    d.ellipse((7, 7, 7 + r * 2, 7 + r * 2), fill=rgba(fill), outline=rgba(outline), width=3)
    bb = d.textbbox((0, 0), t, font=f)
    d.text((7 + r - (bb[0] + bb[2]) / 2.0, 7 + r - (bb[1] + bb[3]) / 2.0), t, font=f, fill=rgba(fg))
    if angle:
        lay = lay.rotate(angle, resample=Image.BICUBIC, expand=True)
    img.alpha_composite(lay, (int(cx - lay.width / 2), int(cy - lay.height / 2)))

def marker(img, x0, y0, x1, y1, color=GOLD_LT, alpha=165):
    ov = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    d.polygon([(x0 + 5, y0 + 4), (x1 + 9, y0), (x1, y1 - 2), (x0, y1 + 2)], fill=rgba(color, alpha))
    img.alpha_composite(ov)

def hand_arrow(img, p0, p1, p2, color=RED, width=4, head=14):
    ov = Image.new('RGBA', img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    pts = []
    for i in range(41):
        t = i / 40.0
        x = (1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * p1[0] + t * t * p2[0]
        y = (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * p1[1] + t * t * p2[1]
        pts.append((x, y))
    d.line(pts, fill=rgba(color, 235), width=width, joint='curve')
    lx, ly = pts[-1]
    px, py = pts[-5]
    ang = math.atan2(ly - py, lx - px)
    for da in (2.55, -2.55):
        ex = lx + head * math.cos(ang + da)
        ey = ly + head * math.sin(ang + da)
        d.line([(lx, ly), (ex, ey)], fill=rgba(color, 235), width=width)
    img.alpha_composite(ov)

def hand_line(img, pts, color=INK, width=3, alpha=230):
    ov = Image.new('RGBA', img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    d.line(pts, fill=rgba(color, alpha), width=width, joint='curve')
    img.alpha_composite(ov)

def scribble_ring(img, box, color=RED, width=4, loops=2, seed=1):
    rnd = random.Random(seed)
    ov = Image.new('RGBA', img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    x0, y0, x1, y1 = box
    for _ in range(loops):
        ox = rnd.uniform(-2, 2)
        oy = rnd.uniform(-2, 2)
        d.ellipse((x0 + ox, y0 + oy, x1 + ox, y1 + oy), outline=rgba(color, 225), width=width)
    img.alpha_composite(ov)

def dotted_line(img, p0, p1, color=INK2, alpha=150, step=10):
    ov = Image.new('RGBA', img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    dx = p1[0] - p0[0]
    dy = p1[1] - p0[1]
    ln = math.hypot(dx, dy)
    n = max(1, int(ln / step))
    for i in range(n + 1):
        x = p0[0] + dx * i / n
        y = p0[1] + dy * i / n
        d.ellipse((x - 1, y - 1, x + 1, y + 1), fill=rgba(color, alpha))
    img.alpha_composite(ov)

def client_shot(demo):
    im = Image.open(SHOTS + '/_prev_%s.png' % demo).convert('RGB')
    s = 1734.0 / 1616.0
    x0 = 21 + 8 * s
    y0 = 31 * s
    w = 1600 * s
    h = 900 * s
    return im.crop((int(round(x0)), int(round(y0)), int(round(x0 + w)), int(round(y0 + h))))

def shot_annotated(demo, width, label=None):
    full = client_shot(demo)
    h = int(round(full.height * width / float(full.width)))
    shot = full.resize((width, h), Image.LANCZOS).convert('RGBA')
    s = width / 1717.0
    x0, y0, x1, y1 = [int(round(v * s)) for v in (76, 192, 445, 688)]
    ov = Image.new('RGBA', shot.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    d.rounded_rectangle((x0, y0, x1, y1), radius=int(18 * s) + 4, outline=rgba(RED, 230), width=4)
    d.rounded_rectangle((x0 - 2, y0 - 2, x1 + 2, y1 + 2), radius=int(18 * s) + 6, outline=rgba(RED, 150), width=2)
    shot.alpha_composite(ov)
    if label:
        fs = max(16, int(round(width * 0.033)))
        f = font(F_BOLD, fs)
        bb = _MEAS.textbbox((0, 0), label, font=f)
        twd = int(bb[2] - bb[0]) + 20
        thh = int(bb[3] - bb[1]) + 12
        tx = x1 + 10
        ty = y0 + 8
        if tx + twd > width - 4:
            tx = width - twd - 4
        ov2 = Image.new('RGBA', shot.size, (0, 0, 0, 0))
        d2 = ImageDraw.Draw(ov2)
        d2.rounded_rectangle((tx + 3, ty + 3, tx + twd + 3, ty + thh + 3), radius=6, fill=(30, 16, 9, 115))
        d2.rounded_rectangle((tx, ty, tx + twd, ty + thh), radius=6, fill=rgba(PAPER_LT, 248), outline=rgba(RED, 255), width=2)
        d2.text((tx + 10 - bb[0], ty + 6 - bb[1]), label, font=f, fill=rgba(RED, 255))
        shot.alpha_composite(ov2)
        hand_arrow(shot, (tx - 2, ty + thh // 2), (tx - 16, ty + thh // 2 + 10), (x1 + 3, y0 + 24), color=RED, width=3, head=9)
    return shot

def sepia_title(img):
    return img

# ---------------- 01 hero ----------------
def make_hero():
    img = make_paper(seed=11)
    torn_card(img, (42, 300, 568, 612), fill=PAPER_LT, angle=0.0, amp=3.0, seed=3, inner_lines=[58, 118, 178, 238])
    tag(img, 118, 42, '可读性 MOD', font(F_BOLD, 21), bg=RED, fg=CREAM, border=INK, angle=-2.5, padx=14, pady=7)
    t = 'WitchReadability'
    f = fit(F_TITLE, t, 600, 92)
    w1 = tw('Witch', f)
    shadow_text2(img, (42, 76), 'Witch', f, fill=INK, stroke=CREAM, sw=4, shadow=(107, 63, 39), off=(4, 4))
    shadow_text2(img, (42 + w1, 76), 'Readability', f, fill=RED_DK, stroke=CREAM, sw=4, shadow=(107, 63, 39), off=(4, 4))
    # wavy underline
    pts = []
    x_start = 46
    x_end = 46 + tw(t, f)
    for i in range(41):
        x = x_start + (x_end - x_start) * i / 40.0
        y = 172 + 3.2 * math.sin(i / 40.0 * math.pi * 5)
        pts.append((x, y))
    hand_line(img, pts, color=GOLD, width=5, alpha=230)
    sub = '悬停，整张卡牌放大'
    fsub = font(F_BOLD, 38)
    ws = tw(sub, fsub)
    marker(img, 40, 194, 48 + ws + 8, 236, GOLD_LT, 170)
    txt(img, (44, 188), sub, fsub, fill=INK)
    circle_badge(img, 64 + ws + 36, 216, 27, '1.9×', font(F_BOLD, 20), fill=RED, fg=CREAM, angle=-5)
    txt(img, (44, 254), '字大 · 清晰 · 不挡骰点', font(F_BOLD, 23), fill=INK2)
    # note card content
    txt(img, (70, 318), '悬停之后，你会得到：', font(F_BOLD, 23), fill=RED)
    hand_line(img, [(70, 352), (290, 351)], color=GOLD, width=3, alpha=200)
    rows = [
        ('悬停即放大 1.9×', '无需按键，移开鼠标自动收起'),
        ('6 个槽位都能放大', '三张手牌 / 主动牌 1·2 / 敌方牌'),
        ('固定在左侧安全区', '不挡 MIN / MAX 骰点与按钮'),
        ('2× 高清快照', '文字重新栅格化，放大后仍清晰'),
    ]
    for i, (main, note) in enumerate(rows):
        y = 366 + i * 60
        circle_badge(img, 80, y + 15, 14, str(i + 1), font(F_BOLD, 18), fill=RED, fg=CREAM)
        txt(img, (104, y), main, font(F_BOLD, 22), fill=INK)
        txt(img, (104, y + 29), note, font(F_BODY, 16), fill=INK2)
    txt(img, (44, 656), '客户端 Mod · 适用《魔女黏糊笔记》1.14 · 只读字段 / 不改存档', font(F_BODY, 16), fill=INK2)
    # main screenshot
    shot = shot_annotated('enemy', 640, label='放大件 1.9×')
    photo_card(img, shot, (925, 382), 640, angle=2.0, matte=10, ink_w=5)
    tag(img, 982, 608, '实机画面 · 1600×900', font(F_BODY, 16), bg=PAPER_LT, fg=INK2, border=INK2, angle=1.5, padx=10, pady=4)
    stamp(img, 1110, 660, '悬停即显 · 只读', size=21, angle=-3.0)
    # little doodles
    for (sx, sy, r) in [(1228, 624, 10), (616, 646, 6)]:
        ov = Image.new('RGBA', (W, H), (0, 0, 0, 0))
        d = ImageDraw.Draw(ov)
        d.polygon([(sx, sy - r), (sx + r * 0.28, sy - r * 0.28), (sx + r, sy), (sx + r * 0.28, sy + r * 0.28), (sx, sy + r), (sx - r * 0.28, sy + r * 0.28), (sx - r, sy), (sx - r * 0.28, sy - r * 0.28)], fill=rgba(GOLD, 220))
        img.alpha_composite(ov)
    save(img, '01_hero.jpg')

# ---------------- 02 slots ----------------
def make_slots():
    img = make_paper(seed=23)
    tag(img, 100, 38, '六个槽位', font(F_BOLD, 21), bg=RED, fg=CREAM, border=INK, angle=-2.0, padx=14, pady=7)
    title = '手牌 · 主动牌 · 敌方牌，都能放大'
    f = fit(F_TITLE, title, 960, 50)
    shadow_text2(img, (42, 70), title, f, fill=INK, stroke=CREAM, sw=3, shadow=(107, 63, 39), off=(3, 4))
    txt(img, (44, 136), '6 个槽位都能悬停放大：3 张手牌 + 2 张主动牌 + 1 张敌方卡牌', font(F_BODY, 20), fill=INK2)
    stamp(img, 1136, 102, '图鉴页 No.02', size=19, angle=4.0)
    shots = [
        ('hand2', 420, (234, 390), -3.2, '手牌 1 / 2 / 3', '三张常规手牌都能放大'),
        ('enemy', 412, (642, 368), 1.8, '敌方卡牌', '对手牌也能看清说明'),
        ('active1', 412, (1058, 390), -1.4, '主动牌 1 / 2', '冷却与说明一起放大'),
    ]
    for demo, wdt, cen, ang, label, sub in shots:
        shot = shot_annotated(demo, wdt)
        photo_card(img, shot, cen, wdt, angle=ang, matte=9, ink_w=4)
        tag(img, cen[0], 588, label, font(F_BOLD, 20), bg=PAPER_LT, fg=RED, border=RED, angle=-1.0 if cen[0] < 800 else 1.0, padx=12, pady=5)
        txt(img, (cen[0], 622), sub, font(F_BODY, 16), fill=INK2, anchor='ma')
    torn_card(img, (42, 652, 1238, 700), fill=PAPER_LT, angle=0.0, amp=2.2, seed=9, ow=2)
    txt(img, (64, 667), '悬停即显 · 移开即收 · 诅咒 / 千目遮罩可见时不显示放大件', font(F_BOLD, 18), fill=INK)
    # little red warning triangle
    ov = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    d.polygon([(1178, 676), (1192, 676), (1185, 664)], fill=rgba(GOLD, 230), outline=rgba(INK, 255))
    img.alpha_composite(ov)
    for (sx, sy, r) in [(80, 604, 7), (1220, 568, 8)]:
        ov = Image.new('RGBA', (W, H), (0, 0, 0, 0))
        d = ImageDraw.Draw(ov)
        d.polygon([(sx, sy - r), (sx + r * 0.28, sy - r * 0.28), (sx + r, sy), (sx + r * 0.28, sy + r * 0.28), (sx, sy + r), (sx - r * 0.28, sy + r * 0.28), (sx - r, sy), (sx - r * 0.28, sy - r * 0.28)], fill=rgba(GOLD, 210))
        img.alpha_composite(ov)
    save(img, '02_slots.jpg')

# ---------------- 03 detail ----------------
def make_detail():
    img = make_paper(seed=37)
    tag(img, 100, 34, '放大前后', font(F_BOLD, 21), bg=RED, fg=CREAM, border=INK, angle=-2.0, padx=14, pady=7)
    title = '放大 1.9×，字还是清楚的'
    f = fit(F_TITLE, title, 1000, 54)
    shadow_text2(img, (42, 68), title, f, fill=INK, stroke=CREAM, sw=3, shadow=(107, 63, 39), off=(3, 4))
    txt(img, (44, 136), '整张卡牌按约 2× 重新渲染后再裁剪；不是把原始小字直接拉大。', font(F_BODY, 20), fill=INK2)
    stamp(img, 1150, 96, '2× 高清快照', size=20, angle=5.0)
    raw = Image.open(SHOTS + '/_prev_active1.png').convert('RGB')
    native = raw.crop((1342, 712, 1534, 1004))
    big = raw.crop((102, 222, 473, 740))
    photo_card(img, native, (164, 402), 150, angle=-3.5, matte=9, ink_w=4)
    tag(img, 164, 262, '原生主动牌 · 1:1', font(F_BOLD, 18), bg=PAPER_LT, fg=INK2, border=INK2, angle=-2.0, padx=10, pady=4)
    txt(img, (164, 560), '11px 效果字', font(F_BOLD, 18), fill=RED, anchor='ma')
    # magnifier doodle
    ov = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    d.ellipse((232, 398, 306, 472), outline=rgba(INK, 225), width=5)
    d.line([(296, 462), (322, 488)], fill=rgba(INK, 225), width=7)
    d.ellipse((240, 406, 298, 464), outline=rgba(GOLD, 190), width=2)
    img.alpha_composite(ov)
    hand_arrow(img, (322, 420), (388, 500), (452, 416), color=RED, width=5, head=15)
    rot_txt(img, 368, 520, '悬停', font(F_BOLD, 26), fill=RED, angle=-3)
    photo_card(img, big, (732, 405), 305, angle=1.6, matte=10, ink_w=5)
    # callout notes
    notes = [
        ('① 整卡放大 1.9×', '牌图、牌名、费用、效果一起变大'),
        ('② 2× 快照重栅格化', '文字清晰，不是位图拉伸'),
        ('③ 只读，不重写卡面', '不补释义、不重排字体'),
    ]
    for i, (h1, h2) in enumerate(notes):
        y0 = 206 + i * 112
        torn_card(img, (968, y0, 1242, y0 + 84), fill=PAPER_LT, angle=0.0, amp=2.0, seed=40 + i, ow=2)
        txt(img, (986, y0 + 14), h1, font(F_BOLD, 21), fill=INK)
        txt(img, (986, y0 + 48), h2, font(F_BODY, 15), fill=INK2)
    hand_arrow(img, (964, 250), (928, 262), (886, 270), color=RED, width=3, head=10)
    hand_arrow(img, (964, 362), (928, 352), (886, 348), color=RED, width=3, head=10)
    hand_arrow(img, (964, 474), (928, 448), (886, 430), color=RED, width=3, head=10)
    # bottom strip
    torn_card(img, (42, 650, 1238, 700), fill=PAPER_LT, angle=0.0, amp=2.2, seed=61, ow=2)
    txt(img, (64, 665), '只读字段：不改规则文本 · 不补释义 · 不重排字体；放大件就是当前画面重新快照的像素。', font(F_BOLD, 18), fill=INK)
    for (sx, sy, r) in [(72, 596, 7), (1236, 596, 7), (1150, 626, 5)]:
        ov = Image.new('RGBA', (W, H), (0, 0, 0, 0))
        d = ImageDraw.Draw(ov)
        d.polygon([(sx, sy - r), (sx + r * 0.28, sy - r * 0.28), (sx + r, sy), (sx + r * 0.28, sy + r * 0.28), (sx, sy + r), (sx - r * 0.28, sy + r * 0.28), (sx - r, sy), (sx - r * 0.28, sy - r * 0.28)], fill=rgba(GOLD, 210))
        img.alpha_composite(ov)
    save(img, '03_detail.jpg')

# ---------------- 04 usage ----------------
def make_usage():
    img = make_paper(seed=53)
    tag(img, 104, 32, '安装与配置', font(F_BOLD, 21), bg=RED, fg=CREAM, border=INK, angle=-2.0, padx=14, pady=7)
    title = '订阅即用，悬停就放大'
    f = fit(F_TITLE, title, 980, 54)
    shadow_text2(img, (42, 66), title, f, fill=INK, stroke=CREAM, sw=3, shadow=(107, 63, 39), off=(3, 4))
    txt(img, (44, 134), '不需要改任何设置；想微调时，加载前写一行配置即可。', font(F_BODY, 20), fill=INK2)
    # left install note
    torn_card(img, (42, 178, 570, 626), fill=PAPER_LT, angle=0.0, amp=3.0, seed=17)
    txt(img, (68, 198), '安装三步', font(F_BOLD, 28), fill=RED)
    hand_line(img, [(68, 236), (208, 235)], color=GOLD, width=3, alpha=200)
    steps = [
        ('创意工坊点「订阅」', '确认条目已下载到本地'),
        ('mod.txt 中有 WitchReadability:on', '放在靠前位置即可'),
        ('重启游戏，标题栏出现「mod版本」', '看到即表示已启用'),
    ]
    for i, (main, note) in enumerate(steps):
        y = 254 + i * 78
        circle_badge(img, 82, y + 16, 15, str(i + 1), font(F_BOLD, 19), fill=RED, fg=CREAM)
        txt(img, (108, y), main, font(F_BOLD, 20), fill=INK)
        txt(img, (108, y + 30), note, font(F_BODY, 15), fill=INK2)
    # small real titlebar snippet
    titlebar = Image.open(SHOTS + '/_prev_active1.png').convert('RGB').crop((30, 4, 194, 29))
    titlebar = titlebar.resize((int(titlebar.width * 1.75), int(titlebar.height * 1.75)), Image.LANCZOS).convert('RGBA')
    ImageDraw.Draw(titlebar).rounded_rectangle((177, 2, 279, titlebar.height - 3), radius=4, outline=rgba(RED, 255), width=2)
    bd = Image.new('RGBA', (titlebar.width + 12, titlebar.height + 12), rgba(PAPER_LT, 255))
    bd.alpha_composite(titlebar, (6, 6))
    ImageDraw.Draw(bd).rectangle((0, 0, bd.width - 1, bd.height - 1), outline=rgba(INK, 255), width=3)
    img.alpha_composite(bd.rotate(1.2, resample=Image.BICUBIC, expand=True), (72, 506))
    txt(img, (72, 480), '实机标题栏', font(F_BOLD, 16), fill=INK2)
    txt(img, (378, 518), '红框 = 已启用', font(F_BOLD, 16), fill=RED)
    txt(img, (72, 586), '支持 6 个卡牌槽位 · 可与其他 Mod 共存', font(F_BODY, 16), fill=INK2)
    # right config card
    torn_card(img, (604, 164, 1244, 590), fill=(247, 238, 218), angle=0.0, amp=3.0, seed=29)
    # clip doodle
    ov = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    d.rounded_rectangle((1198, 140, 1214, 196), radius=8, outline=rgba(INK2, 230), width=3)
    d.rounded_rectangle((1202, 148, 1210, 190), radius=4, outline=rgba(INK2, 230), width=2)
    img.alpha_composite(ov)
    tag(img, 920, 166, '可选配置 · 不改也能用', font(F_BOLD, 20), bg=GOLD, fg=INK, border=INK, angle=-1.5, padx=13, pady=6)
    # code box
    ov = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    d.rounded_rectangle((626, 212, 1222, 508), radius=8, fill=(237, 224, 199, 255), outline=(142, 107, 70, 255), width=2)
    for yy in range(232, 500, 34):
        d.line([(640, yy), (1208, yy)], fill=(160, 128, 92, 38), width=1)
    img.alpha_composite(ov)
    code = [
        ('window.WitchReadabilityConfig = {', INK),
        ("  zoom: 1.9, left: '6vw', top: '24vh',", INK),
        ('  captureScale: 0   // 0 = 自动约 2×', INK2),
        ('};', INK),
        ('', INK),
        ('WitchReadability.getDiagnostics();', INK),
        ('WitchReadability.uninstall();', INK),
        ('// 移除放大浮层；不写存档、不联网', INK2),
    ]
    fc = font(F_BODY, 20)
    y = 226
    for line, col in code:
        if line:
            txt(img, (646, y), line, fc, fill=col)
        y += 34
    txt(img, (646, 520), '配置只需在加载前设置；运行中也可调用诊断 / 卸载。', font(F_BODY, 16), fill=INK2)
    txt(img, (646, 548), 'zoom 范围 1–4；captureScale 设为 1 可关闭超采样。', font(F_BODY, 15), fill=INK2)
    # bottom strip
    torn_card(img, (42, 640, 1240, 692), fill=PAPER_LT, angle=0.0, amp=2.2, seed=61, ow=2)
    txt(img, (64, 657), '只读 · 不联网 · 不写存档 · 不碰伤害/骰子/费用 · 可与其他 Mod 共存', font(F_BOLD, 18), fill=INK)
    txt(img, (44, 700), 'WitchReadability 是客户端本地 Mod；非官方作品，与游戏作者无关。', font(F_BODY, 14), fill=INK2)
    stamp(img, 1136, 616, '客户端 Mod', size=19, angle=-4.0)
    for (sx, sy, r) in [(1230, 594, 7), (596, 636, 5)]:
        ov = Image.new('RGBA', (W, H), (0, 0, 0, 0))
        d = ImageDraw.Draw(ov)
        d.polygon([(sx, sy - r), (sx + r * 0.28, sy - r * 0.28), (sx + r, sy), (sx + r * 0.28, sy + r * 0.28), (sx, sy + r), (sx - r * 0.28, sy + r * 0.28), (sx - r, sy), (sx - r * 0.28, sy - r * 0.28)], fill=rgba(GOLD, 210))
        img.alpha_composite(ov)
    save(img, '04_usage.jpg')

def save(img, name):
    out = img.convert('RGB')
    path = os.path.join(OUT, name)
    out.save(path, 'JPEG', quality=92, subsampling=0)
    print(name, out.size, os.path.getsize(path))

if __name__ == '__main__':
    make_hero()
    make_slots()
    make_detail()
    make_usage()