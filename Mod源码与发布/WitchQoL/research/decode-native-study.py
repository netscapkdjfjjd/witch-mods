from pathlib import Path
from PIL import Image, ImageDraw
src=Path(r'D:\steam\steamapps\common\魔女黏糊笔记\asset\image\UI')
out=Path('research/native-ui-study'); out.mkdir(parents=True,exist_ok=True)
names=['设置.png','设置2.png','白框小.png','白框开.png','白框关.png','选项框1.png','选项框2.png','选项框3.png','金色选项框1.png','金色选项框2.png','粉边框框.png','粉边框框2.png','粉边框框3.png','粉边框框4.png','深灰圆角矩形.png','深灰圆角矩形2.png','粉红圆角矩形.png','深灰色.png','灰黄色.png','金色.png','金色2.png','灰框.png','状态说明框.png','深灰圆条.png','滚动条.png','紫边框.png','黑框框.png','背包格子2.png','粉边框框2.png','文本框.png','白对话框.png','背包背景.png','对话框.png','牌库.png','牌库2.png','卡组背景.png']
def decode(name):
    f=out/(name+'.decoded.png')
    if not f.exists():
        data=bytearray((src/name).read_bytes())
        if bytes(data[:4])!=bytes([137,80,78,71]):
            data[1],data[2]=data[2],data[1]
            rnd=int((len(data)-1)*0.5); data=data[:rnd]+data[rnd+1:]
        f.write_bytes(data)
    return Image.open(f).convert('RGBA')
seen=set()
for bg in [(46,31,50),(104,80,98),(244,232,213)]:
    tag={46:'dark',104:'mid',244:'light'}.get(bg[0],str(bg[0]))
    im=Image.new('RGB',(1320,1100),bg)
    draw=ImageDraw.Draw(im); x=10;y=10;rowh=0
    for name in names:
        if name in seen: continue
        try: tex=decode(name)
        except Exception as e: print('skip',name,e); continue
        tw=min(240, max(48,int(tex.width*min(1,200/tex.height))))
        th=max(1,int(tex.height*tw/tex.width))
        if th>200: tw=max(1,int(tw*200/th)); th=200
        if x+tw+12>1320: x=10;y+=rowh+44;rowh=0
        if y+th+30>1100: break
        # checker backdrop cell
        cell=Image.new('RGB',(tw+8,th+8),bg); cell.paste(tex.resize((tw,th),Image.LANCZOS),(4,4),tex.resize((tw,th),Image.LANCZOS))
        im.paste(cell,(x-4,y-4)); draw.text((x,y+th+6),name.replace('.png','')[:16],fill=(255,240,220) if bg[0]<200 else (50,30,40))
        x+=tw+16; rowh=max(rowh,th+26+12)
    im.save(out/('contact-'+tag+'.png')); print('sheet',tag,y+rowh)
    if bg[0]==104:
        for name in names: seen.add(name)
