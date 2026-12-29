import re,sys
sys.stdout.reconfigure(encoding="utf-8")
lines=open(r"D:/360/魔女黏糊笔记Mod工作区/Mod源码与发布/WitchQoL/research/decoded_chunks.txt",encoding="utf-8",errors="replace").read().split("\n")
starts=[(i,l[:80]) for i,l in enumerate(lines,1) if re.match(r"^var [A-Za-z_$][\w$]* = ",l)]
for i in range(60001,70000):
    if "Math.random" in lines[i-1]:
        owner=next(((s, t) for s,t in reversed(starts) if s<=i), None)
        print(i,owner,lines[i-1].strip()[:140])
print("classes 62262..70000:")
for i,t in starts:
    if 62262<=i<=70001: print(i,t)
