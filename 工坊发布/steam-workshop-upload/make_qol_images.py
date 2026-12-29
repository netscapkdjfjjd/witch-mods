# -*- coding: utf-8 -*-
"""WitchQoL v0.3.0 Steam Workshop previews — in-game UI collage style.

Shared visual language with the WitchBalance / WitchFlow sheets (warm hand-
painted backdrop, ink outlines, dark panels with coloured inner stroke, gold
hex badges, the game's own fonts) with WitchQoL's own layouts.
"""
import os, sys
from PIL import Image, ImageDraw
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import make_balance_images as wb
from make_balance_images import (
    fit_font, dark_bg, game_bg, dcard, hexagon, center_pill, right_pill, _D,
    CREAM, PINK, YELLOW, ORANGE, WHITE, SUBTEXT, MINT, INK, font,
    F_TITLE, F_BOLD, shadow_text, draw_text, pill, screenshot_card,
)
from make_preview_images import crop_game

OUT = os.path.join(HERE, 'previews_qol')
os.makedirs(OUT, exist_ok=True)
QOL = crop_game(os.path.join(HERE, 'qol030-open.png'))
AFTER = crop_game(os.path.join(HERE, 'qol030-after-restore.png'))
wb.SHOT = QOL
VERSION = 'WitchQoL v0.3.0 · 游戏 1.14'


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


def make_hero():
    img = game_bg(blur=3.0, dim=120)
    pill(img, (52, 32), '存档体验 MOD', font(F_BOLD, 25), bg=YELLOW, fg=INK, pad_x=18, pad_y=7)
    right_pill(img, 1240, 40, VERSION, font(F_BOLD, 18), bg=(255, 243, 226, 255), fg=INK)
    f_title, size = fit_font('WitchQoL', F_TITLE, 520, 86, 48)
    w_witch = _D.textlength('Witch', font=f_title)
    y_title = 78 + (86 - size) // 2
    shadow_text(img, (48, y_title), 'Witch', f_title, fill=CREAM, stroke=INK, stroke_w=7, shadow=(5, 6))
    shadow_text(img, (48 + w_witch + 2, y_title), 'QoL', f_title, fill=YELLOW, stroke=INK, stroke_w=7, shadow=(5, 6))

    sub = '魔女黏糊笔记 · 时光手札'
    f_sub, _ = fit_font(sub, F_BOLD, 520, 36, 24)
    shadow_text(img, (54, 186), sub, f_sub, fill=PINK, stroke=INK, stroke_w=4, shadow=(3, 4))
    tag = '自动留页 · 真实缩略图 · 一键回溯'
    f_tag, _ = fit_font(tag, F_BOLD, 520, 23, 16)
    shadow_text(img, (56, 240), tag, f_tag, fill=CREAM, stroke=INK, stroke_w=3, shadow=(2, 3))

    rows = [
        (YELLOW, '1', '原生保存后自动留页', '只在真实保存完成后留存，不轮询'),
        (MINT, '2', '真实画面缩略图', '320 宽 JPEG · SHA-256 封存校验'),
        (ORANGE, '3', '命名留存 · 上限 1 至 100 页', '自动页两桶独立轮换，手动页不参与'),
        (PINK, '4', '一键读档 · 删除快照', '读档前先保全当前存档（实验性）'),
    ]
    y = 282
    for accent, n, main, note in rows:
        dcard(img, (48, y, 600, y + 58), accent, radius=14)
        hexagon(img, 82, y + 29, 18, accent, outline=INK, width=0)
        draw_text(img, (82, y + 29), n, font(F_BOLD, 18), INK, anchor='mm')
        fm, _ = fit_font(main, F_BOLD, 462, 21, 15)
        shadow_text(img, (112, y + 17), main, fm, fill=CREAM, stroke=INK, stroke_w=2, shadow=(2, 2), anchor='lm')
        fn, _ = fit_font(note, F_BOLD, 462, 15, 11)
        draw_text(img, (112, y + 41), note, fn, YELLOW if accent is not YELLOW else SUBTEXT, anchor='lm')
        y += 68

    foot = '客户端 Mod · 不联网 · 不改原生脚本 / 素材 / 存档内容'
    f_foot, _ = fit_font(foot, F_BOLD, 620, 18, 13)
    shadow_text(img, (54, 584), foot, f_foot, fill=CREAM, stroke=INK, stroke_w=2, shadow=(2, 2))

    screenshot_card(img, QOL, (962, 322), 606, angle=-1.6, border_pink=True)
    right_pill(img, 1240, 640, '实机手札界面 · v0.3.0', font(F_BOLD, 18), bg=PINK, fg=CREAM)
    return save_jpg(img, '01_hero.jpg', 92)


