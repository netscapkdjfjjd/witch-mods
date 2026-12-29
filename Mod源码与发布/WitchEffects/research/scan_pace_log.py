import json,sys,collections,os
sys.stdout.reconfigure(encoding="utf-8")
p=r"D:/360/魔女黏糊笔记Mod工作区/Mod源码与发布/WitchPace/diagnostics/click-run.ndjson"
print("size",os.path.getsize(p))
shown=collections.Counter()
with open(p,"rb") as f:
    for line in f:
        s=line.decode("utf-8",errors="replace")
        try:o=json.loads(s)
        except:continue
        k=o.get("kind","")
        if k in ("gc_play_start","gc_stop","gc_complete") and shown[k]<8:
            shown[k]+=1; print(k,s[:700])
        if any(w in s.lower() for w in ("damage","showdamage","animation.applied","mode.changed")) and shown["other"]<15:
            shown["other"]+=1; print("OTHER",s[:500])
print(shown)
