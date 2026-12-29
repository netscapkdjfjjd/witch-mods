import sys,re
sys.stdout.reconfigure(encoding="utf-8")
lines=open(r"D:/360/魔女黏糊笔记Mod工作区/Mod源码与发布/WitchQoL/research/decoded_chunks.txt",encoding="utf-8",errors="replace").read().split("\n")
patterns=[r"var UIRoot = \(function",r"var UIString = \(function",r"var GUI_1042 =",r"var GUI_BASE =",r"var UIBase = \(function",r"getRandID\(\)"] 
for pat in patterns:
    for i,l in enumerate(lines,1):
        if re.search(pat,l): print(i,pat,"::",l.strip()[:150])
