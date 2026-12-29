# -*- coding: utf-8 -*-
import os, sys, math
sys.path.insert(0, r'D:\360\魔女黏糊笔记Mod工作区\工坊发布\steam-workshop-upload')
import make_readability_images_journal as R
from PIL import Image, ImageDraw, ImageFilter

W, H = R.W, R.H
PAPER, PAPER_LT, PAPER_DK = R.PAPER, R.PAPER_LT, R.PAPER_DK
INK, INK2, RED, RED_DK, GOLD, GOLD_LT, PLUM, PINK, CREAM, GREEN, KRAFT = R.INK, R.INK2, R.RED, R.RED_DK, R.GOLD, R.GOLD_LT, R.PLUM, R.PINK, R.CREAM, R.GREEN, R.KRAFT
F_TITLE, F_BOLD, F_BODY = R.F_TITLE, R.F_BOLD, R.F_BODY
font, tw, fit, rgba, txt, shadow_text2 = R.font, R.tw, R.fit, R.rgba, R.txt, R.shadow_text2
torn_card, photo_card, tag, stamp, circle_badge = R.torn_card, R.photo_card, R.tag, R.stamp, R.circle_badge
marker, hand_arrow, hand_line, scribble_ring, dotted_line = R.marker, R.hand_arrow, R.hand_line, R.scribble_ring, R.dotted_line

ASSETS = r'D:\360\魔女黏糊笔记Mod工作区\Mod源码与发布\WitchCGGrowth\assets'
OUT = r'D:\360\魔女黏糊笔记Mod工作区\工坊发布\steam-workshop-upload\previews_cggrowth'
os.makedirs(OUT, exist_ok=True)

def save(img, name):
    out = img.convert('RGB')
    p = os.path.join(OUT, name)
    out.save(p, 'JPEG', quality=92, subsampling=0)
    print(name, out.size, os.path.getsize(p))

def game_shot(with_hint=True):
    src = Image.open(os.path.join(ASSETS, 'study-ui-hint.png' if with_hint else 'study-ui.png')).convert('RGB')
    return src.crop((0, 38, 1616, 920))

def hint_strip(scale=1.6):
    src = Image.open(os.path.join(ASSETS, 'study-ui-hint.png')).convert('RGB')
    c = src.crop((34, 806, 318, 910))
    return c.resize((int(c.width * scale), int(c.height * scale)), Image.LANCZOS)

def doodle_star(img, sx, sy, r, col=GOLD, alpha=215):
    ov = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(ov)
    d.polygon([(sx, sy - r), (sx + r * 0.28, sy - r * 0.28), (sx + r, sy), (sx + r * 0.28, sy + r * 0.28), (sx, sy + r), (sx - r * 0.28, sy + r * 0.28), (sx - r, sy), (sx - r * 0.28, sy - r * 0.28)], fill=rgba(col, alpha))
    img.alpha_composite(ov)

def arrow_right(img, x0, y, x1, color=RED, width=5, head=14):
    ov = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(ov)
    d.line([(x0, y), (x1 - head, y)], fill=rgba(color, 235), width=width)
    d.polygon([(x1, y), (x1 - head, y - head * 0.62), (x1 - head, y + head * 0.62)], fill=rgba(color, 235))
    img.alpha_composite(ov)

def header(img, tag_text, title, sub=None, title_w=1000, title_size=54, title_x=42, title_y=68, tag_xy=(100, 34), sub_y=136):
    tag(img, tag_xy[0], tag_xy[1], tag_text, font(F_BOLD, 21), bg=RED, fg=CREAM, border=INK, angle=-2.0, padx=14, pady=7)
    f = fit(F_TITLE, title, title_w, title_size)
    shadow_text2(img, (title_x, title_y), title, f, fill=INK, stroke=CREAM, sw=3, shadow=(107, 63, 39), off=(3, 4))
    if sub:
        txt(img, (title_x + 2, sub_y), sub, font(F_BODY, 19), fill=INK2)
    return f

