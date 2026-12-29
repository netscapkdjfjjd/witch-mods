# -*- coding: utf-8 -*-
"""Generate game-styled Steam Workshop preview images for WitchReadability.

Reuses the visual language of the WitchFlow posters: the game's own fonts
(ZCOOL KuaiLe / JinNan BoBoHei / Source Han Sans) and pink/gold/plum palette.
"""
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import make_preview_images as base
from make_preview_images import (
    gradient_bg, add_pattern, add_stars, shadow_text, draw_text, draw_diamond,
    panel, pill, screenshot_card, font,
    F_TITLE, F_BOLD, F_BODY, INK, CREAM, PINK, PINK_DARK, YELLOW, ORANGE, PLUM, PLUM2, WHITE,
)
from PIL import Image, ImageDraw, ImageFilter

OUT = os.path.join(HERE, 'previews_readability')
os.makedirs(OUT, exist_ok=True)
SHOTS = r'D:\360\魔女黏糊笔记Mod工作区\Mod源码与发布\WitchReadability\tools'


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


def client_shot(demo):
    """Clean in-game client area (1600x900) from the 1800x1100 preview screenshot."""
    im = Image.open(os.path.join(SHOTS, '_prev_%s.png' % demo)).convert('RGB')
    s = 1734.0 / 1616.0
    x0 = 21 + 8 * s
    y0 = 31 * s
    w = 1600 * s
    h = 900 * s
    return im.crop((int(round(x0)), int(round(y0)), int(round(x0 + w)), int(round(y0 + h))))


def fit_title(d2, text_a, text_b, max_w, size=106):
    f = font(F_TITLE, size)
    while size > 40 and d2.textlength(text_a + text_b, font=f) > max_w:
        size -= 2
        f = font(F_TITLE, size)
    return f, size


