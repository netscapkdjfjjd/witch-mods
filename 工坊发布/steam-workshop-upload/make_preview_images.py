# -*- coding: utf-8 -*-
"""Generate game-styled Steam Workshop preview images for WitchFlow."""
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageOps
import os
import math

GAME = r'D:\steam\steamapps\common\魔女黏糊笔记'
OUT = r'D:\360\魔女黏糊笔记Mod工作区\工坊发布\steam-workshop-upload\previews'
os.makedirs(OUT, exist_ok=True)

F_TITLE = os.path.join(GAME, 'asset', 'font', '站酷快乐体2016修订版.ttf')
F_BOLD = os.path.join(GAME, 'asset', 'font', '荆南波波黑-Bold.ttf')
F_BODY = os.path.join(GAME, 'asset', 'font', 'Source_Han_Sans.ttf')

INK = (20, 8, 16, 255)
CREAM = (255, 243, 226, 255)
PINK = (255, 47, 126, 255)
PINK_DARK = (179, 18, 84, 255)
YELLOW = (255, 210, 63, 255)
ORANGE = (255, 138, 61, 255)
PLUM = (34, 13, 30, 255)
PLUM2 = (59, 17, 42, 255)
WHITE = (255, 255, 255, 255)

_font_cache = {}


def font(path, size):
    key = (path, size)
    if key not in _font_cache:
        _font_cache[key] = ImageFont.truetype(path, size)
    return _font_cache[key]


def crop_game(path):
    im = Image.open(path).convert('RGB')
    w, h = im.size
    if (w, h) == (1616, 939):
        return im.crop((8, 31, 1608, 931))
    if (w, h) == (1936, 1056):
        return im.crop((8, 33, 1928, 1113 - 60))
    return im


def gradient_bg(size=(1280, 720), top=(28, 10, 26), bottom=(54, 13, 38)):
    w, h = size
    base = Image.new('RGBA', size, top + (255,))
    px = base.load()
    for y in range(h):
        t = y / max(1, h - 1)
        r = int(top[0] + (bottom[0] - top[0]) * t)
        g = int(top[1] + (bottom[1] - top[1]) * t)
        b = int(top[2] + (bottom[2] - top[2]) * t)
        for x in range(w):
            px[x, y] = (r, g, b, 255)
    return base


