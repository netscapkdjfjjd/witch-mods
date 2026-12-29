import re,sys,collections
sys.stdout.reconfigure(encoding="utf-8")
s=open(r"D:/360/魔女黏糊笔记Mod工作区/Mod源码与发布/WitchQoL/research/decoded_chunks.txt",encoding="utf-8",errors="replace").read()
for term in ["CustomGame","customGame","GameLoop","Dice","dice","Card","card","HandCard","BattleE","BattleManager","CustomBattle","BattleFSM","回合","抽牌","出牌","手牌","敌人","伤害","血量","攻击"]:
    print(term,len(list(re.finditer(re.escape(term),s))))
# CustomGame occurrences line nos
for i,l in enumerate(s.split("\n"),1):
    if "CustomGame" in l: print(i,l.strip()[:200])
