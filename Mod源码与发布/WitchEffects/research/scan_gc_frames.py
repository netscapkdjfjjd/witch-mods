import json,sys,collections,os
sys.stdout.reconfigure(encoding="utf-8")
p=r"D:/360/魔女黏糊笔记Mod工作区/Mod源码与发布/WitchPace/diagnostics/click-run.ndjson"
print("size",os.path.getsize(p))
shapes=collections.Counter(); starts=[]; states=collections.Counter()
with open(p,"rb") as f:
    for line in f:
        s=line.decode("utf-8",errors="replace")
        try:o=json.loads(s)
        except:continue
        k=o.get("kind","")
        if k in ("gc_play_start","gc_complete","gc_stop"):
            shapes[(k,o.get("fps"),o.get("totalFrames"),o.get("loop"),o.get("battleState"))]+=1
            if k=="gc_play_start": starts.append((o.get("ts"),o.get("id"),o.get("fps"),o.get("totalFrames"),o.get("loop"),o.get("battleState"),o.get("sid")))
        if "State" in k or k=="battle_snapshot":
            states[(k,o.get("state"),o.get("battleState"))]+=1
print("shapes")
for k,v in shapes.most_common(30): print(v,k)
print("states",states)
print("last start",starts[-5:])
