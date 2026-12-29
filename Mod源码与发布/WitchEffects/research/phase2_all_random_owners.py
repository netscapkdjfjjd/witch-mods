import re,sys
sys.stdout.reconfigure(encoding="utf-8")
lines=open(r"D:/360/魔女黏糊笔记Mod工作区/Mod源码与发布/WitchQoL/research/decoded_chunks.txt",encoding="utf-8",errors="replace").read().split("\n")
starts=[(i,re.match(r"^\s*var ([A-Za-z_$][\w$]*)\s*=",l).group(1)) for i,l in enumerate(lines,1) if re.match(r"^\s*var ([A-Za-z_$][\w$]*)\s*=",l)]
print("total random lines",sum("Math.random" in l for l in lines))
for i,l in enumerate(lines,1):
    if "Math.random" in l:
        owner=next(((s,t) for s,t in reversed(starts) if s<=i), ("?","?"))
        print(i,owner[1],l.strip()[:155])
