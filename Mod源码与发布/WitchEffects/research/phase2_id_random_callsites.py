import sys
sys.stdout.reconfigure(encoding="utf-8")
lines=open(r"D:/360/魔女黏糊笔记Mod工作区/Mod源码与发布/WitchQoL/research/decoded_chunks.txt",encoding="utf-8",errors="replace").read().split("\n")
for name in ["getRandID","getInstanceID","idCount"]:
    hits=[i for i,l in enumerate(lines,1) if name in l]
    print(name,len(hits),hits[:60])
print("--- GCAnimation getInstanceID context")
for i in [62266]:
    print(i,lines[i-1].strip())