def make_features():
    img = dark_bg(stars=[(1200, 62, 12), (700, 90, 9), (1270, 610, 9), (60, 620, 8)])
    pill(img, (50, 32), '功能一览', font(F_BOLD, 24), bg=PINK, fg=CREAM)
    title = '一本手札，记住每个时刻'
    ft, _ = fit_font(title, F_TITLE, 700, 52, 32)
    shadow_text(img, (48, 74), title, ft, fill=CREAM, stroke=INK, stroke_w=6, shadow=(4, 5))
    sub = '只读取原生保存后的存档文件副本，不解析、不改写存档内容'
    fs, _ = fit_font(sub, F_BOLD, 760, 21, 15)
    shadow_text(img, (52, 142), sub, fs, fill=(255, 243, 226, 235), stroke=INK, stroke_w=2, shadow=(2, 2))
    right_pill(img, 1240, 40, VERSION, font(F_BOLD, 18), bg=(255, 243, 226, 255), fg=INK)

    rows = [
        (YELLOW, '自动留页', '保存', '原生保存成功后才留存；带 manifest 与 SHA-256 校验；槽位页 / 自动页各默认 10 份。'),
        (MINT, '真实缩略图', '320px', '保存时重渲染整个 stage 再缩成 320 宽 JPEG；空白 / 黑帧回退原生截图或文字占位。'),
        (ORANGE, '命名留存', '1-100', '手动快照可命名（≤40 字）；autoKeep 可设 1-100，预设 5/10/20；手动页不参与轮换。'),
        (PINK, '读档 / 删除', '回看', '「立即读档」先保全当前存档再重载，自动点「继续」；「删除快照」二次确认，不影响当前存档。'),
    ]
    y = 190
    for accent, tag2, big, desc in rows:
        dcard(img, (52, y, 1228, y + 86), accent, radius=16)
        hexagon(img, 102, y + 43, 31, accent, outline=INK, width=0)
        draw_text(img, (102, y + 43), tag2[0], font(F_BOLD, 22), INK, anchor='mm')
        shadow_text(img, (150, y + 42), tag2, font(F_BOLD, 25), fill=CREAM, stroke=INK, stroke_w=2, shadow=(2, 2), anchor='lm')
        f1, _ = fit_font(desc, F_BOLD, 700, 17, 12)
        draw_text(img, (290, y + 43), desc, f1, CREAM, anchor='lm')
        bf, _ = fit_font(big, F_TITLE, 150, 38, 26)
        shadow_text(img, (1204, y + 43), big, bf, fill=accent, stroke=INK, stroke_w=4, shadow=(3, 4), anchor='rm')
        y += 98

    dcard(img, (52, 586, 1228, 676), (255, 220, 150, 255), radius=16)
    l1 = '实测（游戏 1.14 / NW.js）：启动恢复约 42ms → 标题页约 4.4s 后自动点「继续」进入存档时刻；热路径校验缓存后单次快照约 42ms（基准）。'
    l2 = '自动回归 51 / 51 通过 · 快照与设置仅保存在本机（witchqol/backups、settings.json），不走 Steam 云同步'
    f1, _ = fit_font(l1, F_BOLD, 1120, 18, 12)
    f2, _ = fit_font(l2, F_BOLD, 1120, 18, 12)
    draw_text(img, (78, 610), l1, f1, CREAM, anchor='lm')
    draw_text(img, (78, 644), l2, f2, YELLOW, anchor='lm')
    return save_jpg(img, '02_features.jpg', 92)


