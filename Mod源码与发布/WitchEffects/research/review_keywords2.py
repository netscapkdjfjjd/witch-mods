import re,sys
sys.stdout.reconfigure(encoding="utf-8")
text=open(r"D:/360/魔女黏糊笔记Mod工作区/Mod源码与发布/WitchQoL/research/reviews_flat.txt",encoding="utf-8",errors="replace").read()
parts=[p for p in re.split(r"(?m)^(?=\[\d+\] )",text) if p.strip()]
terms=["卡顿","很卡","好卡","太卡","变卡","一卡","卡住","卡死","卡了","卡着","卡在","会卡","有点卡","掉帧","帧数","延迟","太慢","好慢","很慢","就慢","变慢","磨叽","墨迹","太拖","拖沓","拖时间","太久","等很久","重复","反复","动画","特效","抖动","晃","震","眼","花里胡哨","拖累","内存","cpu","gpu","风扇","流畅","优化"]
for part in parts:
    head=part.split("\n",1)[0]
    hits=[]
    for t in terms:
        for mm in re.finditer(re.escape(t),part,re.I):
            a=max(0,mm.start()-42); b=min(len(part),mm.end()+52)
            sn=part[a:b].replace("\n"," ")
            if sn not in hits: hits.append((t,sn))
    if hits:
        print("\n###",head[:110])
        for t,sn in hits[:16]: print("  ["+t+"]",sn)
print("\nDONE")
