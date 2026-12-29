import json,sys,io,time
sys.stdout.reconfigure(encoding="utf-8")
p=r"D:/360/魔女黏糊笔记Mod工作区/Mod源码与发布/WitchQoL/research/startup-research.json"
t=time.time()
raw=open(p,"rb").read()
print("head",raw[:120])
try:
    d=json.loads(raw); print("load",time.time()-t)
    if isinstance(d,dict):
        for k,v in list(d.items())[:60]:
            desc=type(v).__name__
            try: desc+=" len="+str(len(v))
            except: pass
            print(" ",repr(k)[:100],desc)
            if isinstance(v,dict): print("      subkeys:",list(v.keys())[:20])
    else: print(type(d),len(d))
except Exception as e:
    print("err",repr(e))
    print(raw[:400])
print("assetList head:",open(r"D:/steam/steamapps/common/魔女黏糊笔记/asset/assetList.json","rb").read()[:120])
