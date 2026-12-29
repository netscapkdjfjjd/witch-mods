# -*- coding: utf-8 -*-
"""Game-styled Steam Workshop preview images for WitchLoaderGuard v3."""
import os
import sys
from PIL import Image, ImageDraw, ImageFilter

sys.path.insert(0, r'D:\360\魔女黏糊笔记Mod工作区\工坊发布\steam-workshop-upload')
import make_preview_images as wf
from make_preview_images import (
    font, F_TITLE, F_BOLD, F_BODY, crop_game, gradient_bg, add_pattern, add_stars,
    shadow_text, draw_text, panel, pill, screenshot_card, save_jpg,
    INK, CREAM, PINK, YELLOW, ORANGE, WHITE,
)

OUT = r'D:\360\魔女黏糊笔记Mod工作区\工坊发布\steam-workshop-upload\previews_loader'
os.makedirs(OUT, exist_ok=True)
wf.OUT = OUT


def mono(size):
    for p in [r'C:\Windows\Fonts\consola.ttf', r'C:\Windows\Fonts\consolab.ttf', F_BODY]:
        if os.path.exists(p):
            try:
                return font(p, size)
            except Exception:
                pass
    return font(F_BOLD, size)


def make_hero():
    img = gradient_bg(top=(23, 10, 28), bottom=(46, 16, 40))
    add_pattern(img, step=58, alpha=15, color=(255, 47, 126))
    add_stars(img, [(1175, 64, 15), (1220, 660, 11), (700, 670, 10), (758, 60, 9)], YELLOW)

    layer = Image.new('RGBA', (1280, 720), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    d.polygon([(0, 0), (690, 0), (610, 720), (0, 720)], fill=(22, 8, 22, 235))
    img.alpha_composite(layer)
    d2 = ImageDraw.Draw(img)
    d2.line([(690, 0), (610, 720)], fill=PINK, width=12)
    d2.line([(674, 0), (594, 720)], fill=YELLOW, width=4)

    pill(img, (48, 38), '通用 Mod 加载修复补丁', font(F_BOLD, 23), bg=YELLOW, fg=INK, pad_x=18, pad_y=7)
    shadow_text(img, (42, 86), 'WitchLoaderGuard', font(F_TITLE, 62), fill=CREAM, stroke=INK, stroke_w=5, shadow=(4, 5))
    shadow_text(img, (46, 164), 'AllAssets 之后的 Mod，不再失踪', font(F_BOLD, 34), fill=PINK, stroke=INK, stroke_w=4, shadow=(3, 4))
    shadow_text(img, (48, 218), '一次修补，让订阅的 Mod 按顺序加载', font(F_BOLD, 22), fill=CREAM, stroke=INK, stroke_w=2, shadow=(2, 2))

    rows = [
        '只改 loader 执行循环游标 i',
        '保留跨 Mod 全局共享（CardInherit 不丢依赖）',
        '自动备份原始 script.js · 可逐字节还原',
        '仅识别 1.14 已知布局 · 未知版本拒绝写入',
    ]
    y = 278
    for i, t in enumerate(rows):
        panel(img, (48, y, 622, y + 46), 13, (255, 255, 255, 22), outline=(255, 255, 255, 40), width=2, shadow=False)
        db = ImageDraw.Draw(img)
        db.rounded_rectangle((58, y + 8, 92, y + 38), radius=9, fill=YELLOW, outline=INK, width=3)
        draw_text(img, (75, y + 23), str(i + 1), font(F_BOLD, 19), INK, anchor='mm')
        shadow_text(img, (104, y + 23), t, font(F_BOLD, 19), fill=CREAM, stroke=INK, stroke_w=2, shadow=(1, 2), anchor='lm')
        y += 58

    # game title screenshot as right-side visual
    shot = crop_game(r'D:\360\魔女黏糊笔记Mod工作区\逆向与诊断\witch-click\lab\installed-start.png')
    screenshot_card(img, shot, (965, 372), 510, angle=2.0, border_pink=True)

    # v3 sticker
    layer = Image.new('RGBA', (190, 78), (0, 0, 0, 0))
    dd = ImageDraw.Draw(layer)
    dd.rounded_rectangle((4, 4, 186, 74), radius=22, fill=(24, 10, 26, 245), outline=YELLOW, width=4)
    dd.text((95, 38), 'v3', font=font(F_TITLE, 44), fill=YELLOW, anchor='mm')
    layer = layer.rotate(-5, expand=True, resample=Image.BICUBIC)
    img.alpha_composite(layer, (1090, 570))

    shadow_text(img, (48, 668), '非普通 Mod：订阅后需手动运行一次 install.cmd · 不修改 mod.txt / 存档 / 其他 Mod', font(F_BOLD, 17), fill=(255, 243, 226, 225), stroke=INK, stroke_w=2, shadow=(2, 2))
    return save_jpg(img, '01_loader_hero.jpg', 92)


def make_before_after():
    img = gradient_bg(top=(24, 9, 26), bottom=(44, 14, 38))
    add_pattern(img, step=58, alpha=13, color=(255, 210, 63))
    add_stars(img, [(1218, 54, 14), (800, 48, 9), (1220, 676, 11), (740, 650, 10)], YELLOW)

    pill(img, (48, 30), '根因 & 修复', font(F_BOLD, 24), bg=YELLOW, fg=INK)
    shadow_text(img, (46, 72), '修的是 loader 的循环游标', font(F_TITLE, 56), fill=CREAM, stroke=INK, stroke_w=5, shadow=(4, 5))

    # BEFORE panel
    x0, y0 = 42, 166
    panel(img, (x0, y0, 622, 606), 18, (46, 12, 30, 235), outline=PINK, width=4)
    pill(img, (x0 + 16, y0 - 18), '修复前', font(F_BOLD, 22), bg=PINK, fg=CREAM, pad_x=15, pad_y=5)
    mf = mono(14)
    code1 = [
        '// loader execution loop',
        'for (var i=0; i<modList.length; i++) {',
        '  eval(script);  // direct eval, shared scope',
        '}',
        '// AllAssets top-level',
        'for (var i in fileLS) { ... }',
        '// outer i becomes a string; i++ overshoots',
    ]
    yy = y0 + 24
    for line in code1:
        col = (170, 156, 190, 255) if line.strip().startswith('//') else CREAM
        draw_text(img, (x0 + 22, yy), line, mf, col, stroke=INK, stroke_w=1)
        yy += 24

    statuses_before = [
        ('WitchFlow', True, 'OK'), ('WitchQoL', True, 'OK'), ('WitchClickLab', True, 'OK'),
        ('AllAssets', True, '执行后污染 i'), ('CardInherit', False, '跳过'),
        ('Surrender', False, '跳过'), ('StartingLoadout', False, '跳过'),
    ]
    yy += 8
    for name, ok, label in statuses_before:
        db = ImageDraw.Draw(img)
        col = YELLOW if ok else PINK
        db.rounded_rectangle((x0 + 24, yy + 1, x0 + 188, yy + 27), radius=8, fill=(30, 16, 32, 255), outline=(124, 98, 124, 255), width=1)
        draw_text(img, (x0 + 32, yy + 14), name, font(F_BOLD, 16), CREAM, anchor='lm')
        db.rounded_rectangle((x0 + 196, yy, x0 + 342, yy + 28), radius=8, fill=col, outline=INK, width=2)
        draw_text(img, (x0 + 269, yy + 14), label, font(F_BOLD, 15), (INK if ok else CREAM), anchor='mm')
        yy += 30

    # AFTER panel
    x1 = 658
    panel(img, (x1, y0, 1238, 606), 18, (24, 22, 44, 240), outline=YELLOW, width=4)
    pill(img, (x1 + 16, y0 - 18), '修复后 v3', font(F_BOLD, 22), bg=YELLOW, fg=INK, pad_x=15, pad_y=5)
    code2 = [
        '// rename only the execution-loop cursor',
        'for (var __witchLoaderIndex_9f3c__=0;',
        '     __witchLoaderIndex_9f3c__<modList.length;',
        '     __witchLoaderIndex_9f3c__++) {',
        '  eval(script);  // shared scope kept',
        '}',
        '// cross-mod globals still shared',
    ]
    yy = y0 + 24
    for line in code2:
        col = (170, 156, 190, 255) if line.strip().startswith('//') else CREAM
        draw_text(img, (x1 + 22, yy), line, mono(14), col, stroke=INK, stroke_w=1)
        yy += 24

    statuses_after = ['WitchFlow', 'WitchQoL', 'WitchClickLab', 'AllAssets', 'CardInherit', 'Surrender', 'StartingLoadout']
    yy += 8
    for name in statuses_after:
        db = ImageDraw.Draw(img)
        db.rounded_rectangle((x1 + 24, yy + 1, x1 + 188, yy + 27), radius=8, fill=(30, 16, 32, 255), outline=(124, 98, 124, 255), width=1)
        draw_text(img, (x1 + 32, yy + 14), name, font(F_BOLD, 16), CREAM, anchor='lm')
        db.rounded_rectangle((x1 + 196, yy, x1 + 342, yy + 28), radius=8, fill=YELLOW, outline=INK, width=2)
        draw_text(img, (x1 + 269, yy + 14), 'OK', font(F_BOLD, 15), INK, anchor='mm')
        yy += 30

    draw_text(img, (48, 630), 'v3 只替换 6 处 ASCII token（+192 字节）· 其余字节逐字节保持 · 实机 7 个 Mod 全部执行 · 隔离回归 5/5', font(F_BOLD, 17), CREAM, stroke=INK, stroke_w=2)
    draw_text(img, (48, 660), '不把 Mod 包进新函数作用域：保留直接 eval 的跨 Mod 全局共享，严格模式语义不变。', font(F_BOLD, 15), (255, 243, 226, 210))
    draw_text(img, (48, 688), '说明：以上为本机游戏 1.14 的验证；若游戏更新改变根脚本布局，安装器会拒绝写入。', font(F_BOLD, 13), (255, 243, 226, 180))
    return save_jpg(img, '02_loader_before_after.jpg', 92)


def make_install():
    img = gradient_bg(top=(24, 9, 26), bottom=(44, 14, 38))
    add_pattern(img, step=56, alpha=14, color=(255, 47, 126))
    add_stars(img, [(1218, 60, 14), (840, 60, 9), (1212, 650, 11), (720, 520, 9)], YELLOW)

    pill(img, (48, 32), '安装 · 备份 · 回滚', font(F_BOLD, 24), bg=PINK, fg=CREAM)
    shadow_text(img, (46, 74), '订阅后，运行一次安装器', font(F_TITLE, 54), fill=CREAM, stroke=INK, stroke_w=5, shadow=(4, 5))

    panel(img, (46, 164, 730, 610), 18, (46, 12, 30, 235), outline=PINK, width=4)
    pill(img, (66, 146), '操作步骤', font(F_BOLD, 22), bg=PINK, fg=CREAM, pad_x=15, pad_y=5)
    steps = [
        ('1', '订阅本项目（仅下载补丁，不会自动启用）'),
        ('2', '退出游戏 → Steam 库右键游戏 → 管理 → 浏览本地文件'),
        ('3', '回到 steamapps，再进入下面目录：'),
        ('', 'workshop\\content\\3265880\\<条目ID>\\'),
        ('4', '双击 install.cmd；脚本自动定位游戏目录'),
        ('', '找不到时：设置 WITCH_GAME_DIR，或用 -GameDir 指定'),
        ('5', '重启游戏：之后订阅的规范 Mod 会自动写入 mod.txt 并加载'),
    ]
    yy = 194
    for num, t in steps:
        if num:
            db = ImageDraw.Draw(img)
            db.rounded_rectangle((68, yy + 2, 98, yy + 32), radius=9, fill=YELLOW, outline=INK, width=3)
            draw_text(img, (83, yy + 17), num, font(F_BOLD, 19), INK, anchor='mm')
        shadow_text(img, (116, yy + 2), t, font(F_BOLD, 18 if num else 16), fill=CREAM, stroke=INK, stroke_w=2, shadow=(1, 2))
        yy += 50 if num else 34

    panel(img, (756, 164, 1238, 610), 18, (24, 20, 42, 240), outline=YELLOW, width=4)
    pill(img, (776, 146), '命令与备份', font(F_BOLD, 22), bg=YELLOW, fg=INK, pad_x=15, pad_y=5)
    cmds = [
        ('check.cmd', '只读检查当前状态'),
        ('install.cmd', '安装 + 自动备份 + 校验'),
        ('uninstall.cmd', '还原原始 script.js'),
    ]
    yy = 204
    for cmd, desc in cmds:
        shadow_text(img, (780, yy), cmd, mono(17), fill=YELLOW, stroke=INK, stroke_w=2, shadow=(1, 2))
        draw_text(img, (944, yy + 3), desc, font(F_BOLD, 17), CREAM, stroke=INK, stroke_w=2)
        yy += 44
    yy += 6
    panel(img, (778, yy, 1216, yy + 102), 12, (10, 4, 10, 225), outline=(255, 255, 255, 36), width=2, shadow=False)
    draw_text(img, (794, yy + 14), '备份目录（在工坊目录之外，避免更新丢失）：', font(F_BOLD, 15), PINK, stroke=INK, stroke_w=2)
    draw_text(img, (794, yy + 42), '%USERPROFILE%\\WitchLoaderGuard\\backups', mono(15), YELLOW, stroke=INK, stroke_w=1)
    draw_text(img, (794, yy + 70), '原始 script.js 备份 + 安装回执', font(F_BOLD, 15), CREAM, stroke=INK, stroke_w=1)
    yy += 120
    draw_text(img, (780, yy), '不修改：mod.txt · 任何 Mod 源码 · 存档', font(F_BOLD, 18), CREAM, stroke=INK, stroke_w=2)
    draw_text(img, (780, yy + 32), '游戏运行中安装器会拒绝写入', font(F_BOLD, 17), (255, 243, 226, 220), stroke=INK, stroke_w=2)
    draw_text(img, (780, yy + 64), '游戏更新覆盖 root 后重新运行 check/install', font(F_BOLD, 16), (255, 243, 226, 220), stroke=INK, stroke_w=2)

    panel(img, (46, 632, 1238, 682), 14, (10, 4, 10, 215), outline=(255, 255, 255, 34), width=2, shadow=False)
    draw_text(img, (68, 657), '仅识别游戏 1.14 已知布局；未知布局一律拒绝写入。非官方修复，与游戏作者无关；操作前请保留备份。', font(F_BOLD, 16), CREAM, stroke=INK, stroke_w=2, anchor='lm')
    return save_jpg(img, '03_loader_install.jpg', 92)


if __name__ == '__main__':
    make_hero()
    make_before_after()
    make_install()
