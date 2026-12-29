import re,sys
sys.stdout.reconfigure(encoding="utf-8")
text=open(r"D:/360/魔女黏糊笔记Mod工作区/Mod源码与发布/WitchQoL/research/reviews_flat.txt",encoding="utf-8",errors="replace").read()
parts=[p for p in re.split(r"(?m)^(?=\[\d+\] )",text) if p.strip()]
for p in parts:
    n=int(re.match(r"\[(\d+)\]",p).group(1))
    if n in (20,27,29):
        print("="*15,n); print(p.strip()[:4200]); print()
