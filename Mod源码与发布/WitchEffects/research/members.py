import re,sys
sys.stdout.reconfigure(encoding="utf-8")
lines=open(r"D:/360/魔女黏糊笔记Mod工作区/Mod源码与发布/WitchQoL/research/decoded_chunks.txt",encoding="utf-8",errors="replace").read().split("\n")
def members(a,b):
    for i in range(a-1,b):
        l=lines[i]
        m=re.match(r"^\s*(?:__proto|([A-Za-z_$][\w$]*))\.([\w$]+) = (function|\{)",l)
        if m and (l.strip().startswith("__proto.") or (m.group(1) and m.group(1)==clsname)):
            print(f"{i+1}: {l.strip()[:160]}")
        elif re.match(r"^\s*(?:this\.)?([\w$]+)\(\);\s*$",l) and "function" not in l:
            pass
for clsname in ["GCAnimation","GameBattleAction","GameBattle","GameBattleData"]:
    start=None
    for i,l in enumerate(lines):
        if re.match(r"^var "+clsname+r" = \(function",l) or re.match(r"^var "+clsname+r" = /\*\* @class \*/ \(function",l): start=i+1;break
    print("=====",clsname,start)
    if start:
        end=start+1
        while end<len(lines) and not re.match(r"^\(function \(_super\)|^var [A-Za-z_$][\w$]* = ",lines[end-1]): end+=1
        # find closing by next top-level var or }()); at col 0
        end=start
        while end<len(lines) and not lines[end].startswith("}());"): end+=1
        print("range",start,end+1)
        for i in range(start-1,end+1):
            l=lines[i]
            m=re.match(r"^\s*(?:__proto|"+clsname+r")\.([\w$]+) = (function|\{)",l)
            if m: print(f"{i+1}: {l.strip()[:150]}")