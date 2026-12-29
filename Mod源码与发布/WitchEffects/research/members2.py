import re,sys
sys.stdout.reconfigure(encoding="utf-8")
lines=open(r"D:/360/魔女黏糊笔记Mod工作区/Mod源码与发布/WitchQoL/research/decoded_chunks.txt",encoding="utf-8",errors="replace").read().split("\n")
print("== GameBattleAction assignments")
for i,l in enumerate(lines,1):
    if re.match(r"^\s*GameBattleAction\.[\w$]+ = ",l): print(i,l.strip()[:140])
print("== GCAnimation members 62262-63030")
for i in range(62261,63030):
    l=lines[i]
    if re.match(r"^\s*(__proto\.|GCAnimation\.)",l): print(i+1,l.strip()[:150])
print("== around GCAnimation start")
print("\n".join(f"{i+1}: {lines[i][:220]}" for i in range(62261,62280)))