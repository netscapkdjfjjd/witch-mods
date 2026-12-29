import re,sys
sys.stdout.reconfigure(encoding="utf-8")
lines=open(r"D:/360/魔女黏糊笔记Mod工作区/Mod源码与发布/WitchQoL/research/decoded_chunks.txt",encoding="utf-8",errors="replace").read().split("\n")
starts=[(i,l[:90]) for i,l in enumerate(lines,1) if re.match(r"^var [A-Za-z_$][\w$]* = ",l)]
for target in (60039,62262):
    nxt=next((i,t) for i,t in starts if i>target)
    print("class start",target,"next top-level var at",nxt)
    mathhits=[i for i in range(target,nxt[0]) if "Math.random" in lines[i-1]]
    print("  Math.random lines inside:",mathhits)
# methods of GCAnimation containing play/dispose/load and any direct random?
end=next(i for i,t in starts if i>62262)
for i in range(62262,end):
    l=lines[i-1]
    if "GCAnimation.prototype." in l and any(k in l for k in [".play =",".update =",".event =",".dispose =",".load ="]):
        print(" method",i,l.strip()[:120])
print("GCAnimation outside plain-line gap:",end-62262,lines[end-1][:90])
