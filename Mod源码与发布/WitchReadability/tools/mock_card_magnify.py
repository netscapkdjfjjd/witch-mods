# -*- coding: utf-8 -*-
"""合成示意：悬停中间手牌时整张卡牌放大（非实机，仅效果图）。"""
import sys
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = r'D:\360\魔女黏糊笔记Mod工作区\Mod源码与发布\WitchReadability\preview'
base = Image.open(ROOT + r'\assets\battle-base.png').convert('RGBA')
W, H = base.size
print('base', W, H)

# 中间手牌（一般攻击魔法）在原图中的矩形（实测像素）
CARD = (764, 632, 938, 876)
card = base.crop(CARD)

SCALE = 2.15
tw, th = round(card.width * SCALE), round(card.height * SCALE)
big = card.resize((tw, th), Image.LANCZOS).filter(ImageFilter.UnsharpMask(radius=1.2, percent=110, threshold=2))

# 放在上方居中（不遮挡底部手牌行）
cx = W // 2
bx, by = cx - tw // 2, 44
print('big', tw, th, 'at', bx, by)

canvas = base.copy()

# 悬停中的原卡轻微提亮 + 金色描边
hl = Image.new('RGBA', (W, H), (0, 0, 0, 0))
hd = ImageDraw.Draw(hl)
x0, y0, x1, y1 = CARD
for wdt in range(4):
    hd.rounded_rectangle([x0-2-wdt, y0-2-wdt, x1+2+wdt, y1+2+wdt], radius=12, outline=(255, 211, 110, 90 - wdt*20), width=2)
canvas = Image.alpha_composite(canvas, hl)

# 投影
sh = Image.new('RGBA', (W, H), (0, 0, 0, 0))
sd = ImageDraw.Draw(sh)
sd.rounded_rectangle([bx-6, by-6, bx+tw+6, by+th+6], radius=16, fill=(0, 0, 0, 170))
sh = sh.filter(ImageFilter.GaussianBlur(18))
shadow = Image.new('RGBA', (W, H), (0, 0, 0, 0))
shadow.paste(sh, (10, 22))
canvas = Image.alpha_composite(canvas, shadow)

# 粉金色柔和外晕
glow = Image.new('RGBA', (W, H), (0, 0, 0, 0))
gd = ImageDraw.Draw(glow)
gd.rounded_rectangle([bx-3, by-3, bx+tw+3, by+th+3], radius=14, outline=(255, 190, 120, 200), width=6)
glow = glow.filter(ImageFilter.GaussianBlur(10))
canvas = Image.alpha_composite(canvas, glow)

# 贴放大卡（圆角遮罩让四角柔和一点）
mask = Image.new('L', (tw, th), 0)
md = ImageDraw.Draw(mask)
md.rounded_rectangle([0, 0, tw-1, th-1], radius=10, fill=255)
layer = Image.new('RGBA', (W, H), (0, 0, 0, 0))
layer.paste(big, (bx, by), mask)
canvas = Image.alpha_composite(canvas, layer)

# 标题说明条
FONT_BOLD = ROOT + r'\assets\荆南波波黑-Bold.ttf'
FONT_BODY = ROOT + r'\assets\Source_Han_Sans.ttf'
f_title = ImageFont.truetype(FONT_BOLD, 30)
f_body = ImageFont.truetype(FONT_BODY, 19)
f_small = ImageFont.truetype(FONT_BODY, 16)
d = ImageDraw.Draw(canvas)
panel = (24, 54, 560, 190)
overlay = Image.new('RGBA', (W, H), (0, 0, 0, 0))
od = ImageDraw.Draw(overlay)
od.rounded_rectangle(panel, radius=16, fill=(20, 12, 28, 205), outline=(255, 130, 190, 190), width=2)
canvas = Image.alpha_composite(canvas, overlay)
d = ImageDraw.Draw(canvas)
d.text((44, 68), '效果示意 · 整卡悬停放大', font=f_title, fill=(255, 211, 110, 255))
d.text((44, 112), '鼠标悬停手牌，整张卡牌在上方放大（约 2 倍），', font=f_body, fill=(245, 240, 250, 255))
d.text((44, 140), '牌名、费用、效果文字一起变大；移开即还原。', font=f_body, fill=(245, 240, 250, 255))
d.text((44, 168), '合成示意，非实机截图；牌面内容取自游戏内原有截图', font=f_small, fill=(180, 170, 190, 255))

# 右上角倍率标签
tag = '放大 ≈ 2.15×'
tb = d.textbbox((0, 0), tag, font=f_small)
tw2, th2 = tb[2]-tb[0], tb[3]-tb[1]
tx, ty = bx + tw + 18, by + 6
d.rounded_rectangle([tx-10, ty-8, tx+tw2+10, ty+th2+10], radius=10, fill=(20, 12, 28, 200), outline=(255, 210, 110, 200), width=1)
d.text((tx, ty), tag, font=f_small, fill=(255, 211, 110, 255))

# 原手牌悬停提示小箭头：从放大卡底部指向原位
arrow = Image.new('RGBA', (W, H), (0, 0, 0, 0))
ad = ImageDraw.Draw(arrow)
midx = cx
ad.line([(midx, by + th + 6), (midx, by + th + 34)], fill=(255, 211, 110, 220), width=3)
ad.polygon([(midx - 7, by + th + 36), (midx + 7, by + th + 36), (midx, by + th + 48)], fill=(255, 211, 110, 220))
canvas = Image.alpha_composite(canvas, arrow)

out = ROOT + r'\mock-card-magnify.png'
canvas.convert('RGB').save(out)
print('saved', out, canvas.size)