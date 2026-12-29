# -*- coding: utf-8 -*-
import os, sys
from PIL import Image, ImageDraw, ImageFont, ImageFilter
GAME = r'D:\steam\steamapps\common\魔女黏糊笔记'
MODCG = os.path.join(GAME, 'mod', 'WitchCGGrowth', 'cg')
OUT2 = r'D:\360\魔女黏糊笔记Mod工作区\Mod源码与发布\WitchCGGrowth\assets'
os.makedirs(MODCG, exist_ok=True)
F_TITLE = os.path.join(GAME, 'asset', 'font', '站酷快乐体2016修订版.ttf')
F_BOLD = os.path.join(GAME, 'asset', 'font', '荆南波波黑-Bold.ttf')

def make(name, title, sub, color1, color2):
    W, H = 1920, 1080
    img = Image.new('RGB', (W, H))
    d = ImageDraw.Draw(img)
    for y in range(H):
        t = y / (H - 1)
        d.line([(0, y), (W, y)], fill=(int(color1[0]*(1-t)+color2[0]*t), int(color1[1]*(1-t)+color2[1]*t), int(color1[2]*(1-t)+color2[2]*t)))
    # soft circles
    ov = Image.new('RGBA', (W, H), (0,0,0,0)); od = ImageDraw.Draw(ov)
    import random
    rnd = random.Random(7)
    for _ in range(28):
        x = rnd.randint(0, W); y = rnd.randint(0, H); r = rnd.randint(60, 260)
        od.ellipse((x-r, y-r, x+r, y+r), fill=(255, 255, 255, rnd.randint(8, 26)))
    ov = ov.filter(ImageFilter.GaussianBlur(40)); img = Image.alpha_composite(img.convert('RGBA'), ov).convert('RGB')
    d = ImageDraw.Draw(img)
    # frame
    d.rounded_rectangle((60, 60, W-60, H-60), radius=36, outline=(60, 34, 28), width=10)
    d.rounded_rectangle((84, 84, W-84, H-84), radius=26, outline=(255, 240, 214), width=3)
    # big title
    ft = ImageFont.truetype(F_TITLE, 150)
    fb = ImageFont.truetype(F_BOLD, 58)
    fs = ImageFont.truetype(F_BOLD, 40)
    tw = d.textlength(title, font=ft)
    d.text(((W-tw)/2+6, 340+8), title, font=ft, fill=(120, 80, 40))
    d.text(((W-tw)/2, 340), title, font=ft, fill=(58, 30, 24), stroke_width=6, stroke_fill=(255, 246, 226))
    tw2 = d.textlength(sub, font=fb)
    d.text(((W-tw2)/2, 600), sub, font=fb, fill=(128, 36, 34))
    note = 'WitchCGGrowth 多图原型 · 测试插画（非游戏原画）'
    tw3 = d.textlength(note, font=fs)
    d.text(((W-tw3)/2, 880), note, font=fs, fill=(90, 66, 50))
    p = os.path.join(MODCG, name)
    img.save(p, 'PNG', optimize=True)
    print('wrote', p, os.path.getsize(p))
    img.resize((960, 540)).save(os.path.join(OUT2, name.replace('.png', '.jpg')), 'JPEG', quality=88)

make('2001_2.png', '史莱姆 · 追加插画 II', '软乎乎的第二张 · 测试页 2 / 4', (255, 236, 206), (244, 190, 196))
make('2001_3.png', '史莱姆 · 追加插画 III', '来自 Mod 目录的第三张 · 测试页 3 / 4', (222, 240, 226), (190, 220, 246))
make('2002_2.png', '果冻菇 · 追加插画 II', '另一只敌人的第二张 · 测试页 2 / 3', (232, 216, 246), (250, 226, 206))
