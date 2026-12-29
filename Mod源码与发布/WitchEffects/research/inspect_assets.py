import json,sys,collections,os
sys.stdout.reconfigure(encoding="utf-8")
base=r"D:/steam/steamapps/common/魔女黏糊笔记/"
al=json.load(open(base+"asset/assetList.json",encoding="utf-8-sig"))
print("assetList type",type(al).__name__,len(al))
print("sample",json.dumps(al[0],ensure_ascii=False)[:300])
paths=[a.get("fileLocalURL","") for a in al if isinstance(a,dict)]
c=collections.Counter("/".join(p.split("/")[:3]) for p in paths)
for k,v in c.most_common(40): print(v,k)
print("--- anim-ish")
for p in paths:
    if "nim" in p and not p.endswith(".png") and not p.endswith(".jpg"): print(" ",p)
print("--- asset/json dir")
p=base+"asset/json"
for dirpath,dirs,files in os.walk(p):
    rel=os.path.relpath(dirpath,p)
    if len(files)>0: print(" ",rel,len(files),files[:3])
    if rel.count(os.sep)>2: dirs[:]=[]
