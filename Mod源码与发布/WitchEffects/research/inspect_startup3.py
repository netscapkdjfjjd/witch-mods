import json,sys,collections
sys.stdout.reconfigure(encoding="utf-8")
d=json.load(open(r"D:/360/魔女黏糊笔记Mod工作区/Mod源码与发布/WitchQoL/research/startup-research.json",encoding="utf-8"))
print("total",len(d))
groups=collections.Counter()
for k in d:
    parts=k.split("/")
    if len(parts)>=4 and parts[2]=="custom": parts=parts[:3]+["*"]
    elif len(parts)>=4: parts=parts[:3]+["*"]
    groups["/".join(parts)]+=1
for k,v in sorted(groups.items()): print(v,k)
print("--- interesting")
keys=[k for k in d if any(s in k.lower() for s in ["anim","script","battle","effect"]) and "customModule" not in k]
print(len(keys))
for k in keys[:120]: print(" ",k)
