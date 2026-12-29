from PIL import Image, ImageDraw
from pathlib import Path
p=Path('research/native-ui-study')
src=Path(r'D:\steam\steamapps\common\魔女黏糊笔记\asset\image\UI')
names=['设置.png','设置2.png','白框小.png','白框开.png','白框关.png','选项框1.png','选项框2.png','选项框3.png','金色选项框1.png','金色选项框2.png','粉边框框.png','粉边框框2.png','粉边框框3.png','粉边框框4.png','深灰圆角矩形.png','深灰圆角矩形2.png','粉红圆角矩形.png','灰框.png','状态说明框.png','深灰色圆条.png','滚动条.png','白对话框.png','背包背景.png','文本框.png']
im=Image.new('RGB',(1400,1500),(34,24,38)); d=ImageDraw.Draw(im); x=10;y=10;rh=0
for i,name in enumerate(names):
    f=p/(name+'.decoded.png')
    if not f.exists():
        raw=(src/name).read_bytes(); data=bytearray(raw)
        if bytes(data[:4])!=bytes([137,80,78,71]):
            data[1],data[2]=data[2],data[1]; rnd=int((len(data)-1)*0.5); data=data[:rnd]+data[rnd+1:]
        f.write_bytes(data)
    tex=Image.open(f).convert('RGBA'); sc=min(1,150/tex.height,220/tex.width); sz=(max(1,int(tex.width*sc)),max(1,int(tex.height*sc))); t=tex.resize(sz,Image.LANCZOS)
    if x+sz[0]+30>1400: x=10;y+=rh+38;rh=0
    cell=Image.new('RGB',(sz[0]+6,sz[1]+6),(100,75,100)); cell.paste(t,(3,3),t); im.paste(cell,(x-3,y-3)); d.text((x,y+sz[1]+6),'[%d] %dx%d'%(i,tex.width,tex.height),fill=(255,235,200)); x+=sz[0]+24; rh=max(rh,sz[1]+25)
im.save(p/'contact-frames.png')
for i,n in enumerate(names): print(i,n)