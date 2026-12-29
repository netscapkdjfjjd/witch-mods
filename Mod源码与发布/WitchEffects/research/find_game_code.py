import re,sys,collections
sys.stdout.reconfigure(encoding="utf-8")
lines=open(r"D:/360/魔女黏糊笔记Mod工作区/Mod源码与发布/WitchQoL/research/decoded_chunks.txt",encoding="utf-8",errors="replace").read().split("\n")
for i in list(range(0,18)):
    print(i+1,lines[i][:180])
print("...")
for pat in ["拼点","骰子","闪避","命运","魔女","黏糊","战败","战斗特效","BattleMgr","Dice","Card","Witch","battleState","GameBattle\b"]:
    hits=[i for i,l in enumerate(lines,1) if re.search(pat,l)]
    print(pat,len(hits),hits[:25])