# ---------------------------------------------------------------------------
# 1) Hero
# ---------------------------------------------------------------------------
def make_hero():
    img = gradient_bg(top=(26, 9, 24), bottom=(52, 14, 38))
    add_pattern(img, step=58, alpha=14, color=(255, 47, 126))
    add_stars(img, [(1175, 70, 16), (1015, 640, 11), (1240, 505, 9), (820, 665, 12), (935, 55, 8)], YELLOW)

    layer = Image.new('RGBA', (1280, 720), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    d.polygon([(0, 0), (700, 0), (606, 720), (0, 720)], fill=(22, 8, 22, 238))
    img.alpha_composite(layer)
    d2 = ImageDraw.Draw(img)
    d2.line([(700, 0), (606, 720)], fill=PINK, width=12)
    d2.line([(684, 0), (590, 720)], fill=YELLOW, width=4)
    d2.line([(0, 690), (598, 690)], fill=(255, 255, 255, 26), width=2)

    pill(img, (52, 42), '可读性 MOD', font(F_BOLD, 25), bg=YELLOW, fg=INK, pad_x=18, pad_y=7)

    f_title, tsize = fit_title(d2, 'Witch', 'Readability', 620, 100)
    w_witch = d2.textlength('Witch', font=f_title)
    shadow_text(img, (48, 92 + (100 - tsize) // 2), 'Witch', f_title, fill=CREAM, stroke=INK, stroke_w=6, shadow=(5, 6))
    shadow_text(img, (48 + w_witch + 2, 92 + (100 - tsize) // 2), 'Readability', f_title, fill=YELLOW, stroke=INK, stroke_w=6, shadow=(5, 6))

    shadow_text(img, (54, 214), '魔女黏糊笔记 · 悬停整卡放大', font(F_BOLD, 40), fill=PINK, stroke=INK, stroke_w=4, shadow=(3, 4))
    shadow_text(img, (56, 280), '字大 · 清晰 · 不挡骰点', font(F_BOLD, 25), fill=CREAM, stroke=INK, stroke_w=3, shadow=(2, 3))

    rows = [
        ('1', '悬停即放大 1.9×', '（无需按键）'),
        ('2', '三手牌 + 主动1/2 + 敌方卡牌', '（6 槽位）'),
        ('3', '放大件固定左侧 · 不挡点数', ''),
        ('4', '2× 高清快照 · 文字锐利', ''),
    ]
    y = 336
    for idx, main, note in rows:
        panel(img, (52, y, 580, y + 48), 14, (255, 255, 255, 22), outline=(255, 255, 255, 38), width=2, shadow=False)
        db = ImageDraw.Draw(img)
        db.rounded_rectangle((62, y + 7, 96, y + 41), radius=10, fill=YELLOW, outline=INK, width=3)
        draw_text(img, (79, y + 24), idx, font(F_BOLD, 21), INK, anchor='mm')
        x_text = 110
        mf = font(F_BOLD, 22 if len(main) <= 14 else 19)
        draw_text(img, (x_text, y + 24), main, mf, CREAM, anchor='lm')
        if note:
            tw = d2.textlength(main, font=mf)
            draw_text(img, (x_text + tw + 6, y + 25), note, font(F_BOLD, 17), (255, 210, 63, 235), anchor='lm')
        y += 60

    shadow_text(img, (54, 668), '客户端 Mod · 适用于《魔女黏糊笔记》1.14 · 只读字段 / 不改存档', font(F_BOLD, 17), fill=(255, 243, 226, 220), stroke=INK, stroke_w=2, shadow=(2, 2))

    shot = client_shot('hand2')
    screenshot_card(img, shot, (985, 330), 610, angle=-2.0, border_pink=True)

    pill(img, (960, 640), '悬停 手牌 · 主动牌 · 敌方牌', font(F_BOLD, 22), bg=PINK, fg=CREAM, pad_x=18, pad_y=7)
    return save_jpg(img, '01_hero.jpg', 92)


# ---------------------------------------------------------------------------
# 2) Six slots
# ---------------------------------------------------------------------------
def make_slots():
    img = gradient_bg(top=(26, 9, 24), bottom=(48, 14, 38))
    add_pattern(img, step=54, alpha=16, color=(255, 47, 126))
    add_stars(img, [(887, 96, 14), (1245, 138, 10), (830, 650, 10), (1190, 620, 13)], YELLOW)

    pill(img, (50, 34), '六个槽位', font(F_BOLD, 24), bg=PINK, fg=CREAM)
    shadow_text(img, (48, 78), '手牌 · 主动牌 · 敌方牌，都能放大', font(F_TITLE, 50), fill=CREAM, stroke=INK, stroke_w=5, shadow=(4, 5))

    items = [
        ('hand2', '手牌 1 / 2 / 3', (228, 452), 380, -2.5),
        ('enemy', '敌方卡牌', (640, 452), 380, 1.5),
        ('active1', '主动牌 1 / 2', (1052, 452), 380, -1.5),
    ]
    for demo, label, center, width, angle in items:
        screenshot_card(img, client_shot(demo), center, width, angle=angle, border_pink=(demo != 'enemy'), border_yellow=(demo == 'enemy'))
        pill(img, (center[0] - 96, center[1] + width * 0.30), label, font(F_BOLD, 21), bg=YELLOW, fg=INK, pad_x=14, pad_y=5)

    draw_text(img, (50, 688), '鼠标移到任意卡牌上即放大整卡；移开立即收起。诅咒 / 千目遮罩可见时不显示放大件。', font(F_BOLD, 17), (255, 243, 226, 225))
    return save_jpg(img, '02_slots.jpg', 92)


# ---------------------------------------------------------------------------
# 3) Install / config / diagnostics
# ---------------------------------------------------------------------------
def make_usage():
    img = gradient_bg(top=(26, 9, 24), bottom=(48, 14, 38))
    add_pattern(img, step=54, alpha=16, color=(255, 47, 126))
    add_stars(img, [(870, 90, 14), (1250, 140, 10), (820, 650, 10), (1200, 630, 13)], YELLOW)

    pill(img, (50, 34), '安装与配置', font(F_BOLD, 24), bg=PINK, fg=CREAM)
    shadow_text(img, (48, 78), '订阅即用 · 悬停即可', font(F_TITLE, 58), fill=CREAM, stroke=INK, stroke_w=5, shadow=(4, 5))

    screenshot_card(img, client_shot('hand2'), (300, 440), 500, angle=-2.0, border_pink=True)

    panel(img, (580, 170, 1230, 560), 18, (24, 20, 42, 240), outline=YELLOW, width=4)
    pill(img, (600, 152), '运行时配置（可选）', font(F_BOLD, 23), bg=YELLOW, fg=INK, pad_x=16, pad_y=5)
    code_lines = [
        '// 加载前配置（可选）',
        'window.WitchReadabilityConfig = {',
        "  zoom: 1.9, left: '6vw', top: '24vh',",
        '  captureScale: 0  // 0=自动约2×, 1=关闭',
        '};',
        '',
        'WitchReadability.getDiagnostics();',
        "// bound / hovered / captureScale / lastCaptureMs",
        'WitchReadability.uninstall();  // 移除浮层',
    ]
    yy = 214
    for line in code_lines:
        if line.strip().startswith('//') or line.strip().startswith('  //'):
            col = (170, 156, 190, 255)
        elif line.strip().startswith(('window', 'WitchReadability')):
            col = YELLOW
        else:
            col = CREAM
        draw_text(img, (606, yy), line, font(F_BOLD, 19), col, stroke=INK, stroke_w=1)
        yy += 32

    panel(img, (50, 584, 1230, 664), 16, (10, 4, 10, 215), outline=(255, 255, 255, 34), width=2, shadow=False)
    draw_text(img, (72, 606), '不修改：存档内容 · 随机数 · 伤害 · 骰子 · 费用 · 奖励 · 输入', font(F_BOLD, 22), CREAM, stroke=INK, stroke_w=2)
    draw_text(img, (72, 636), '不联网 · 不写游戏文件 · 不改原生节点数值 · 可与其他 Mod 共存', font(F_BOLD, 20), PINK, stroke=INK, stroke_w=2)

    draw_text(img, (50, 684), 'WitchReadability 为客户端本地 Mod；非官方作品，与游戏作者无关。', font(F_BOLD, 15), (255, 243, 226, 205))
    return save_jpg(img, '03_usage.jpg', 92)


if __name__ == '__main__':
    make_hero()
    make_slots()
    make_usage()
