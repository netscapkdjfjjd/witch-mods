import re,sys
sys.stdout.reconfigure(encoding="utf-8")
t=open(r"D:/360/魔女黏糊笔记Mod工作区/Mod源码与发布/WitchQoL/research/reviews_flat.txt",encoding="utf-8").read()
blocks=re.split(r"(?m)^\[(\d+)\] ",t)
print("blocks",(len(blocks)-1)//2)
pats=["黑屏","卡死","卡住","死机","卡了","很卡","有点卡","一卡一卡","卡一下","突然卡","变卡","很慢","好慢","太慢","快一点","加速","速度","等待","等半天","等好久","磨叽","拖沓","墨迹","重复","多余","晃","震","弹字","飘字","伤害数字","数字","特效","粒子","动画","优化","性能","掉帧","流畅","延迟","响应","无响应","未响应","闪退","崩溃"]
for i in range(1,len(blocks),2):
    idx,body=blocks[i],blocks[i+1]
    hit=False
    out=[]
    for kw in pats:
        for m in re.finditer(re.escape(kw),body):
            if kw=="数字" and ("数字" in body[m.start()-3:m.end()+3]) and False: continue
            s=max(0,m.start()-70); e=min(len(body),m.end()+90)
            out.append(f"   [{kw}] ...{body[s:e]}...")
            hit=True
            break
    if hit:
        print(f"[{idx}] "+body.split("\n")[0])
        print("\n".join(out)); print()