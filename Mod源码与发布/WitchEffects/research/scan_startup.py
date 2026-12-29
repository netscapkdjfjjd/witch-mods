import json,sys,re,collections
sys.stdout.reconfigure(encoding="utf-8")
p=r"D:/360/魔女黏糊笔记Mod工作区/Mod源码与发布/WitchQoL/research/startup-research.json"
data=json.load(open(p,encoding="utf-8"))
print(type(data),len(data))
ks=list(data.keys())
custom=[k for k in ks if "/custom/" in k]
print("custom",len(custom))
for k in custom[:12]:
    v=data[k]; print(k,type(v).__name__, (str(v)[:320]).replace("\n","\\n"))
print("other samples")
for k in ks[:15]:
    v=data[k]; print(k,type(v).__name__, (str(v)[:120]).replace("\n","\\n"))
# search values
for term in ["showDamage","GameBattleAction","calculationHitResult","GameFunction.shake","shake(","gameSpeed","damageUI","1014"]:
    hitkeys=[];occ=0
    for k,v in data.items():
        s=v if isinstance(v,str) else json.dumps(v,ensure_ascii=False)
        c=s.count(term)
        if c: occ+=c;hitkeys.append((c,k))
    hitkeys.sort(reverse=True)
    print("TERM",term,"occ",occ,"keys",len(hitkeys),hitkeys[:12])
