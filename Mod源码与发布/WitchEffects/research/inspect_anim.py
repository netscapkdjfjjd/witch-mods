import json,sys,os,zipfile,zlib
sys.stdout.reconfigure(encoding="utf-8")
base=r"D:/steam/steamapps/common/魔女黏糊笔记/asset/json/animation/data/"
for n in ["ani1014.json","ani1015.json","ani1001.json","ani2001.json"]:
    p=base+n
    print("==",n,os.path.exists(p),os.path.getsize(p) if os.path.exists(p) else "")
    if os.path.exists(p):
        raw=open(p,"rb").read()
        print("  head",raw[:60])
        try:
            d=json.loads(raw); print("  JSON keys",list(d.keys())[:30])
        except Exception as e: print("  not plain json",e)
p=r"D:/steam/steamapps/common/魔女黏糊笔记/asset/json/animation/animationList.json"
raw=open(p,"rb").read(); print("animList head",raw[:100],len(raw))
