import json,sys,os,glob
sys.stdout.reconfigure(encoding="utf-8")
base=r"D:/steam/steamapps/common/魔女黏糊笔记/asset/json/animation/data/"
def summarize(n):
    d=json.load(open(base+f"ani{n}.json",encoding="utf-8-sig"))
    print("=== ani",n,"id",d.get("id"),"totalFrame",d.get("totalFrame"),"isParticle",d.get("isParticle"),"keys",list(d.keys()))
    for k,v in d.items():
        if k in ("layers",):
            print("  layers",len(v))
            for i,l in enumerate(v):
                if isinstance(l,dict):
                    keys=list(l.keys())
                    brief={kk:(l[kk] if isinstance(l[kk],(str,int,float,bool)) or l[kk] is None else (type(l[kk]).__name__+"("+str(len(l[kk]))+")")) for kk in keys if kk not in ("frames","images","imageSources")}
                    print("   L",i,brief)
                    fr=l.get("frames",[]); 
                    if fr: print("      frames",len(fr),"first",str(fr[0])[:160],"last",str(fr[-1])[:160])
                else: print("   L",i,type(l).__name__)
        elif k=="particleData":
            pd=v
            if isinstance(pd,dict):
                for kk,vv in pd.items():
                    s=str(vv); print("   particle.",kk,"=",s[:160])
            else: print("   particleData",str(v)[:300])
        else:
            s=json.dumps(v,ensure_ascii=False); print("  ",k,"=",s[:400])
for n in [1014,1015]: summarize(n)