# ---------------- 01 hero ----------------
def make_hero():
    img = R.make_paper(seed=11)
    tag(img, 148, 42, '战败CG × 技能点 · 解耦', font(F_BOLD, 20), bg=RED, fg=CREAM, border=INK, angle=-2.5, padx=14, pady=7)
    t = 'WitchCGGrowth'
    f = fit(F_TITLE, t, 600, 92)
    w1 = tw('Witch', f)
    shadow_text2(img, (42, 74), 'Witch', f, fill=INK, stroke=CREAM, sw=4, shadow=(107, 63, 39), off=(4, 4))
    shadow_text2(img, (42 + w1, 74), 'CGGrowth', f, fill=RED_DK, stroke=CREAM, sw=4, shadow=(107, 63, 39), off=(4, 4))
    tt = f.getlength(t)
    pts = []
    for i in range(41):
        x = 46 + tt * i / 40.0
        pts.append((x, 172 + 3.2 * math.sin(i / 40.0 * math.pi * 5)))
    hand_line(img, pts, color=GOLD, width=5, alpha=230)
    l1 = '战败CG只收录图鉴'
    l2 = '技能点改由首次击败发放'
    f1 = fit(F_BOLD, l1, 540, 38)
    f2 = fit(F_BOLD, l2, 540, 38)
    marker(img, 40, 202, 54 + tw(l1, f1) + 6, 244, GOLD_LT, 170)
    txt(img, (44, 196), l1, f1, fill=INK)
    txt(img, (44, 246), l2, f2, fill=INK)
    txt(img, (44, 300), '不用再为了技能点，故意输掉这一局。', font(F_BOLD, 21), fill=INK2)
    # note card
    torn_card(img, (42, 342, 566, 646), fill=PAPER_LT, angle=0.0, amp=3.0, seed=3, inner_lines=[56, 118, 180, 242])
    txt(img, (68, 356), '装上之后：', font(F_BOLD, 24), fill=RED)
    rows = [
        ('解锁一张战败CG', '只进图鉴，粉红黏液 +0'),
        ('每个敌人首次被击败', '粉红黏液 +1（仅一次）'),
        ('14 项研究 = 30 点', '34 个 CG 敌人够点满，还余 4 点'),
    ]
    for i, (a, b) in enumerate(rows):
        y = 404 + i * 62
        circle_badge(img, 84, y + 15, 14, str(i + 1), font(F_BOLD, 18), fill=RED, fg=CREAM)
        txt(img, (108, y), a, font(F_BOLD, 21), fill=INK)
        txt(img, (108, y + 29), b, font(F_BODY, 15), fill=INK2)
    txt(img, (68, 600), '粉色成就 +1、免肝作弊 +20 等原有来源不变。', font(F_BODY, 15), fill=INK2)
    # main screenshot
    shot = game_shot(True)
    photo_card(img, shot, (926, 336), 604, angle=1.8, matte=10, ink_w=5)
    tag(img, 900, 530, '实机画面 · 魔女研究界面 · 当前粉红黏液 = 1', font(F_BODY, 16), bg=PAPER_LT, fg=INK2, border=INK2, angle=-1.2, padx=10, pady=4)
    # tooltip callout (real hover tooltip, enlarged)
    hc = hint_strip(1.5)
    torn_card(img, (648, 544, 1244, 714), fill=PAPER_LT, angle=0.0, amp=2.0, seed=9, ow=2)
    img.alpha_composite(hc.convert('RGBA'), (716, 556))
    txt(img, (44, 672), 'WitchCGGrowth · 适用《魔女黏糊笔记》1.14 · 客户端本地 Mod · 非官方作品，与游戏作者无关', font(F_BODY, 13), fill=INK2)
    doodle_star(img, 1230, 570, 7); doodle_star(img, 68, 330, 6)
    save(img, '01_hero.jpg')

def rot_txt(img, cx, cy, t, f, fill=INK, stroke=None, sw=0, angle=0):
    R.rot_txt(img, cx, cy, t, f, fill, stroke, sw, angle)

