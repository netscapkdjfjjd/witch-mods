import sys,os
sys.stdout.reconfigure(encoding="utf-8")
p=r"D:/steam/steamapps/common/魔女黏糊笔记/script.js"
s=open(p,"rb").read().decode("utf-8",errors="replace")
print("HEAD",s[:1200])
print("...TAIL",s[-2200:])
print("eval count",s.count("eval("),"fromCharCode",s.count("fromCharCode"))
g=r"D:/steam/steamapps/common/魔女黏糊笔记/asset/orzi"
print("orzi exists",os.path.exists(g))
if os.path.exists(g):
    for root,dirs,files in os.walk(g):
        print(root,len(files),files[:12])
        if root.count(os.sep)-g.count(os.sep)>2: dirs[:]=[]
