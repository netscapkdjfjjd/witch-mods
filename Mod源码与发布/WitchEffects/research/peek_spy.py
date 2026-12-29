import sys,os,re,collections
sys.stdout.reconfigure(encoding="utf-8")
p=r"D:/360/魔女黏糊笔记Mod工作区/Mod源码与发布/WitchPace/diagnostics/click-spy.ndjson"
print("size",os.path.getsize(p))
f=open(p,"rb")
for i in range(4):
    l=f.readline()
    print("line",i,len(l),l[:900].decode("utf-8",errors="replace"))
f.close()
