import re,sys
sys.stdout.reconfigure(encoding="utf-8")
lines=open(r"D:/360/魔女黏糊笔记Mod工作区/Mod源码与发布/WitchQoL/research/decoded_chunks.txt",encoding="utf-8",errors="replace").read().split("\n")
for pat in [r"^var GCAnimation =",r"^var GameUI =",r"^var GCAnimationLayer ="]:
    hits=[i for i,l in enumerate(lines,1) if re.search(pat,l)]
    print(pat,hits[:5])
# find Math.random in relevant ranges by locating function names near gc anim
for i,l in enumerate(lines,1):
    if "GCAnimation.prototype" in l and ("play" in l or "load" in l or "init" in l or "dispose" in l or "event" in l) and len(l)<200:
        pass
# print all Math.random lines between plausible GCAnimation region
hits=[i for i,l in enumerate(lines,1) if "Math.random" in l]
print("Math.random total",len(hits))
for i in hits:
    if 48000<=i<=60000 or 70000<=i<=106798:
        print(i,lines[i-1].strip()[:160])
