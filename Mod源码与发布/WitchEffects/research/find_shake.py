import re,sys
sys.stdout.reconfigure(encoding="utf-8")
lines=open(r"D:/360/魔女黏糊笔记Mod工作区/Mod源码与发布/WitchQoL/research/decoded_chunks.txt",encoding="utf-8",errors="replace").read().split("\n")
for a,b in [(60240,60305),(76426,76480)]:
    print("="*20,a,b)
    for i in range(a-1,b): print(f"{i+1}: {lines[i][:420]}")
print("=== lines containing shake (case-insens), counts")
hits=[(i+1,l) for i,l in enumerate(lines) if "shake" in l.lower()]
print(len(hits))
import collections
first=hits[:60]
for i,l in first: print(f"{i}: {l.strip()[:160]}")
