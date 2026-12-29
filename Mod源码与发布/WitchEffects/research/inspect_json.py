import json,sys,re
sys.stdout.reconfigure(encoding="utf-8")
p=r"D:/360/魔女黏糊笔记Mod工作区/调研资料/steam-compare-3594590-2597460/witch_reviews_all.json"
d=json.load(open(p,encoding="utf-8"))
print(type(d), list(d.keys())[:20] if isinstance(d,dict) else len(d))
if isinstance(d,dict):
    for k,v in d.items():
        print(k,type(v).__name__, (len(v) if hasattr(v,"__len__") else v))
        if isinstance(v,list) and v: print("  sample keys:", list(v[0].keys()) if isinstance(v[0],dict) else str(v[0])[:200])