def make_restore():
    img = dark_bg(stars=[(1206, 62, 12), (704, 88, 9), (64, 646, 8), (1256, 600, 10)])
    pill(img, (50, 32), '读档流程 · 实验性', font(F_BOLD, 24), bg=YELLOW, fg=INK)
    title = '回到那一刻：先保全，再恢复'
    ft, _ = fit_font(title, F_TITLE, 920, 52, 32)
    shadow_text(img, (48, 74), title, ft, fill=CREAM, stroke=INK, stroke_w=6, shadow=(4, 5))
    sub = '详情页点「立即读档」后自动完成：写入请求 → 自动重载 → 恢复前保全 → 原生读取前替换 → 自动点「继续」'
    fs, _ = fit_font(sub, F_BOLD, 980, 21, 14)
    shadow_text(img, (52, 140), sub, fs, fill=(255, 243, 226, 235), stroke=INK, stroke_w=2, shadow=(2, 2))
    right_pill(img, 1240, 40, VERSION, font(F_BOLD, 18), bg=(255, 243, 226, 255), fg=INK)

    steps = [
        (MINT, '1', '选择快照', ['详情页点「立即读档」', '不再经过额外确认框']),
        (YELLOW, '2', '自动重载', ['写入 pending-restore', '180ms 后 location.reload']),
        (ORANGE, '3', '恢复前保全', ['先把当前存档另存一页', '再替换目标文件']),
        (PINK, '4', '进入该时刻', ['仅在本次恢复成功时', '等标题 UI 并自动点「继续」']),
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

    dcard(img, (52, 374, 630, 558), (255, 220, 150, 255), radius=16)
    shadow_text(img, (76, 390), '已有的保护', font(F_BOLD, 24), fill=YELLOW, stroke=INK, stroke_w=2, shadow=(2, 2))
    bl = [
        '恢复前自动保全当前存档为一页（pre-restore）',
        '目标字节先复制、再在原生读取前替换',
        '只在本机操作；不改写游戏脚本与存档密文',
    ]
    yy = 438
    for b in bl:
        draw_text(img, (78, yy), '◆', font(F_BOLD, 13), PINK)
        fb, _ = fit_font(b, F_BOLD, 510, 17, 13)
        draw_text(img, (98, yy), b, fb, CREAM)
        yy += 36

    dcard(img, (648, 374, 1228, 558), PINK, radius=16)
    shadow_text(img, (672, 390), '读档前请知悉', font(F_BOLD, 24), fill=PINK, stroke=INK, stroke_w=2, shadow=(2, 2))
    br = [
        '读档会立即重载窗口：当前未保存的游戏内操作会失去',
        '请先让游戏正常保存当前进度，再去读旧快照',
        '取消 / 异常中断后的状态一致性尚未完整验收（实验性）',
    ]
    yy = 438
    for b in br:
        draw_text(img, (674, yy), '◆', font(F_BOLD, 13), YELLOW)
        fb, _ = fit_font(b, F_BOLD, 510, 17, 13)
        draw_text(img, (694, yy), b, fb, CREAM)
        yy += 36

    dcard(img, (52, 580, 1228, 678), (255, 220, 150, 255), radius=16)
    l1 = 'v0.3.0 实机验证：手动留存「测试标签」→ 320×180 真实标题画面缩略图；confirmRestore → 启动恢复 42ms → 约 4.4s 自动点「继续」进入存档时刻。'
    l2 = '读档与删除均为本机操作；快照保存在 witchqol/backups，不上传网络。'
    f1, _ = fit_font(l1, F_BOLD, 1110, 18, 12)
    f2, _ = fit_font(l2, F_BOLD, 1110, 18, 12)
    draw_text(img, (78, 606), l1, f1, CREAM, anchor='lm')
    draw_text(img, (78, 642), l2, f2, YELLOW, anchor='lm')
    return save_jpg(img, '03_restore.jpg', 92)


def make_usage():
    img = dark_bg(stars=[(1196, 66, 12), (720, 86, 9), (70, 630, 8), (1260, 600, 10)])
    pill(img, (50, 32), '安装与边界', font(F_BOLD, 24), bg=PINK, fg=CREAM)
    title = '订阅即用 · 不接管战斗'
    ft, _ = fit_font(title, F_TITLE, 920, 54, 34)
    shadow_text(img, (48, 74), title, ft, fill=CREAM, stroke=INK, stroke_w=6, shadow=(4, 5))
    sub = '保留原生画风与存取档流程；只增加手札界面与快照文件'
    fs, _ = fit_font(sub, F_BOLD, 960, 22, 15)
    shadow_text(img, (52, 142), sub, fs, fill=(255, 243, 226, 235), stroke=INK, stroke_w=2, shadow=(2, 2))
    right_pill(img, 1240, 40, VERSION, font(F_BOLD, 18), bg=(255, 243, 226, 255), fg=INK)

    dcard(img, (52, 188, 614, 562), YELLOW, radius=18)
    shadow_text(img, (78, 204), '安装与入口', font(F_BOLD, 25), fill=YELLOW, stroke=INK, stroke_w=2, shadow=(2, 2))
    steps = [
        ('① 创意工坊点击「订阅」', CREAM, 19),
        ('    启动器通常自动把 WitchQoL 加入 mod.txt', SUBTEXT, 15),
        ('② 重启游戏：右侧中部小齿轮', CREAM, 19),
        ('    点齿轮或按 F8 打开手札，Esc 收起', SUBTEXT, 15),
        ('    齿轮可拖动并记住位置，也可隐藏', SUBTEXT, 15),
        ('③ 日志：游戏目录 witchqol/runtime.log', CREAM, 17),
        ('    数据：witchqol/backups、settings.json', SUBTEXT, 15),
    ]
    yy = 248
    for text, col, sz in steps:
        fl, _ = fit_font(text, F_BOLD, 520, sz, 12)
        draw_text(img, (78, yy), text, fl, col)
        yy += 30
    draw_text(img, (78, 500), '与 WitchFlow 同用时：mod.txt 里 WitchQoL 排在 WitchFlow 之前。', font(F_BOLD, 14), PINK)
    draw_text(img, (78, 526), '取消订阅 / 移除后手札消失；已有快照仍留在本机 witchqol 目录。', font(F_BOLD, 14), SUBTEXT)

    dcard(img, (636, 188, 1230, 562), MINT, radius=18)
    shadow_text(img, (662, 204), '范围与边界', font(F_BOLD, 25), fill=MINT, stroke=INK, stroke_w=2, shadow=(2, 2))
    items = [
        ('不联网 · 不上传', '快照、缩略图、设置全部只保存在本机'),
        ('不改原生脚本 / 素材 / 存档内容', '只在原生保存成功后复制存档文件副本'),
        ('不接管游戏时钟或战斗规则', '不加速、不改骰子 / 伤害 / 费用 / 奖励'),
        ('云存档？原生存档走 Steam 云', '手札快照本身不参与云同步，换机器请手动带走'),
    ]
    yy = 252
    for head, sub2 in items:
        draw_text(img, (664, yy), '◆', font(F_BOLD, 14), YELLOW)
        draw_text(img, (686, yy), head, font(F_BOLD, 20), CREAM)
        fsn, _ = fit_font(sub2, F_BOLD, 500, 16, 12)
        draw_text(img, (686, yy + 27), sub2, fsn, SUBTEXT)
        yy += 72

    dcard(img, (52, 584, 1230, 678), (255, 220, 150, 255), radius=16)
    l1 = '可与 WitchFlow / WitchReadability / WitchBalance 等共存 · 非官方 Mod，与游戏作者无关 · 不包含游戏本体、存档或第三方 Mod'
    l2 = '请保持对 savedata 的备份；涉及读档的操作先让游戏正常保存。'
    f1, _ = fit_font(l1, F_BOLD, 1120, 18, 12)
    f2, _ = fit_font(l2, F_BOLD, 1120, 18, 12)
    draw_text(img, (78, 610), l1, f1, CREAM, anchor='lm')
    draw_text(img, (78, 646), l2, f2, SUBTEXT, anchor='lm')
    return save_jpg(img, '04_usage.jpg', 92)


if __name__ == '__main__':
    make_hero()
    make_features()
    make_restore()
    make_usage()
