import sys,re,json,html
sys.stdout.reconfigure(encoding="utf-8")
p=r"D:/360/魔女黏糊笔记Mod工作区/调研资料/steam-compare-3594590-2597460/rev_raw.txt"
t=open(p,encoding="utf-8",errors="replace").read()
print(len(t)); print(repr(t[:500]))
for kw in ["卡顿","长局","很卡","有点卡","一卡一卡","特效","飘字","伤害数字","重复","动画","卡卡","掉帧"]:
    ms=list(re.finditer(kw,t))
    print(kw,len(ms))
    for m in ms[:5]:
        print("   ...",t[max(0,m.start()-150):m.end()+200].replace("\n"," "))