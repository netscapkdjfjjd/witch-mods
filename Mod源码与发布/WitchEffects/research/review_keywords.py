import re,sys
sys.stdout.reconfigure(encoding="utf-8")
text=open(r"D:/360/魔女黏糊笔记Mod工作区/Mod源码与发布/WitchQoL/research/reviews_flat.txt",encoding="utf-8",errors="replace").read()
parts=re.split(r"(?m)^(?=\[\d+\] )",text)
print("entries",len(parts)-1)
terms=["卡顿","掉帧","帧","延迟","缓慢","太慢","变慢","动画","特效","抖动","震动","晃","眩晕","眼花","数字","飘字","弹出","重复","加载","流畅","优化","卡死","闪退","无响应","内存","发热","耗电","反应慢","反应","停顿","一卡一卡","拖沓","加速","倍速","跳过"]
for part in parts:
    if not part.strip(): continue
    head=part.split("\n",1)[0]
    m=re.match(r"\[(\d+)\]",part)
    hits=[]
    for t in terms:
        for mm in re.finditer(re.escape(t),part):
            a=max(0,mm.start()-38); b=min(len(part),mm.end()+50)
            sn=part[a:b].replace("\n"," ")
            hits.append((t,sn))
    if hits:
        print("\n###",head[:120])
        seen=set()
        for t,sn in hits[:14]:
            if sn in seen: continue
            seen.add(sn); print("  ["+t+"]",sn)