# ---------------- 02 rule ----------------
def make_rule():
    img = R.make_paper(seed=23)
    header(img, '规则对照', '战败，不再等于技能点', '同一个粉红黏液：只奖励「打赢」，不再奖励「故意输」。', title_w=1100, title_size=54)
    stamp(img, 1150, 96, 'v0.1.0', size=20, angle=5.0)
    # left panel: original
    torn_card(img, (42, 190, 606, 566), fill=(238, 229, 212), angle=0.0, amp=3.0, seed=21)
    tag(img, 168, 208, '原版游戏', font(F_BOLD, 21), bg=(112, 102, 92), fg=CREAM, border=INK, angle=-1.5, padx=13, pady=6)
    txt(img, (72, 254), '战败，解锁一张新的战败CG', font(F_BOLD, 24), fill=INK)
    arrow_right(img, 300, 300, 338, color=INK2, width=4, head=11)
    txt(img, (72, 318), '+1 粉红黏液', font(F_TITLE, 52), fill=RED_DK)
    txt(img, (404, 342), '→ 技能点', font(F_BOLD, 22), fill=INK2)
    hand_line(img, [(72, 384), (560, 382)], color=(150, 130, 110), width=2, alpha=160)
    txt(img, (72, 400), '结果：想拿点，就得输。', font(F_BOLD, 27), fill=INK)
    txt(img, (72, 446), '很多敌人正常打根本打不死，只能刻意送命。', font(F_BODY, 17), fill=INK2)
    txt(img, (72, 476), '收集图鉴的和通关的，被奖励逼成了对立面。', font(F_BODY, 17), fill=INK2)
    stamp(img, 470, 520, '被奖励诱导', size=19, angle=-4.0, color=RED, alpha=190)
    # right panel: with mod
    torn_card(img, (650, 190, 1244, 566), fill=PAPER_LT, angle=0.0, amp=3.0, seed=22, outline=RED, ow=4)
    tag(img, 790, 208, '装上 WitchCGGrowth 之后', font(F_BOLD, 20), bg=RED, fg=CREAM, border=INK, angle=-1.5, padx=13, pady=6)
    txt(img, (680, 254), '① 解锁战败CG', font(F_BOLD, 24), fill=INK)
    txt(img, (680, 290), '只进图鉴，粉红黏液 +0', font(F_BOLD, 21), fill=INK2)
    txt(img, (680, 336), '② 每个敌人首次被击败', font(F_BOLD, 24), fill=INK)
    marker(img, 676, 382, 1000, 428, GOLD_LT, 175)
    txt(img, (680, 388), '粉红黏液 +1（仅一次）', font(F_BOLD, 26), fill=RED_DK)
    hand_line(img, [(680, 448), (1214, 446)], color=GOLD, width=3, alpha=190)
    txt(img, (680, 464), '结果：想拿点，就去赢。', font(F_BOLD, 27), fill=INK)
    txt(img, (680, 506), '图鉴归图鉴，技能点归胜利。', font(F_BODY, 18), fill=INK2)
    circle_badge(img, 640, 378, 30, 'VS', font(F_BOLD, 22), fill=INK, fg=CREAM, angle=-6)
    # bottom strip
    torn_card(img, (42, 590, 1240, 652), fill=PAPER_LT, angle=0.0, amp=2.2, seed=61, ow=2)
    txt(img, (64, 608), '战败CG与成长脱钩：不再为了 +1 点，把「输」当成一种打法。', font(F_BOLD, 21), fill=INK)
    txt(img, (44, 676), 'WitchCGGrowth v0.1.0 · 适用《魔女黏糊笔记》1.14 · 客户端本地 Mod · 非官方作品，与游戏作者无关', font(F_BODY, 14), fill=INK2)
    doodle_star(img, 1224, 560, 7); doodle_star(img, 68, 560, 5)
    save(img, '02_rule.jpg')

