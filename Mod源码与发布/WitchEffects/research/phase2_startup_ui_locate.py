import json,sys,collections
sys.stdout.reconfigure(encoding="utf-8")
p=r"D:/360/魔女黏糊笔记Mod工作区/Mod源码与发布/WitchQoL/research/startup-research.json"
o=json.load(open(p,encoding="utf-8"))
print(type(o).__name__,len(o))
ks=[k for k in o if "ui104" in k.lower()]
print(ks[:30])
for k in ks:
    if any(x in k for x in ("1041","1042","1045")):
        v=o[k]
        print("KEY",k,"value type",type(v).__name__, (list(v)[:10] if isinstance(v,dict) else str(v)[:80]))
