# -*- coding: utf-8 -*-
"""WitchBalance v0.3.1 Steam Workshop previews — in-game UI collage style.

v0.3.1 content: dice-luck-amplifying v0.3.0 changes are rolled back by default
(dodge points unchanged, dodge guard off). Four cards show the deterministic
tweaks that remain; sheet 3 explains the rollback and the opt-in guard.
"""
import os, sys, math
from PIL import Image, ImageDraw, ImageFilter
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from make_preview_images import (
    add_stars, shadow_text, draw_text, pill, screenshot_card, crop_game, font,
    F_TITLE, F_BOLD, INK, CREAM, PINK, YELLOW, ORANGE, WHITE,
)

OUT = os.path.join(HERE, 'previews_balance')
os.makedirs(OUT, exist_ok=True)
SHOT = crop_game(os.path.join(HERE, 'wb-current.png'))
MINT = (124, 236, 188, 255)
DARK = (32, 14, 26, 242)
SUBTEXT = (216, 198, 206, 255)
BROWN_TOP = (70, 45, 29)
BROWN_BOT = (118, 80, 50)

_D = ImageDraw.Draw(Image.new('RGB', (8, 8)))


def save_jpg(img, name, quality=92):
    path = os.path.join(OUT, name)
    rgb = img.convert('RGB')
    rgb.save(path, 'JPEG', quality=quality, optimize=True, progressive=True)
    sz = os.path.getsize(path)
    if sz > 1000000:
        rgb.save(path, 'JPEG', quality=82, optimize=True, progressive=True)
        sz = os.path.getsize(path)
    print(name, rgb.size, sz, 'bytes')
    return path


def fit_font(text, path, max_w, start, min_size=12):
    size = start
    while size > min_size:
        f = font(path, size)
        if _D.textlength(text, font=f) <= max_w:
            return f, size
        size -= 1
    return font(path, min_size), min_size


def dark_bg(stars=None, step=58, alpha=20):
    w, h = 1280, 720
    base = Image.new('RGBA', (w, h), BROWN_TOP + (255,))
    px = base.load()
    for y in range(h):
        t = y / (h - 1)
        r = int(BROWN_TOP[0] + (BROWN_BOT[0] - BROWN_TOP[0]) * t)
        g = int(BROWN_TOP[1] + (BROWN_BOT[1] - BROWN_TOP[1]) * t)
        b = int(BROWN_TOP[2] + (BROWN_BOT[2] - BROWN_TOP[2]) * t)
        for x in range(w):
            px[x, y] = (r, g, b, 255)
    layer = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    for x in range(-h, w + h, step):
        d.line([(x, 0), (x + h, h)], fill=(30, 16, 10, alpha), width=3)
    base.alpha_composite(layer)
    add_stars(base, stars or [(1206, 62, 12), (690, 88, 9), (60, 650, 9), (1250, 600, 9)], YELLOW)
    f = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    fd = ImageDraw.Draw(f)
    fd.rounded_rectangle((14, 14, w - 14, h - 14), radius=22, outline=(18, 8, 14, 190), width=5)
    fd.rounded_rectangle((22, 22, w - 22, h - 22), radius=18, outline=(255, 220, 150, 46), width=2)
    base.alpha_composite(f)
    return base


def game_bg(blur=2.0, dim=92):
    im = SHOT.resize((1280, 720), Image.LANCZOS).filter(ImageFilter.GaussianBlur(blur)).convert('RGBA')
    im.alpha_composite(Image.new('RGBA', (1280, 720), (20, 10, 14, dim)))
    grad = Image.new('RGBA', (1280, 720), (0, 0, 0, 0))
    gd = ImageDraw.Draw(grad)
    for y in range(0, 300):
        gd.line([(0, y), (1280, y)], fill=(16, 8, 12, int(170 * (1 - y / 300))))
    for y in range(470, 720):
        gd.line([(0, y), (1280, y)], fill=(16, 8, 12, int(180 * ((y - 470) / 250))))
    im.alpha_composite(grad)
    return im


