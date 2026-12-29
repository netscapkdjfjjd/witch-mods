import re,sys,collections
sys.stdout.reconfigure(encoding="utf-8")
lines=open(r"D:/360/魔女黏糊笔记Mod工作区/Mod源码与发布/WitchQoL/research/decoded_chunks.txt",encoding="utf-8",errors="replace").read().split("\n")
print("lines",len(lines))
for pat in [r"GameBattleAction\.prototype\.[A-Za-z_]+\s*=",r"GameBattleAction\.[A-Za-z_]+\s*=",r"\.hitResult\s*\(",r"GameBattleAction",r"class GameBattle",r"Witch[A-Z][A-Za-z]+Battle"]:
    hits=[]
    for i,l in enumerate(lines,1):
        if re.search(pat,l): hits.append((i,l.strip()[:200]))
    print("=====",pat,len(hits))
    for i,l in hits[:45]: print(f"{i}: {l}")
