import re,sys
sys.stdout.reconfigure(encoding="utf-8")
lines=open(r"D:/360/魔女黏糊笔记Mod工作区/Mod源码与发布/WitchQoL/research/decoded_chunks.txt",encoding="utf-8",errors="replace").read().split("\n")
for i,l in enumerate(lines,1):
    if ("typeClsMap" in l and i<65000) or (re.match(r"^\s{0,4}var (UIBitmap|Animation\w+|GCAnimationLayer)\s*=",l) and 60000<i<70000):
        print(i,l.strip()[:220])
