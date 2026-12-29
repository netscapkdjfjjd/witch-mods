# -*- coding: utf-8 -*-
"""WitchFlow exp.4 Steam Workshop previews — in-game UI collage style.

Reuses the shared visual language implemented in make_balance_images (warm
brown hand-painted backdrop, heavy ink outlines, dark panels with a coloured
inner stroke, gold hexagonal badges, the game's own fonts) with layouts that
differ from the WitchBalance sheets.
"""
import os, sys
from PIL import Image, ImageDraw
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import make_balance_images as wb
from make_balance_images import (
    fit_font, dark_bg, game_bg, dcard, hexagon, center_pill, right_pill, _D,
    CREAM, PINK, YELLOW, ORANGE, WHITE, SUBTEXT, MINT, INK, font,
    F_TITLE, F_BOLD, shadow_text, draw_text, pill, screenshot_card, crop_game,
)

OUT = os.path.join(HERE, 'previews_flow')
os.makedirs(OUT, exist_ok=True)

BATTLE = crop_game(os.path.join(HERE, 'wb-current.png'))
_set_raw = Image.open(os.path.join(HERE, 'settings-open.png')).convert('RGB')
SET = _set_raw.crop((0, 30, _set_raw.size[0], _set_raw.size[1]))
wb.SHOT = BATTLE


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


VERSION = 'WitchFlow v0.3.0-exp.5 · 游戏 1.14'


# ---------------------------------------------------------------------------
def make_hero():
    img = game_bg()
    pill(img, (52, 32), '性能优化 MOD', font(F_BOLD, 25), bg=YELLOW, fg=INK, pad_x=18, pad_y=7)
    f_title, size = fit_font('WitchFlow', F_TITLE, 520, 86, 48)
    w_witch = _D.textlength('Witch', font=f_title)
    y_title = 78 + (86 - size) // 2
    shadow_text(img, (48, y_title), 'Witch', f_title, fill=CREAM, stroke=INK, stroke_w=7, shadow=(5, 6))
    shadow_text(img, (48 + w_witch + 2, y_title), 'Flow', f_title, fill=YELLOW, stroke=INK, stroke_w=7, shadow=(5, 6))

    sub = '魔女黏糊笔记 · 战斗加速 + 异步保存'
    f_sub, _ = fit_font(sub, F_BOLD, 520, 34, 22)
    shadow_text(img, (54, 186), sub, f_sub, fill=PINK, stroke=INK, stroke_w=4, shadow=(3, 4))
    tag = '点牌更跟手 · 回合更顺 · 写盘不卡手'
    f_tag, _ = fit_font(tag, F_BOLD, 520, 23, 17)
    shadow_text(img, (56, 240), tag, f_tag, fill=CREAM, stroke=INK, stroke_w=3, shadow=(2, 3))

    rows = [
        (YELLOW, '1', '战斗等待 ÷4', '默认 4× · 设置菜单可选关 / 2×–8×'),
        (MINT, '2', '每回合最多 1 次真实写盘', '战斗中不再每次存档命令都落盘'),
        (ORANGE, '3', '严格串行 · 最多 1 次尾部保存', '保存请求合并不并发、不堆积'),
        (PINK, '4', '存档更小 · 备份少拷一整遍', '紧凑 JSON + rename 快路径'),
    ]
    y = 282
    for accent, n, main, note in rows:
        dcard(img, (48, y, 590, y + 58), accent, radius=14)
        hexagon(img, 82, y + 29, 18, accent, outline=INK, width=0)
        draw_text(img, (82, y + 29), n, font(F_BOLD, 18), INK, anchor='mm')
        fm, _ = fit_font(main, F_BOLD, 452, 21, 15)
        shadow_text(img, (112, y + 17), main, fm, fill=CREAM, stroke=INK, stroke_w=2, shadow=(2, 2), anchor='lm')
        fn, _ = fit_font(note, F_BOLD, 452, 15, 12)
        draw_text(img, (112, y + 41), note, fn, YELLOW if accent is not YELLOW else CREAM, anchor='lm')
        y += 68

    foot = '客户端 Mod · 实验版 · 适用于《魔女黏糊笔记》1.14 · 可切回原生保存'
    f_foot, _ = fit_font(foot, F_BOLD, 620, 18, 13)
    shadow_text(img, (54, 584), foot, f_foot, fill=CREAM, stroke=INK, stroke_w=2, shadow=(2, 2))

    screenshot_card(img, BATTLE, (968, 322), 604, angle=-1.6, border_pink=True)
    hexagon(img, 1168, 538, 48, YELLOW, outline=INK, width=0, glyph='4×', gfont=font(F_TITLE, 40), gcol=INK)
    right_pill(img, 1240, 640, '实机战斗画面 · 1.14', font(F_BOLD, 18), bg=PINK, fg=CREAM)
    return save_jpg(img, '01_hero.jpg', 92)


