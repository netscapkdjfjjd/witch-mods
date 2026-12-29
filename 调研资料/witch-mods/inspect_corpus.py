import json,sys,collections,os,re
sys.stdout.reconfigure(encoding="utf-8",errors="replace")
paths=[r"D:/360/魔女黏糊笔记Mod工作区/调研资料/steam-compare-3594590-2597460/witch_reviews_all.json"]
for p in paths:
 j=json.load(open(p,encoding="utf-8")); r=j["reviews"]
 print("path",p,"keys",list(j),"n",len(r),"stats",j.get("stats"))
 print("voted",collections.Counter(str(x.get("voted_up")) for x in r),"modes",collections.Counter(x.get("first_seen_mode") for x in r))
 print("text chars",sum(len(x.get("text","")) for x in r),"empty",sum(not x.get("text","") for x in r))
 print("first,last",[(x["id"],x["date"],len(x["text"])) for x in r[:2]+r[-2:]])
flat=open(r"D:/360/魔女黏糊笔记Mod工作区/Mod源码与发布/WitchQoL/research/reviews_flat.txt",encoding="utf-8").read()
print("flat chars",len(flat),"lines",flat.count(chr(10))+1,"headers",len(re.findall(r"^\[\d+\] ",flat,re.M)))
print(flat[-1500:])