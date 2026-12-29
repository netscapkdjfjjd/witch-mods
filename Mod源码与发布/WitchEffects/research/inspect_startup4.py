import json,sys,collections
sys.stdout.reconfigure(encoding="utf-8")
d=json.load(open(r"D:/360/魔女黏糊笔记Mod工作区/Mod源码与发布/WitchQoL/research/startup-research.json",encoding="utf-8"))
for pref in ["asset/json/server/","asset/json/ui/"]:
    print("====",pref)
    ks=[k for k in d if k.startswith(pref)]
    for k in ks[:200]:
        v=d[k]; print(" ",k[len(pref):],type(v).__name__, len(v) if hasattr(v,"__len__") else "")
