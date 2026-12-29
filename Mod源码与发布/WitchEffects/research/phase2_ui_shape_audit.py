import json,sys,collections
sys.stdout.reconfigure(encoding="utf-8")
base=r"D:/steam/steamapps/common/魔女黏糊笔记/asset/json/ui/data/ui"
for uid in [1041,1042,1043,1044,1045,1046]:
    p=base+str(uid)+".json"
    try:
        d=json.load(open(p,encoding="utf-8"))
    except Exception as e:
        print(uid,"ERR",e); continue
    types=collections.Counter(); names=[]; attrs=collections.defaultdict(set)
    def walk(n,depth=0):
        if not isinstance(n,dict): return
        t=n.get("type"); 
        if t: types[t]+=1
        if any(k in n for k in ("image","skin","url","texture")):
            for k in ("image","skin","url","texture","text","name","id"):
                if k in n: attrs[k].add(str(n[k])[:100])
        for c in n.get("children",[]) or []: walk(c,depth+1)
    walk(d.get("root",{}))
    print("ui",uid,"types",dict(types))
    for k in ("name","id","text","image","skin"):
        if attrs[k]: print("   ",k,sorted(attrs[k])[:20])
