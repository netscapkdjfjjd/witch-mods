import re,sys
sys.stdout.reconfigure(encoding="utf-8")
t=open(r"D:/360/魔女黏糊笔记Mod工作区/Mod源码与发布/WitchQoL/research/reviews_flat.txt",encoding="utf-8").read()
blocks=re.split(r"(?m)^\[(\d+)\] ",t)
kws=["卡顿","卡卡的","掉帧","帧数","帧率","延迟","特效","震动","震屏","数字","粒子","流畅","优化","长局","时间久","慢死","很慢","变慢","重影","弹出","刷屏","动画","PPT","fps","FPS","内存","闪退","未响应","加载","晃","抖"]
for i in range(1,len(blocks),2):
    idx,body=blocks[i],blocks[i+1]
    for kw in kws:
        m=re.search(re.escape(kw),body)
        if m:
            s=max(0,m.start()-110); e=min(len(body),m.end()+130)
            print(f"[{idx}] {kw}: ...{body[s:e]}...")
            print()
    