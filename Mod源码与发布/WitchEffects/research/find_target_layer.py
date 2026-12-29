import sys
sys.stdout.reconfigure(encoding="utf-8")
lines=open(r"D:/360/魔女黏糊笔记Mod工作区/Mod源码与发布/WitchQoL/research/decoded_chunks.txt",encoding="utf-8",errors="replace").read().split("\n")
for i,l in enumerate(lines,1):
    if "createAnimationLayer" in l or "new AnimationTargetLayer" in l or "AnimationTargetLayer(" in l:
        print(i,l.strip()[:240])
