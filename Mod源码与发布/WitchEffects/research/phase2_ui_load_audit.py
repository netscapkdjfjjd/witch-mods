import re,sys
sys.stdout.reconfigure(encoding="utf-8")
lines=open(r"D:/360/魔女黏糊笔记Mod工作区/Mod源码与发布/WitchQoL/research/decoded_chunks.txt",encoding="utf-8",errors="replace").read().split("\n")
def show_range(a,b,pat=None):
    for i in range(a,b+1):
        l=lines[i-1]
        if pat is None or re.search(pat,l): print(i,l.strip()[:230])
print("=== GameUI.load ===")
show_range(60039,60254)
print("=== UIBitmap references outside class 64460..? ===")
for i,l in enumerate(lines,1):
    if i>=64460 and i<=66000: continue
    if re.search(r"\bUIBitmap\b",l): print(i,l.strip()[:200])
