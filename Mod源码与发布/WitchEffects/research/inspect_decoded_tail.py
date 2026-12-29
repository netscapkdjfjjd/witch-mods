import sys,json,collections,re
sys.stdout.reconfigure(encoding="utf-8")
lines=open(r"D:/360/魔女黏糊笔记Mod工作区/Mod源码与发布/WitchQoL/research/decoded_chunks.txt",encoding="utf-8",errors="replace").read().split("\n")
print("TAIL")
for i in range(len(lines)-30,len(lines)): print(f"{i+1}: {lines[i][:220]}")
data=json.load(open(r"D:/360/魔女黏糊笔记Mod工作区/Mod源码与发布/WitchQoL/research/startup-research.json",encoding="utf-8"))
c=collections.Counter()
for k in data:
    parts=k.split("/")
    c["/".join(parts[:4])]+=1
print("KEY GROUPS")
for k,v in c.most_common(): print(v,k)