# ---------------- 03 ledger ----------------
def make_ledger():
    img = R.make_paper(seed=37)
    header(img, '数值账本', '34 个 CG 敌人 × 首胜 1 点 = 34 点', '魔女研究 14 项升级合计 30 点 —— 点满还剩 4 点。', title_w=1150, title_size=50)
    stamp(img, 1152, 96, '14 项 = 30 点', size=19, angle=4.0)
    # left equation card
    torn_card(img, (42, 190, 620, 592), fill=PAPER_LT, angle=0.0, amp=3.0, seed=31)
    txt(img, (70, 204), '上限账', font(F_BOLD, 24), fill=RED)
    fnum = font(F_TITLE, 118)
    txt(img, (68, 244), '34', fnum, fill=RED_DK)
    txt(img, (68 + tw('34', fnum) + 12, 282), '×', font(F_TITLE, 58), fill=INK2)
    txt(img, (68 + tw('34', fnum) + 70, 244), '1', fnum, fill=GOLD)
    txt(img, (68 + tw('34', fnum) + 70 + tw('1', fnum) + 12, 282), '=', font(F_TITLE, 58), fill=INK2)
    txt(img, (68 + tw('34', fnum) + 70 + tw('1', fnum) + 80, 244), '34', fnum, fill=INK)
    txt(img, (72, 386), '带战败CG的敌人', font(F_BOLD, 17), fill=INK2)
    txt(img, (72 + tw('34', fnum) + 80, 386), '每个首胜 +1', font(F_BOLD, 17), fill=INK2)
    txt(img, (72 + tw('34', fnum) + 68 + tw('1', fnum) + 78, 386), '最多可得', font(F_BOLD, 17), fill=INK2)
    hand_line(img, [(72, 424), (590, 422)], color=GOLD, width=3, alpha=190)
    txt(img, (72, 438), '14 项研究升级 = 30 点', font(F_BOLD, 26), fill=INK)
    txt(img, (72, 482), '点满后富余 4 点；另有粉色成就 +1 等来源保持原样。', font(F_BODY, 16), fill=INK2)
    txt(img, (72, 512), '每个敌人只算一次首次击败（按 actor id 记录，重开游戏也保留）。', font(F_BODY, 15), fill=INK2)
    txt(img, (72, 542), '原来的战败CG +1 已关闭 → 不再「输着刷点」。', font(F_BOLD, 17), fill=RED_DK)
    # right panel: sample roster grid
    torn_card(img, (654, 190, 1244, 592), fill=PAPER_LT, angle=0.0, amp=3.0, seed=33, inner_lines=[78, 138, 198, 258, 318, 378])
    txt(img, (682, 204), '图鉴名单 · 首次击败 +1（节选）', font(F_BOLD, 23), fill=RED)
    names = ['史莱姆', '果冻菇', '食人花', '幽灵', '骷髅兵', '炸弹虫', '夜夜', '千目', '星环骑士', '桃心', '混乱之眼', '魔神']
    for i, n in enumerate(names):
        col = i % 3; row = i // 3
        x = 688 + col * 182; y = 252 + row * 60
        circle_badge(img, x + 12, y + 14, 12, '+1', font(F_BOLD, 14), fill=GOLD, fg=INK, outline=INK)
        txt(img, (x + 34, y + 1), n, font(F_BOLD, 20), fill=INK)
    txt(img, (682, 500), '含宝箱怪、紫鸩与各层 Boss；只要是带战败CG的敌人就计数。', font(F_BODY, 14), fill=INK2)
    txt(img, (682, 524), '练习纸人（1005）没有战败CG → 不计入；共 34 个可计数敌人。', font(F_BODY, 15), fill=INK2)
    txt(img, (682, 552), '首次击败记录：witchcggrowth/progress.json', font(F_BODY, 15), fill=INK2)
    torn_card(img, (42, 612, 1240, 668), fill=PAPER_LT, angle=0.0, amp=2.2, seed=62, ow=2)
    txt(img, (64, 628), '结论：不用再「输着刷点」；把每个敌人赢一次，技能树自然点满。', font(F_BOLD, 21), fill=INK)
    txt(img, (44, 686), 'WitchCGGrowth v0.1.0 · 适用《魔女黏糊笔记》1.14 · 客户端本地 Mod · 非官方作品，与游戏作者无关', font(F_BODY, 14), fill=INK2)
    doodle_star(img, 1226, 566, 7); doodle_star(img, 70, 560, 5)
    save(img, '03_ledger.jpg')

