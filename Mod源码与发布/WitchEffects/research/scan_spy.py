import sys,os,json,collections,re
sys.stdout.reconfigure(encoding="utf-8")
p=r"D:/360/魔女黏糊笔记Mod工作区/Mod源码与发布/WitchPace/diagnostics/click-spy.ndjson"
size=os.path.getsize(p); print("size",size,flush=True)
cnt=collections.Counter(); samples={}; raw_hits=collections.Counter()
with open(p,"rb") as f:
    for line in f:
        low=line.lower()
        for t in [b"showdamage",b"damageui",b"calculationhitresult",b"1014",b"1015",b"shake",b"gamebattleaction"]:
            if t in low: raw_hits[t.decode()]+=1
        try:o=json.loads(line)
        except: cnt["bad"]+=1; continue
        k=o.get("kind",""); cnt[k]+=1
        if k not in samples and len(samples)<30: samples[k]=line[:380].decode("utf-8",errors="replace")
print("kinds",cnt.most_common(40)); print("raw_hits",raw_hits)
for k,v in list(samples.items())[:22]: print(k,v[:300])