def dcard(img, box, accent, radius=18, fill=DARK, inner=6):
    layer = Image.new('RGBA', img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    x0, y0, x1, y1 = box
    d.rounded_rectangle((x0 + 6, y0 + 7, x1 + 6, y1 + 7), radius=radius, fill=(8, 3, 6, 185))
    d.rounded_rectangle(box, radius=radius, fill=fill, outline=INK, width=4)
    d.rounded_rectangle((x0 + inner, y0 + inner, x1 - inner, y1 - inner), radius=max(4, radius - inner), outline=accent, width=3)
    img.alpha_composite(layer)


def hexagon(img, cx, cy, r, fill, outline=YELLOW, width=6, glyph=None, gfont=None, gcol=YELLOW, angle=30):
    layer = Image.new('RGBA', img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    pts = [(cx + r * math.cos(math.radians(angle + 60 * i)), cy + r * math.sin(math.radians(angle + 60 * i))) for i in range(6)]
    d.polygon(pts, fill=fill)
    d.line(pts + [pts[0]], fill=INK, width=width + 4, joint='curve')
    d.line(pts + [pts[0]], fill=outline, width=width, joint='curve')
    img.alpha_composite(layer)
    if glyph:
        shadow_text(img, (cx, cy), glyph, gfont or font(F_TITLE, int(r * 0.9)), fill=gcol, stroke=INK, stroke_w=3, shadow=(2, 3), anchor='mm')


def center_pill(img, cx, y, text, fnt, bg, fg, pad_x=14, pad_y=5):
    w = int(_D.textlength(text, font=fnt)) + pad_x * 2
    pill(img, (int(cx - w / 2), y), text, fnt, bg=bg, fg=fg, pad_x=pad_x, pad_y=pad_y)
    return w


def right_pill(img, right_x, y, text, fnt, bg, fg, pad_x=16, pad_y=6):
    w = int(_D.textlength(text, font=fnt)) + pad_x * 2
    pill(img, (int(right_x - w), y), text, fnt, bg=bg, fg=fg, pad_x=pad_x, pad_y=pad_y)
    return w


VERSION = 'WitchBalance v0.3.2 · 游戏 1.14'


# ---------------------------------------------------------------------------
def make_hero():
    img = game_bg()
    pill(img, (52, 32), '平衡 MOD', font(F_BOLD, 25), bg=YELLOW, fg=INK, pad_x=18, pad_y=7)
    right_pill(img, 1240, 40, 'v0.3.1 · 少靠骰运，多靠选择', font(F_BOLD, 18), bg=(255, 243, 226, 255), fg=INK)
    f_title, size = fit_font('WitchBalance', F_TITLE, 520, 86, 48)
    w_witch = _D.textlength('Witch', font=f_title)
    y_title = 78 + (86 - size) // 2
    shadow_text(img, (48, y_title), 'Witch', f_title, fill=CREAM, stroke=INK, stroke_w=7, shadow=(5, 6))
    shadow_text(img, (48 + w_witch + 2, y_title), 'Balance', f_title, fill=YELLOW, stroke=INK, stroke_w=7, shadow=(5, 6))

    sub = '魔女黏糊笔记 · 战斗平衡补丁'
    f_sub, _ = fit_font(sub, F_BOLD, 520, 35, 24)
    shadow_text(img, (54, 186), sub, f_sub, fill=PINK, stroke=INK, stroke_w=4, shadow=(3, 4))
    tag = '护甲更厚 · 控制有期 · 中毒封顶 · 命中更稳'
    f_tag, _ = fit_font(tag, F_BOLD, 520, 22, 16)
    shadow_text(img, (56, 240), tag, f_tag, fill=CREAM, stroke=INK, stroke_w=3, shadow=(2, 3))

    cards = [
        ('护甲', '×1.6', YELLOW, '14 张纯护甲牌', '纸箱守护 / 被子守护 / 石壁'),
        ('控制', '2 回合', MINT, '永久束缚 → 普通束缚', '吞食 / 混乱之眼 / 视觉夺取'),
        ('中毒', '50%', ORANGE, '中毒量 ≤ 生命上限一半', '层数上限 8/8 · 延迟处决保留'),
        ('命中', '35%', PINK, '最低命中率 35%', 'DOD 只按 50% 计入命中'),
    ]
    for i, (tag2, big, accent, l1, l2) in enumerate(cards):
        x = 48 + i * 300
        dcard(img, (x, 286, x + 280, 556), accent)
        center_pill(img, x + 140, 302, tag2, font(F_BOLD, 23), accent, INK, pad_x=20, pad_y=5)
        bf, _ = fit_font(big, F_TITLE, 246, 58, 34)
        shadow_text(img, (x + 140, 404), big, bf, fill=accent, stroke=INK, stroke_w=4, shadow=(3, 4), anchor='mm')
        f1, _ = fit_font(l1, F_BOLD, 248, 19, 14)
        f2, _ = fit_font(l2, F_BOLD, 248, 15, 12)
        draw_text(img, (x + 140, 480), l1, f1, CREAM, anchor='mm')
        draw_text(img, (x + 140, 516), l2, f2, SUBTEXT, anchor='mm')

    foot = '客户端 Mod · 适用于《魔女黏糊笔记》1.14 · 闪避牌不加点 · 闪避守护默认关闭'
    f_foot, _ = fit_font(foot, F_BOLD, 720, 18, 13)
    shadow_text(img, (54, 582), foot, f_foot, fill=CREAM, stroke=INK, stroke_w=2, shadow=(2, 2))
    right_pill(img, 1240, 638, '实机战斗画面 · 1.14', font(F_BOLD, 18), bg=PINK, fg=CREAM)
    return save_jpg(img, '01_hero.jpg', 92)


def make_changes():
    img = dark_bg(stars=[(1200, 62, 12), (700, 90, 9), (1270, 610, 9), (60, 620, 8)])
    pill(img, (50, 32), '平衡改动一览', font(F_BOLD, 24), bg=PINK, fg=CREAM)
    title = '确定性调整，一次看懂'
    ft, _ = fit_font(title, F_TITLE, 680, 54, 34)
    shadow_text(img, (48, 74), title, ft, fill=CREAM, stroke=INK, stroke_w=6, shadow=(4, 5))
    sub = '全部数值公开在 config.json · 可自由调整 · 改完重启游戏'
    fs, _ = fit_font(sub, F_BOLD, 700, 21, 15)
    shadow_text(img, (52, 142), sub, fs, fill=(255, 243, 226, 235), stroke=INK, stroke_w=2, shadow=(2, 2))
    right_pill(img, 1240, 40, VERSION, font(F_BOLD, 18), bg=(255, 243, 226, 255), fg=INK)

    rows = [
        (YELLOW, '护甲', '×1.6', '14 张纯护甲牌生效 · 纸箱守护 / 被子守护 / 石壁 / 圆盾',
         '混合护甲牌 7 张跳过 · 敌方护甲牌（蛛网陷阱等）同规则'),
        (MINT, '控制', '2 回合', '永久束缚 → 普通束缚；被吞食 / 混乱之眼 / 视觉夺取',
         '状态时长每回合递减；2 回合为保守值，可改状态时长配置'),
        (ORANGE, '中毒', '50%', '中毒量上限 = 生命上限 50% · 层数上限 8/8',
         '保留「中毒量 ≥ 生命值即清空并造成等量真实伤害」的延迟处决'),
        (PINK, '命中', '35%', 'DOD 只按 50% 计入命中 · 最低命中率 35%',
         '收窄命中与闪避的极端结果，减少「必中」或「必不中」的骰运感'),
    ]
    y = 190
    for accent, tag2, big, l1, l2 in rows:
        dcard(img, (52, y, 1228, y + 86), accent, radius=16)
        hexagon(img, 102, y + 43, 31, accent, outline=INK, width=0)
        draw_text(img, (102, y + 43), tag2[0], font(F_BOLD, 22), INK, anchor='mm')
        shadow_text(img, (150, y + 42), tag2, font(F_BOLD, 25), fill=CREAM, stroke=INK, stroke_w=2, shadow=(2, 2), anchor='lm')
        f1, _ = fit_font(l1, F_BOLD, 690, 19, 14)
        f2, _ = fit_font(l2, F_BOLD, 690, 15, 12)
        draw_text(img, (280, y + 24), l1, f1, CREAM, anchor='lm')
        draw_text(img, (280, y + 58), l2, f2, SUBTEXT, anchor='lm')
        bf, _ = fit_font(big, F_TITLE, 190, 46, 30)
        shadow_text(img, (1204, y + 43), big, bf, fill=accent, stroke=INK, stroke_w=4, shadow=(3, 4), anchor='rm')
        y += 98

    dcard(img, (52, 586, 1228, 676), (255, 220, 150, 255), radius=16)
    l1 = 'v0.3.2 集群新规：同时在身上最多 2 层；每场战斗最多获得 5 层（生命上限 ≤10 的怪 3 层），固定上限可配置'
    l2 = '闪避：不加点（v0.3.0 的 26 张 +2 已回滚）· 闪避守护默认关闭（可选手动开启）· 宝箱怪 30/15、首回合拦截控制'
    f1, _ = fit_font(l1, F_BOLD, 1120, 18, 13)
    f2, _ = fit_font(l2, F_BOLD, 1120, 18, 13)
    draw_text(img, (78, 610), l1, f1, CREAM, anchor='lm')
    draw_text(img, (78, 644), l2, f2, YELLOW, anchor='lm')
    return save_jpg(img, '02_changes.jpg', 92)


def make_guard():
    img = dark_bg(stars=[(1210, 70, 12), (700, 86, 9), (70, 640, 8), (1260, 590, 10)])
    pill(img, (50, 32), 'v0.3.1 调整 · 降低骰运波动', font(F_BOLD, 23), bg=YELLOW, fg=INK)
    title = '闪避不再加码：回滚 + 可选守护'
    ft, _ = fit_font(title, F_TITLE, 900, 52, 32)
    shadow_text(img, (48, 74), title, ft, fill=CREAM, stroke=INK, stroke_w=6, shadow=(4, 5))
    sub = '闪避牌恢复原点数；「闪避守护」保留为默认关闭的可选功能'
    fs, _ = fit_font(sub, F_BOLD, 920, 23, 15)
    shadow_text(img, (52, 140), sub, fs, fill=PINK, stroke=INK, stroke_w=3, shadow=(2, 2))
    right_pill(img, 1240, 40, VERSION, font(F_BOLD, 18), bg=(255, 243, 226, 255), fg=INK)

    dcard(img, (52, 190, 632, 474), MINT, radius=18)
    shadow_text(img, (78, 206), 'v0.3.1 默认', font(F_BOLD, 26), fill=MINT, stroke=INK, stroke_w=2, shadow=(2, 2))
    items = [
        ('闪避牌点数：原样', 'pointPenalty 0 · v0.3.0 的 26 张 +2 已回滚'),
        ('闪避守护：默认关闭', 'dodgeGuard.enabled = false（保留为可选功能）'),
        ('确定性调整：继续生效', '护甲 ×1.6 · 控制 2 回合 · 中毒 50% · 命中 35% · 集群 / 宝箱怪'),
    ]
    yy = 256
    for head, sub2 in items:
        draw_text(img, (80, yy), '◆', font(F_BOLD, 15), PINK)
        draw_text(img, (104, yy), head, font(F_BOLD, 22), CREAM)
        fsn, _ = fit_font(sub2, F_BOLD, 506, 16, 12)
        draw_text(img, (104, yy + 30), sub2, fsn, SUBTEXT)
        yy += 72

    dcard(img, (652, 190, 1230, 474), PINK, radius=18)
    shadow_text(img, (678, 206), '为什么要改', font(F_BOLD, 26), fill=PINK, stroke=INK, stroke_w=2, shadow=(2, 2))
    why = [
        ('v0.3.0 给 26 张闪避牌 +2', '闪避是「点数小者成功」：加点 = 成功区间更窄、更吃骰运'),
        ('闪避守护 = 赢全挡、输全吃', '把整回合负面状态是否生效押在一次骰点比较上'),
        ('v0.3.1 回滚这两项默认行为', '把平衡重心放回不依赖骰点的调整'),
    ]
    yy = 256
    for head, sub2 in why:
        draw_text(img, (678, yy), '◆', font(F_BOLD, 15), YELLOW)
        fh, _ = fit_font(head, F_BOLD, 512, 22, 15)
        draw_text(img, (702, yy), head, fh, CREAM)
        fsn, _ = fit_font(sub2, F_BOLD, 512, 16, 12)
        draw_text(img, (702, yy + 30), sub2, fsn, SUBTEXT)
        yy += 72

    dcard(img, (52, 494, 1230, 664), (255, 220, 150, 255), radius=18)
    shadow_text(img, (78, 508), '仍想要更强的闪避保护？可手动开启可选守护', font(F_BOLD, 24), fill=YELLOW, stroke=INK, stroke_w=2, shadow=(2, 2))
    lines = [
        ('在 mod/WitchBalance/config.json 设 "dodgeGuard": { "enabled": true }，重启生效；也可设 "pointPenalty": 2 恢复闪避 +2。', CREAM),
        ('开启守护后：我方闪避成功（最终点数更小）时，本回合敌方施加的负面状态全被拒绝；只保护本回合、只拦状态类负面、不拦直接扣血。', CREAM),
        ('注意：这些玩法会把整回合结果押在骰点上，明显提高运气权重，属于可选的「高波动」体验，默认关闭。', PINK),
    ]
    yy = 552
    for line, col in lines:
        fl, _ = fit_font(line, F_BOLD, 1120, 18, 12)
        draw_text(img, (80, yy), line, fl, col, anchor='lm')
        yy += 34
    return save_jpg(img, '03_dodge_guard.jpg', 92)


def make_usage():
    img = dark_bg(stars=[(1196, 66, 12), (720, 86, 9), (70, 630, 8), (1260, 600, 10)])
    pill(img, (50, 32), '安装与配置', font(F_BOLD, 24), bg=PINK, fg=CREAM)
    title = '订阅即用 · 数值可调'
    ft, _ = fit_font(title, F_TITLE, 920, 54, 34)
    shadow_text(img, (48, 74), title, ft, fill=CREAM, stroke=INK, stroke_w=6, shadow=(4, 5))
    sub = '启动器通常自动启用 · 无需改其他 Mod 文件 · 可与其他 Mod 共存'
    fs, _ = fit_font(sub, F_BOLD, 960, 22, 15)
    shadow_text(img, (52, 142), sub, fs, fill=(255, 243, 226, 235), stroke=INK, stroke_w=2, shadow=(2, 2))
    right_pill(img, 1240, 40, VERSION, font(F_BOLD, 18), bg=(255, 243, 226, 255), fg=INK)

    screenshot_card(img, SHOT, (292, 430), 464, angle=-2.0, border_pink=True)

    dcard(img, (576, 188, 1230, 566), YELLOW, radius=18)
    steps = [
        ('1', '在创意工坊点击「订阅」', YELLOW),
        ('', '启动器通常自动加入 WitchBalance:on', SUBTEXT),
        ('2', '重启游戏，标题栏显示「mod版本」', YELLOW),
        ('', '若未自动启用：在 mod.txt 手动加一行 WitchBalance:on', SUBTEXT),
    ]
    yy = 208
    for n, text, col in steps:
        if n:
            hexagon(img, 606, yy + 14, 20, YELLOW, outline=INK, width=0)
            draw_text(img, (606, yy + 14), n, font(F_BOLD, 18), INK, anchor='mm')
        fl, _ = fit_font(text, F_BOLD, 590 if not n else 560, 19, 13)
        draw_text(img, (636, yy + 14), text, fl, col, anchor='lm')
        yy += 38 if n else 36

    draw_text(img, (602, 378), '— 运行时诊断 —', font(F_BOLD, 18), PINK)
    code = [
        ('window.WitchBalance.info();', YELLOW),
        ('// hooks / adjustedCards / counters / settings', SUBTEXT),
        ('// 首次启动生成 mod\\WitchBalance\\config.json', CREAM),
    ]
    yy = 414
    for line, col in code:
        fl, _ = fit_font(line, F_BOLD, 600, 19, 13)
        draw_text(img, (602, yy), line, fl, col)
        yy += 31
    draw_text(img, (602, 516), '改配置后重启游戏；reloadConfig() 可重读数值配置。', font(F_BOLD, 15), SUBTEXT)

    dcard(img, (52, 590, 1230, 678), (255, 220, 150, 255), radius=16)
    l1 = '默认：护甲 ×1.6 · 控制 2 回合 · 中毒上限 50% · 命中下限 35% · 集群 / 宝箱怪；闪避组不变（pointPenalty 0 · 守护关闭）'
    l2 = '旧版 config.json（pointPenalty 2 / dodgeGuard true）请用新版覆盖 · 不修改存档 / 不联网 · 非官方 Mod'
    f1, _ = fit_font(l1, F_BOLD, 1120, 18, 12)
    f2, _ = fit_font(l2, F_BOLD, 1120, 16, 12)
    draw_text(img, (78, 612), l1, f1, CREAM, anchor='lm')
    draw_text(img, (78, 646), l2, f2, SUBTEXT, anchor='lm')
    return save_jpg(img, '04_usage.jpg', 92)


if __name__ == '__main__':
    make_hero()
    make_changes()
    make_guard()
    make_usage()