# ---------------------------------------------------------------------------
def make_speed():
    img = dark_bg(stars=[(1206, 62, 12), (704, 88, 9), (64, 648, 8), (1256, 600, 10)])
    pill(img, (50, 32), '战斗加速', font(F_BOLD, 24), bg=YELLOW, fg=INK)
    title = '默认 4×，游戏设置里随时改'
    ft, _ = fit_font(title, F_TITLE, 920, 52, 32)
    shadow_text(img, (48, 74), title, ft, fill=CREAM, stroke=INK, stroke_w=6, shadow=(4, 5))
    sub = '只缩短战斗中公共事件 / 片段事件的固定帧等待，不碰界面动画节奏'
    fs, _ = fit_font(sub, F_BOLD, 960, 22, 14)
    shadow_text(img, (52, 140), sub, fs, fill=(255, 243, 226, 235), stroke=INK, stroke_w=2, shadow=(2, 2))
    right_pill(img, 1240, 40, VERSION, font(F_BOLD, 18), bg=(255, 243, 226, 255), fg=INK)

    pill(img, (54, 192), '游戏原生设置界面 · 右下角为倍率按钮', font(F_BOLD, 19), bg=PINK, fg=CREAM, pad_x=14, pad_y=5)
    screenshot_card(img, SET, (330, 448), 560, angle=-1.2, border_pink=True)

    dcard(img, (704, 186, 1232, 594), YELLOW, radius=18)
    shadow_text(img, (728, 204), '倍率档位', font(F_BOLD, 25), fill=YELLOW, stroke=INK, stroke_w=2, shadow=(2, 2))
    chips = ['关', '2×', '3×', '4×', '6×', '8×']
    layer = Image.new('RGBA', img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    cx = 730
    for c in chips:
        sel = (c == '4×')
        d.rounded_rectangle((cx, 250, cx + 58, 294), radius=12, fill=(YELLOW if sel else (48, 22, 36, 255)),
                            outline=(INK if sel else (255, 243, 226, 110)), width=4 if sel else 2)
        img.alpha_composite(layer)
        layer = Image.new('RGBA', img.size, (0, 0, 0, 0))
        d = ImageDraw.Draw(layer)
        draw_text(img, (cx + 29, 272), c, font(F_BOLD, 22), (INK if sel else CREAM), anchor='mm')
        cx += 74

    bullets = [
        '只加速战斗中的固定帧等待：公共事件 / 片段事件 n ≥ 5',
        'UI 事件脚本不加速 → 主动牌冷却动画按原生节奏播放',
        '1–4 帧轮询、毫秒级等待、动画速度都不改',
        '默认 4×；也可在控制台用 WitchFlow.setSpeed(n)（1–8）',
    ]
    yy = 322
    for b in bullets:
        draw_text(img, (730, yy), '◆', font(F_BOLD, 14), PINK)
        fb, _ = fit_font(b, F_BOLD, 466, 18, 13)
        draw_text(img, (752, yy), b, fb, CREAM)
        yy += 44
    note = '选择立即生效并记住，下次启动沿用；只改节奏，不改伤害 / 骰子 / 费用 / 奖励。'
    fn, _ = fit_font(note, F_BOLD, 474, 16, 12)
    draw_text(img, (730, 552), note, fn, PINK)
    right_pill(img, 1240, 640, '原生设置界面实机截图 · 当前档位 3×', font(F_BOLD, 18), bg=PINK, fg=CREAM)
    return save_jpg(img, '02_battle_speed.jpg', 92)


# ---------------------------------------------------------------------------
def make_pipeline():
    img = dark_bg(stars=[(1206, 62, 12), (704, 88, 9), (64, 646, 8), (1256, 600, 10)])
    pill(img, (50, 32), '异步保存引擎', font(F_BOLD, 24), bg=PINK, fg=CREAM)
    title = '存档请求不再排队等写盘'
    ft, _ = fit_font(title, F_TITLE, 920, 52, 32)
    shadow_text(img, (48, 74), title, ft, fill=CREAM, stroke=INK, stroke_w=6, shadow=(4, 5))
    sub = '事件脚本下一 tick 就拿到成功；真实写盘交给串行合并队列'
    fs, _ = fit_font(sub, F_BOLD, 960, 22, 14)
    shadow_text(img, (52, 140), sub, fs, fill=(255, 243, 226, 235), stroke=INK, stroke_w=2, shadow=(2, 2))
    right_pill(img, 1240, 40, VERSION, font(F_BOLD, 18), bg=(255, 243, 226, 255), fg=INK)

    steps = [
        (MINT, '1', '存档请求', ['saveGlobalData(onFin,', 'null / undefined)']),
        (YELLOW, '2', '下一 tick 确认', ['事件脚本马上继续', '不等 zip / AES / 磁盘']),
        (ORANGE, '3', '合并窗口', ['防抖 1200 ms', '最长 4000 · 最小间隔 5000 ms']),
        (PINK, '4', '一次真实写盘', ['严格串行 · 最多追加', '1 次尾部保存']),
    ]
    x = 52
    for i, (accent, n, head, body) in enumerate(steps):
        dcard(img, (x, 190, x + 277, 350), accent, radius=16)
        hexagon(img, x + 36, 224, 19, accent, outline=INK, width=0)
        draw_text(img, (x + 36, 224), n, font(F_BOLD, 18), INK, anchor='mm')
        fh, _ = fit_font(head, F_BOLD, 190, 22, 15)
        shadow_text(img, (x + 64, 224), head, fh, fill=CREAM, stroke=INK, stroke_w=2, shadow=(2, 2), anchor='lm')
        for j, line in enumerate(body):
            fb, _ = fit_font(line, F_BOLD, 242, 16, 12)
            draw_text(img, (x + 18, 278 + j * 30), line, fb, SUBTEXT)
        if i < 3:
            draw_text(img, (x + 288, 270), '→', font(F_TITLE, 30), YELLOW, anchor='mm', stroke=INK, stroke_w=3)
        x += 299

    dcard(img, (52, 374, 630, 558), ORANGE, radius=16)
    shadow_text(img, (76, 390), '战斗内：每回合 ≤ 1 次', font(F_BOLD, 24), fill=ORANGE, stroke=INK, stroke_w=2, shadow=(2, 2))
    bl = [
        '只在新回合开始 / 发牌 / 玩家拿回操作权窗口启动',
        '同回合其余存档请求只记账，不逐个写盘',
        '战斗结束：对未保存的尾部做一次战斗外 flush',
    ]
    yy = 438
    for b in bl:
        draw_text(img, (78, yy), '◆', font(F_BOLD, 13), PINK)
        fb, _ = fit_font(b, F_BOLD, 510, 17, 13)
        draw_text(img, (98, yy), b, fb, CREAM)
        yy += 36

    dcard(img, (648, 374, 1228, 558), MINT, radius=16)
    shadow_text(img, (672, 390), '战斗外：仍按实际请求保存', font(F_BOLD, 24), fill=MINT, stroke=INK, stroke_w=2, shadow=(2, 2))
    br = [
        '房间到达 / 离开房间到地图选择 / 宝箱房等',
        '场景切换时重新起算防抖：点地图 + 进场景合并为一次',
        'room 模式：战斗内完全不写、战斗结束统一 flush',
    ]
    yy = 438
    for b in br:
        draw_text(img, (674, yy), '◆', font(F_BOLD, 13), PINK)
        fb, _ = fit_font(b, F_BOLD, 510, 17, 13)
        draw_text(img, (694, yy), b, fb, CREAM)
        yy += 36

    dcard(img, (52, 580, 1228, 678), (255, 220, 150, 255), radius=16)
    l1 = '失败处理：捕获并计数、不二次回调、战斗外自动重试一次；globalData != null 的显式调用保持原生同步透传'
    l2 = 'exp.4/5：紧凑 JSON + life 存档 renameSync 快路径；exp.5 场景切换后先等 2500 ms 稳定期再写盘（避开宝箱房等转场）'
    f1, _ = fit_font(l1, F_BOLD, 1110, 18, 13)
    f2, _ = fit_font(l2, F_BOLD, 1110, 18, 13)
    draw_text(img, (78, 606), l1, f1, CREAM, anchor='lm')
    draw_text(img, (78, 642), l2, f2, YELLOW, anchor='lm')
    return save_jpg(img, '03_save_pipeline.jpg', 92)


# ---------------------------------------------------------------------------
def make_usage():
    img = dark_bg(stars=[(1206, 62, 12), (704, 88, 9), (64, 646, 8), (1256, 600, 10)])
    pill(img, (50, 32), '安装 / 配置 / 诊断', font(F_BOLD, 24), bg=YELLOW, fg=INK)
    title = '订阅即用 · 随时切回原生保存'
    ft, _ = fit_font(title, F_TITLE, 920, 52, 32)
    shadow_text(img, (48, 74), title, ft, fill=CREAM, stroke=INK, stroke_w=6, shadow=(4, 5))
    sub = '建议 mod.txt 中 WitchQoL 排在 WitchFlow 之前（QoL 的保存后缓存位于内层）'
    fs, _ = fit_font(sub, F_BOLD, 960, 22, 14)
    shadow_text(img, (52, 140), sub, fs, fill=(255, 243, 226, 235), stroke=INK, stroke_w=2, shadow=(2, 2))
    right_pill(img, 1240, 40, VERSION, font(F_BOLD, 18), bg=(255, 243, 226, 255), fg=INK)

    dcard(img, (52, 186, 614, 562), YELLOW, radius=18)
    shadow_text(img, (78, 204), '安装与启用', font(F_BOLD, 25), fill=YELLOW, stroke=INK, stroke_w=2, shadow=(2, 2))
    steps = [
        ('① 创意工坊点击「订阅」', CREAM, 20),
        ('    启动器通常自动写入 WitchFlow:on', SUBTEXT, 16),
        ('    建议 WitchQoL 排在 WitchFlow 之前', SUBTEXT, 16),
        ('② 重启游戏，标题栏显示「mod版本」', CREAM, 20),
        ('    若未自动启用，请手动在 mod.txt 加 WitchFlow:on', SUBTEXT, 16),
    ]
    yy = 242
    for text, col, sz in steps:
        fl, _ = fit_font(text, F_BOLD, 520, sz, 12)
        draw_text(img, (78, yy), text, fl, col)
        yy += 28
    draw_text(img, (78, 390), '— 运行时接口 —', font(F_BOLD, 18), PINK)
    code = [
        ('WitchFlow.getDiagnostics();', YELLOW),
        ('// asyncSave / jsonSerialize / savePath', SUBTEXT),
        ("WitchFlow.setSaveMode('native');", YELLOW),
        ("// 'async'(默认) | 'room' | 'deal' | 'native'", SUBTEXT),
        ('WitchFlow.getSaveTiming(); WitchFlow.setSpeed(4);', YELLOW),
    ]
    yy = 420
    for line, col in code:
        fl, _ = fit_font(line, F_BOLD, 520, 17, 12)
        draw_text(img, (78, yy), line, fl, col)
        yy += 22

    dcard(img, (636, 186, 1230, 562), PINK, radius=18)
    shadow_text(img, (662, 204), 'exp.4 / 5 新增 / 调整', font(F_BOLD, 25), fill=PINK, stroke=INK, stroke_w=2, shadow=(2, 2))
    items = [
        ('合并窗口拉长', '防抖 1200 / 最长 4000 / 最小间隔 5000；转场后另等 2500 ms'),
        ('存档 JSON 紧凑输出', 'format:true 被改为 false，不改调用方 options'),
        ('备份少拷一整遍', 'life.gcdatabak → fs.renameSync → life.gcdata'),
        ('退出安全', 'pagehide / beforeunload 立即冲刷未落盘保存'),
    ]
    yy = 254
    for head, sub2 in items:
        draw_text(img, (664, yy), '◆', font(F_BOLD, 14), YELLOW)
        draw_text(img, (686, yy), head, font(F_BOLD, 21), CREAM)
        fsn, _ = fit_font(sub2, F_BOLD, 510, 16, 12)
        draw_text(img, (686, yy + 28), sub2, fsn, SUBTEXT)
        yy += 74

    dcard(img, (52, 582, 1228, 678), (255, 220, 150, 255), radius=16)
    l1 = '实验版提示：回调提前于落盘，强退 / 断电可能丢最新进度；重要进度请等保存完成后正常退出，或切 native 模式回退。'
    l2 = '不改伤害 / 骰子 / 费用 / 奖励 / 存档格式 · 支持旧 v0.2 开关 · 非官方 Mod，与游戏作者无关'
    f1, _ = fit_font(l1, F_BOLD, 1110, 18, 13)
    f2, _ = fit_font(l2, F_BOLD, 1110, 18, 13)
    draw_text(img, (78, 608), l1, f1, CREAM, anchor='lm')
    draw_text(img, (78, 644), l2, f2, SUBTEXT, anchor='lm')
    return save_jpg(img, '04_usage.jpg', 92)


if __name__ == '__main__':
    make_hero()
    make_speed()
    make_pipeline()
    make_usage()