# ---------------- 04 usage ----------------
def make_usage():
    img = R.make_paper(seed=53)
    header(img, '安装与配置', '订阅即用，规则自动生效', '不用改游戏文件；想微调时改 config.json 里的几行。', title_w=1050, title_size=52)
    # left install card
    torn_card(img, (42, 182, 584, 604), fill=PAPER_LT, angle=0.0, amp=3.0, seed=17)
    txt(img, (68, 200), '安装三步', font(F_BOLD, 28), fill=RED)
    hand_line(img, [(68, 238), (208, 237)], color=GOLD, width=3, alpha=200)
    steps = [
        ('创意工坊点「订阅」', '确认条目已下载到本地'),
        ('mod.txt 中有 WitchCGGrowth:on', '放在靠前位置即可'),
        ('重启游戏，标题栏出现「mod版本」', '看到即表示已启用'),
    ]
    for i, (a, b) in enumerate(steps):
        y = 258 + i * 80
        circle_badge(img, 82, y + 16, 15, str(i + 1), font(F_BOLD, 19), fill=RED, fg=CREAM)
        txt(img, (108, y), a, font(F_BOLD, 19), fill=INK)
        txt(img, (108, y + 29), b, font(F_BODY, 15), fill=INK2)
    hand_line(img, [(68, 506), (556, 504)], color=(150, 130, 110), width=2, alpha=150)
    txt(img, (68, 520), '生效自检（控制台）', font(F_BOLD, 19), fill=RED)
    txt(img, (68, 550), 'WitchCGGrowth.info()  →  hooks 全为 true', font(F_BODY, 16), fill=INK)
    txt(img, (68, 574), 'WitchCGGrowth.resetProgress()  →  清空首胜记录', font(F_BODY, 16), fill=INK)
    # right config card
    torn_card(img, (608, 172, 1244, 604), fill=(247, 238, 218), angle=0.0, amp=3.0, seed=29)
    tag(img, 900, 186, '可选配置 · mod/WitchCGGrowth/config.json', font(F_BOLD, 19), bg=GOLD, fg=INK, border=INK, angle=-1.5, padx=12, pady=6)
    ov = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(ov)
    d.rounded_rectangle((628, 222, 1224, 470), radius=8, fill=(237, 224, 199, 255), outline=(142, 107, 70, 255), width=2)
    for yy in range(240, 468, 28):
        d.line([(640, yy), (1212, yy)], fill=(160, 128, 92, 34), width=1)
    img.alpha_composite(ov)
    code = [
        '{',
        '  "enabled": true,',
        '  "suppressDefeatCGPoints": true,',
        '  "firstVictoryPoints": 1,',
        '  "firstEncounterPoints": 0,',
        '  "requireCG": true,',
        '  "excludeActorIds": [1005]',
        '}',
    ]
    fc = font(F_BODY, 18)
    y = 232
    for line in code:
        txt(img, (646, y), line, fc, fill=INK)
        y += 28
    txt(img, (646, 486), 'firstVictoryPoints 改 2 → 每次首胜 +2 点，点满更快', font(F_BOLD, 17), fill=RED_DK)
    txt(img, (646, 514), 'firstEncounterPoints 改 1 → 首次遭遇也给 1 点', font(F_BOLD, 17), fill=RED_DK)
    txt(img, (646, 542), 'suppressDefeatCGPoints 改 false → 恢复原版「战败 +1」', font(F_BOLD, 17), fill=RED_DK)
    txt(img, (646, 570), '改完在控制台执行 WitchCGGrowth.reloadConfig() 即可生效（或重启游戏）。', font(F_BODY, 15), fill=INK2)
    # bottom strips
    torn_card(img, (42, 614, 1240, 668), fill=PAPER_LT, angle=0.0, amp=2.2, seed=61, ow=2)
    txt(img, (64, 629), '只读钩子 · 不联网 · 不写游戏存档 · 可与其他 Mod 共存 · 记录在 witchcggrowth/progress.json', font(F_BOLD, 19), fill=INK)
    txt(img, (44, 686), 'WitchCGGrowth v0.1.0 · 适用《魔女黏糊笔记》1.14 · 客户端本地 Mod · 非官方作品，与游戏作者无关', font(F_BODY, 14), fill=INK2)
    doodle_star(img, 1224, 590, 6); doodle_star(img, 596, 200, 5)
    save(img, '04_usage.jpg')

if __name__ == '__main__':
    make_hero()
    make_rule()
    make_ledger()
    make_usage()
