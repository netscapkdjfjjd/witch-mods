import re,sys
sys.stdout.reconfigure(encoding="utf-8")
lines=open(r"D:/360/魔女黏糊笔记Mod工作区/Mod源码与发布/WitchQoL/research/decoded_chunks.txt",encoding="utf-8",errors="replace").read().split("\n")
for pat in [r"[Dd]amage", r"[Ss]hake", r"飘字|飘血|跳字|伤害数字|震屏|震动|抖动|摇晃|震動"]:
    print("=====",pat)
    cnt=0
    for i,l in enumerate(lines,1):
        for m in re.finditer(pat,l):
            s=max(0,m.start()-80); e=min(len(l),m.end()+110)
            print(f"{i}: ...{l[s:e]}...")
            cnt+=1
            break
    print("lines matched",cnt)