def add_pattern(img, step=46, alpha=22, color=(255, 47, 126)):
    w, h = img.size
    layer = Image.new('RGBA', img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    c = color if len(color) == 3 else color[:3]
    for x in range(-h, w + h, step):
        d.line([(x, 0), (x + h, h)], fill=c + (alpha,), width=2)
    img.alpha_composite(layer)


def add_stars(img, spots, color=(255, 210, 63)):
    layer = Image.new('RGBA', img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    c = color if len(color) == 4 else color + (255,)
    for (cx, cy, r) in spots:
        pts = []
        for i in range(8):
            ang = -math.pi / 2 + i * math.pi / 4
            rad = r if i % 2 == 0 else r * 0.34
            pts.append((cx + rad * math.cos(ang), cy + rad * math.sin(ang)))
        d.polygon(pts, fill=c, outline=INK)
    img.alpha_composite(layer)


def shadow_text(img, xy, text, fnt, fill=CREAM, stroke=INK, stroke_w=4, shadow=(4, 5), anchor='la'):
    layer = Image.new('RGBA', img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    x, y = xy
    if shadow:
        d.text((x + shadow[0], y + shadow[1]), text, font=fnt, fill=(9, 3, 8, 220), stroke_width=stroke_w + 1,
               stroke_fill=(9, 3, 8, 220), anchor=anchor)
    d.text((x, y), text, font=fnt, fill=fill, stroke_width=stroke_w, stroke_fill=stroke, anchor=anchor)
    img.alpha_composite(layer)
    return d.textbbox((x, y), text, font=fnt, stroke_width=stroke_w, anchor=anchor)


def draw_text(img, xy, text, fnt, fill=CREAM, stroke=None, stroke_w=0, anchor='la'):
    layer = Image.new('RGBA', img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    d.text(xy, text, font=fnt, fill=fill, stroke_width=stroke_w, stroke_fill=stroke, anchor=anchor)
    img.alpha_composite(layer)


def draw_diamond(img, cx, cy, r, fill, outline=INK, width=3):
    layer = Image.new('RGBA', img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    d.polygon([(cx, cy - r), (cx + r, cy), (cx, cy + r), (cx - r, cy)], fill=fill)
    d.line([(cx, cy - r), (cx + r, cy), (cx, cy + r), (cx - r, cy), (cx, cy - r)], fill=outline, width=width)
    img.alpha_composite(layer)


def panel(img, box, radius, fill, outline=None, width=0, shadow=True):
    if shadow:
        sh = Image.new('RGBA', img.size, (0, 0, 0, 0))
        ds = ImageDraw.Draw(sh)
        b = (box[0] + 5, box[1] + 7, box[2] + 5, box[3] + 7)
        ds.rounded_rectangle(b, radius=radius, fill=(6, 2, 6, 180))
        sh = sh.filter(ImageFilter.GaussianBlur(4))
        img.alpha_composite(sh)
    layer = Image.new('RGBA', img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    d.rounded_rectangle(box, radius=radius, fill=fill, outline=outline, width=width)
    img.alpha_composite(layer)


def pill(img, xy, text, fnt, bg=YELLOW, fg=INK, pad_x=16, pad_y=6, outline=INK, width=3, radius=None):
    tmp = Image.new('RGBA', img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(tmp)
    bbox = d.textbbox((0, 0), text, font=fnt)
    tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
    w = tw + pad_x * 2
    h = th + pad_y * 2 + 4
    x, y = xy
    r = radius if radius is not None else h // 2
    panel(img, (x, y, x + w, y + h), r, bg, outline, width, shadow=True)
    draw_text(img, (x + pad_x - bbox[0], y + pad_y - bbox[1] + 2), text, fnt, fg)
    return w, h


def screenshot_card(img, shot, center, width, angle=-2.0, border_pink=True, border_yellow=False):
    """Paste a stylized rotated screenshot with ink frame and colored offset."""
    aspect = shot.size[1] / shot.size[0]
    w = width
    h = int(w * aspect)
    shot_r = shot.resize((w, h), Image.LANCZOS).convert('RGBA')
    frame_pad = 8
    outer = ImageOps.expand(shot_r, border=frame_pad + 4, fill=INK)
    inner = ImageOps.expand(shot_r, border=frame_pad, fill=CREAM)
    art = Image.new('RGBA', outer.size, (0, 0, 0, 0))
    art.alpha_composite(outer)
    off = 4
    art.alpha_composite(inner, (off, off))
    # colored offset shadow plate
    plate = Image.new('RGBA', (art.size[0] + 24, art.size[1] + 24), (0, 0, 0, 0))
    pd = ImageDraw.Draw(plate)
    col = PINK if border_pink else YELLOW
    pd.rounded_rectangle((10, 12, art.size[0] + 12, art.size[1] + 14), radius=14, fill=col)
    if border_yellow:
        pd.rounded_rectangle((4, 4, art.size[0] + 4, art.size[1] + 4), radius=14, fill=YELLOW)
    plate.alpha_composite(art, (2, 2))
    # shadow
    shadow = Image.new('RGBA', (plate.size[0] + 60, plate.size[1] + 60), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    sd.rounded_rectangle((28, 34, plate.size[0] + 26, plate.size[1] + 32), radius=18, fill=(0, 0, 0, 170))
    shadow = shadow.filter(ImageFilter.GaussianBlur(10))
    rot = plate.rotate(angle, expand=True, resample=Image.BICUBIC)
    rot_shadow = shadow.rotate(angle, expand=True, resample=Image.BICUBIC)
    cx, cy = center
    px = int(cx - rot.size[0] / 2)
    py = int(cy - rot.size[1] / 2)
    img.alpha_composite(rot_shadow, (int(cx - rot_shadow.size[0] / 2), int(cy - rot_shadow.size[1] / 2)))
    img.alpha_composite(rot, (px, py))


def save_jpg(img, name, quality=90):
    path = os.path.join(OUT, name)
    rgb = img.convert('RGB')
    rgb.save(path, 'JPEG', quality=quality, optimize=True, progressive=True)
    sz = os.path.getsize(path)
    if sz > 1000000:
        rgb.save(path, 'JPEG', quality=82, optimize=True, progressive=True)
        sz = os.path.getsize(path)
    print(name, rgb.size, sz, 'bytes')
    return path


# ---------------------------------------------------------------------------
# 1) Hero: title art + panel
# ---------------------------------------------------------------------------
def make_hero():
    img = gradient_bg()
    title_shot = crop_game(r'D:\360\魔女黏糊笔记Mod工作区\逆向与诊断\witch-click\lab\installed-start.png')
    bg = title_shot.resize((1280, 720), Image.LANCZOS).convert('RGBA')
    # darken background slightly
    dark = Image.new('RGBA', (1280, 720), (12, 4, 12, 84))
    bg.alpha_composite(dark)
    img.alpha_composite(bg)
    add_pattern(img, step=58, alpha=14, color=(255, 47, 126))
    add_stars(img, [(1175, 70, 16), (1015, 640, 11), (1240, 505, 9), (820, 665, 12), (935, 55, 8)], YELLOW)

    # left slanted panel
    layer = Image.new('RGBA', (1280, 720), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    d.polygon([(0, 0), (700, 0), (606, 720), (0, 720)], fill=(22, 8, 22, 238))
    img.alpha_composite(layer)
    d2 = ImageDraw.Draw(img)
    d2.line([(700, 0), (606, 720)], fill=PINK, width=12)
    d2.line([(684, 0), (590, 720)], fill=YELLOW, width=4)
    d2.line([(0, 690), (598, 690)], fill=(255, 255, 255, 26), width=2)

    pill(img, (52, 42), '性能优化 MOD', font(F_BOLD, 25), bg=YELLOW, fg=INK, pad_x=18, pad_y=7)

    # title: Witch (cream) + Flow (yellow)
    f_title = font(F_TITLE, 106)
    w_witch = d2.textlength('Witch', font=f_title)
    shadow_text(img, (48, 92), 'Witch', f_title, fill=CREAM, stroke=INK, stroke_w=6, shadow=(5, 6))
    shadow_text(img, (48 + w_witch + 2, 92), 'Flow', f_title, fill=YELLOW, stroke=INK, stroke_w=6, shadow=(5, 6))

    shadow_text(img, (54, 214), '魔女黏糊笔记 · 战斗加速', font(F_BOLD, 43), fill=PINK, stroke=INK, stroke_w=4, shadow=(3, 4))
    shadow_text(img, (56, 282), '点牌更跟手 · 回合更顺 · 写盘不卡手', font(F_BOLD, 25), fill=CREAM, stroke=INK, stroke_w=3, shadow=(2, 3))

    rows = [
        ('1', '战斗等待 ÷4', '（1-8× 可调）'),
        ('2', '战斗内每回合写 1 次盘', '（过渡 / 新回合）'),
        ('3', '异步保存 · 不阻塞操作', ''),
        ('4', '兼容 WitchQoL / AllAssets / CardInherit', ''),
    ]
    y = 338
    for idx, main, note in rows:
        panel(img, (52, y, 580, y + 48), 14, (255, 255, 255, 22), outline=(255, 255, 255, 38), width=2, shadow=False)
        # number badge
        db = ImageDraw.Draw(img)
        db.rounded_rectangle((62, y + 7, 96, y + 41), radius=10, fill=YELLOW, outline=INK, width=3)
        draw_text(img, (79, y + 24), idx, font(F_BOLD, 21), INK, anchor='mm')
        x_text = 110
        bbox = draw_text(img, (x_text, y + 24), main, font(F_BOLD, 22 if idx != '4' else 19), CREAM, anchor='lm')
        if note:
            tw = d2.textlength(main, font=font(F_BOLD, 22))
            draw_text(img, (x_text + tw + 6, y + 25), note, font(F_BOLD, 18), (255, 210, 63, 235), anchor='lm')
        y += 60

    shadow_text(img, (54, 668), '客户端 Mod · 适用于《魔女黏糊笔记》1.14 · 不改存档 / 随机数 / 伤害', font(F_BOLD, 17), fill=(255, 243, 226, 220), stroke=INK, stroke_w=2, shadow=(2, 2))

    # corner speed badge
    badge = Image.new('RGBA', (260, 260), (0, 0, 0, 0))
    bd = ImageDraw.Draw(badge)
    bd.ellipse((12, 12, 244, 244), fill=YELLOW, outline=INK, width=10)
    bd.ellipse((30, 30, 226, 226), outline=(255, 255, 255, 120), width=3)
    bd.text((128, 108), '×4', font=font(F_TITLE, 86), fill=INK, anchor='mm', stroke_width=3, stroke_fill=INK)
    bd.text((128, 185), 'SPEED', font=font(F_BOLD, 24), fill=INK, anchor='mm')
    badge = badge.rotate(-7, expand=True, resample=Image.BICUBIC)
    # shadow
    sh = Image.new('RGBA', badge.size, (0, 0, 0, 0))
    sh.paste((0, 0, 0, 170), (0, 0), badge)
    sh = sh.filter(ImageFilter.GaussianBlur(8))
    img.alpha_composite(sh, (1018, 421))
    img.alpha_composite(badge, (1005, 407))

    # small ribbon under badge
    pill(img, (952, 640), '可调 1-8×', font(F_BOLD, 22), bg=PINK, fg=CREAM, pad_x=18, pad_y=7)
    return save_jpg(img, '01_hero.jpg', 92)


# ---------------------------------------------------------------------------
# 2) Battle speed
# ---------------------------------------------------------------------------
def make_battle():
    img = gradient_bg(top=(26, 9, 24), bottom=(48, 14, 38))
    add_pattern(img, step=54, alpha=16, color=(255, 47, 126))
    add_stars(img, [(887, 96, 14), (1245, 138, 10), (830, 650, 10), (1190, 620, 13)], YELLOW)

    pill(img, (50, 38), '战斗等待缩短', font(F_BOLD, 24), bg=PINK, fg=CREAM)
    shadow_text(img, (48, 82), '战斗节奏，快而不乱', font(F_TITLE, 62), fill=CREAM, stroke=INK, stroke_w=5, shadow=(4, 5))

    shot = crop_game(r'D:\360\魔女黏糊笔记Mod工作区\Mod源码与发布\WitchLoaderGuard\tests\live-v3-battle.png')
    screenshot_card(img, shot, (445, 442), 760, angle=-2.0, border_pink=True)

    # right column
    x = 878
    shadow_text(img, (x, 160), '×4', font(F_TITLE, 118), fill=YELLOW, stroke=INK, stroke_w=7, shadow=(5, 6))
    draw_text(img, (x + 206, 208), '默认速度', font(F_BOLD, 30), PINK, stroke=INK, stroke_w=3)
    draw_text(img, (x + 206, 248), '可调 1-8×', font(F_BOLD, 22), CREAM, stroke=INK, stroke_w=2)

    y = 322
    lines = [
        ('只缩短固定帧等待', PINK, 27),
        ('仅 UI / 公共事件 / 片段事件', CREAM, 21),
        ('仅 n ≥ 5 帧，且只在战斗中', CREAM, 21),
        ('1-4 帧轮询、毫秒等待、动画速度不动', CREAM, 21),
    ]
    for text, col, size in lines:
        shadow_text(img, (x, y), text, font(F_BOLD, size), fill=col, stroke=INK, stroke_w=3, shadow=(2, 3))
        y += size + 15

    y += 10
    pill(img, (x, y), '本机实测参考', font(F_BOLD, 20), bg=YELLOW, fg=INK, pad_x=12, pad_y=5)
    y += 50
    metrics = [
        '点牌 → 首条动作  5.46s → 2.63-2.82s',
        '整段行动日志  11.0s → 7.2-7.5s',
        '单场等待帧  1855 → 534',
    ]
    for text in metrics:
        shadow_text(img, (x, y), text, font(F_BOLD, 19), fill=CREAM, stroke=INK, stroke_w=2, shadow=(1, 2))
        y += 34

    # API chip
    y += 8
    panel(img, (x, y, 1228, y + 42), 10, (10, 4, 10, 230), outline=PINK, width=3, shadow=False)
    draw_text(img, (x + 14, y + 21), 'WitchFlow.setSpeed(1-8)', font(F_BOLD, 21), YELLOW, anchor='lm')

    draw_text(img, (50, 684), '实测来自 1.14 本机测试，实际表现随机器、卡牌与事件而变；不改伤害、骰子、费用与奖励。', font(F_BOLD, 16), (255, 243, 226, 215), stroke=INK, stroke_w=2)
    return save_jpg(img, '02_battle_speed.jpg', 92)


# ---------------------------------------------------------------------------
# 3) Save pipeline
# ---------------------------------------------------------------------------
def make_save():
    img = gradient_bg(top=(24, 9, 24), bottom=(44, 14, 36))
    add_pattern(img, step=58, alpha=14, color=(255, 210, 63))
    add_stars(img, [(1215, 60, 14), (783, 506, 10), (1226, 678, 11), (790, 42, 9)], YELLOW)

    pill(img, (50, 34), '异步保存 · 合并写盘', font(F_BOLD, 24), bg=PINK, fg=CREAM)
    shadow_text(img, (48, 76), '写盘不再拖后腿', font(F_TITLE, 62), fill=CREAM, stroke=INK, stroke_w=5, shadow=(4, 5))

    # BEFORE panel
    x0, y0 = 50, 172
    panel(img, (x0, y0, 790, y0 + 206), 18, (46, 12, 30, 235), outline=PINK, width=4)
    pill(img, (x0 + 18, y0 - 18), '以前', font(F_BOLD, 23), bg=PINK, fg=CREAM, pad_x=16, pad_y=5)
    before = [
        '一回合保存 3-4 次：结束 → 过渡 → 新回合 → 发牌',
        '宝箱房「走了」：先同步等保存，切场景又存一次',
        '每次 QoL 全量重校验备份 → 约 0.4-0.5s 冻结',
    ]
    yy = y0 + 40
    for t in before:
        draw_text(img, (x0 + 26, yy), '×', font(F_BOLD, 23), PINK, stroke=INK, stroke_w=2)
        draw_text(img, (x0 + 52, yy), t, font(F_BOLD, 21), CREAM, stroke=INK, stroke_w=2)
        yy += 50

    # NOW panel
    y1 = 414
    panel(img, (x0, y1, 790, y1 + 236), 18, (24, 22, 44, 240), outline=YELLOW, width=4)
    pill(img, (x0 + 18, y1 - 18), '现在', font(F_BOLD, 23), bg=YELLOW, fg=INK, pad_x=16, pad_y=5)
    now = [
        '战斗内：每回合只在回合过渡 / 新回合写 1 次盘',
        '保存请求先异步确认，真实写盘串行 + 合并',
        '到达房间 / 离开房间去地图：合并写盘，不阻塞',
        'QoL 备份校验缓存：旧备份不逐文件重复 hash',
    ]
    yy = y1 + 36
    for t in now:
        draw_diamond(img, x0 + 36, yy + 13, 8, YELLOW)
        draw_text(img, (x0 + 52, yy), t, font(F_BOLD, 20), CREAM, stroke=INK, stroke_w=2)
        yy += 48

    # chest room screenshot
    chest = crop_game(r'D:\360\魔女黏糊笔记Mod工作区\逆向与诊断\witch-click\lab\state0-now.png')
    screenshot_card(img, chest, (1030, 250), 390, angle=2.0, border_pink=False, border_yellow=True)

    # stamp: 1x per round
    stamp = Image.new('RGBA', (250, 250), (0, 0, 0, 0))
    sd = ImageDraw.Draw(stamp)
    sd.ellipse((8, 8, 242, 242), fill=(24, 10, 24, 245), outline=YELLOW, width=8)
    sd.ellipse((24, 24, 226, 226), outline=PINK, width=3)
    sd.text((125, 92), '1×', font=font(F_TITLE, 92), fill=YELLOW, anchor='mm', stroke_width=4, stroke_fill=INK)
    sd.text((125, 168), '每回合', font=font(F_BOLD, 25), fill=CREAM, anchor='mm')
    sd.text((125, 198), '最多写盘 1 次', font=font(F_BOLD, 20), fill=CREAM, anchor='mm')
    stamp = stamp.rotate(-6, expand=True, resample=Image.BICUBIC)
    img.alpha_composite(stamp, (900, 415))

    draw_text(img, (50, 670), '旧版实测：每回合 3-4 次真实保存；QoL 每次完成全量重校验约 0.4-0.5s 冻结。', font(F_BOLD, 15), CREAM, stroke=INK, stroke_w=2)
    draw_text(img, (50, 695), '说明：异步/合并写盘属实验性优化；极端崩溃或断电时，尚未落盘的最新进度可能丢失。', font(F_BOLD, 13), (255, 243, 226, 190))
    return save_jpg(img, '03_save_pipeline.jpg', 92)


# ---------------------------------------------------------------------------
# 4) Compatibility & usage
# ---------------------------------------------------------------------------
def make_compat():
    img = gradient_bg(top=(25, 9, 24), bottom=(46, 14, 38))
    add_pattern(img, step=56, alpha=15, color=(255, 47, 126))
    add_stars(img, [(1218, 62, 15), (1200, 650, 11), (846, 52, 9), (776, 430, 9)], YELLOW)
    pill(img, (50, 34), '安装 · 配置 · 兼容', font(F_BOLD, 24), bg=YELLOW, fg=INK)
    shadow_text(img, (48, 76), '开箱即用，随时可关', font(F_TITLE, 58), fill=CREAM, stroke=INK, stroke_w=5, shadow=(4, 5))

    # install panel
    panel(img, (50, 170, 610, 560), 18, (46, 12, 30, 235), outline=PINK, width=4)
    pill(img, (70, 152), '安装 / 卸载', font(F_BOLD, 23), bg=PINK, fg=CREAM, pad_x=16, pad_y=5)
    steps = [
        ('1', '退出游戏，在创意工坊页面点击「订阅」'),
        ('2', '启动器会把 WitchFlow:on 加入 mod.txt；'),
        ('', '若没有，请手动添加这一行'),
        ('3', '重启游戏；标题栏显示「mod版本」即生效'),
        ('4', '取消订阅或移除 mod 条目即可回滚，不改原脚本'),
    ]
    yy = 214
    for num, text in steps:
        if num:
            db = ImageDraw.Draw(img)
            db.rounded_rectangle((74, yy + 2, 104, yy + 32), radius=9, fill=YELLOW, outline=INK, width=3)
            draw_text(img, (89, yy + 17), num, font(F_BOLD, 19), INK, anchor='mm')
        shadow_text(img, (122, yy), text, font(F_BOLD, 20), fill=CREAM, stroke=INK, stroke_w=2, shadow=(2, 2))
        yy += 60 if num else 36

    # config panel
    panel(img, (650, 170, 1230, 560), 18, (24, 20, 42, 240), outline=YELLOW, width=4)
    pill(img, (670, 152), '运行时配置', font(F_BOLD, 23), bg=YELLOW, fg=INK, pad_x=16, pad_y=5)
    code_lines = [
        '// 加载前配置（可选）',
        'window.WitchFlowConfig = {',
        "  speed: 4,          // 1-8",
        "  saveMode: 'async'  // 默认异步保存",
        '};',
        '',
        'WitchFlow.setSpeed(4);',
        'WitchFlow.getDiagnostics();',
        'WitchFlow.setSaveMode(\'native\');',
    ]
    yy = 214
    for line in code_lines:
        if line.startswith('//'):
            col = (170, 156, 190, 255)
        elif line.strip().startswith(('window', 'WitchFlow')):
            col = YELLOW
        else:
            col = CREAM
        draw_text(img, (678, yy), line, font(F_BOLD, 20), col, stroke=INK, stroke_w=1)
        yy += 33

    # bottom chips
    panel(img, (50, 584, 1230, 664), 16, (10, 4, 10, 215), outline=(255, 255, 255, 34), width=2, shadow=False)
    draw_text(img, (72, 606), '不修改：存档内容 · 随机数 · 伤害 · 骰子 · 费用 · 奖励 · 输入', font(F_BOLD, 22), CREAM, stroke=INK, stroke_w=2)
    draw_text(img, (72, 636), '兼容搭配：WitchQoL · AllAssets · CardInherit · Surrender · StartingLoadout', font(F_BOLD, 20), PINK, stroke=INK, stroke_w=2)

    draw_text(img, (50, 684), 'WitchFlow 为客户端本地 Mod；非官方作品，与游戏作者无关。安装前请自行备份存档。', font(F_BOLD, 15), (255, 243, 226, 205))
    return save_jpg(img, '04_compat_usage.jpg', 92)


if __name__ == '__main__':
    make_hero()
    make_battle()
    make_save()
    make_compat()
