import json,sys,collections
sys.stdout.reconfigure(encoding="utf-8")
d=json.load(open(r"D:/360/魔女黏糊笔记Mod工作区/Mod源码与发布/WitchQoL/research/startup-research.json",encoding="utf-8"))
c=collections.Counter()
for k,v in d.items():
    if k.startswith("asset/json/server/"):
        rest=k[len("asset/json/server/"):]
        c[rest.split("/")[0]]+=1
print("server groups",dict(c))
for k,v in d.items():
    if k.startswith("asset/json/server/") and not k.startswith("asset/json/server/ui/"):
        print(" ",k[len("asset/json/server/"):],type(v).__name__,len(v) if hasattr(v,"__len__") else "")
print("===== UI defs")
for n in [1041,1042,1043,1044,1045,1046,1047,1048,1049,1050]:
    v=d.get(f"asset/json/ui/data/ui{n}.json")
    print("--- ui",n)
    for kk,vv in v.items():
        s=json.dumps(vv,ensure_ascii=False)
        print("   ",kk,":",s[:500])
