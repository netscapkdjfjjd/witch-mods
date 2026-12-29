from PIL import Image
p='docs/ui-preview.png'
im=Image.open(p).convert('RGB'); w,h=im.size
rows=[y for y in range(h) if any(im.getpixel((x,y))!=(255,255,255) for x in range(w))]
cols=[x for x in range(w) if any(im.getpixel((x,y))!=(255,255,255) for y in range(h))]
print('capture',im.size,'rendered bounds',min(cols),max(cols),min(rows),max(rows))
crop=im.crop((min(cols),min(rows),max(cols)+1,max(rows)+1)); crop.save(p,optimize=True); print('final',crop.size)
print('console errors:', [x[:240] for x in open('research/edge-shot-err.txt',encoding='utf-8',errors='replace').read().splitlines() if 'CONSOLE' in x or 'Uncaught' in x])