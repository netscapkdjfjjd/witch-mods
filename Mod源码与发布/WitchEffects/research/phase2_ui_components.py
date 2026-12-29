import json,sys,collections
sys.stdout.reconfigure(encoding="utf-8")
o=json.load(open(r"D:/360/魔女黏糊笔记Mod工作区/Mod源码与发布/WitchQoL/research/startup-research.json",encoding="utf-8"))
for uid in [1041,1042,1043,1044,1045,1046]:
    d=o.get("asset/json/ui/data/ui%d.json"%uid)
    print("=== ui",uid,"instanceClassName",d.get("instanceClassName"),"id",d.get("id"))
    counts=collections.Counter(); interesting=[]
    def walk(n,depth=0):
        if not isinstance(n,dict): return
        t=n.get("type")
        if t: counts[t]+=1
        # keys likely defining components
        for k in ("name","text","image","skin","url","imageName","texture","guiID"):
            if k in n and len(str(n[k]))<100 and str(n[k]):
                interesting.append((depth,t,k,str(n[k])))
        for c in n.get("children",[]) or []: walk(c,depth+1)
    walk(d.get("root",{}))
    print("  types",dict(counts))
    for it in interesting[:35]: print("   ",it)
