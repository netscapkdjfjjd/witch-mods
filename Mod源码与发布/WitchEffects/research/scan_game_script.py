import re,sys,os
sys.stdout.reconfigure(encoding="utf-8")
p=r"D:/steam/steamapps/common/魔女黏糊笔记/script.js"
b=open(p,"rb").read()
print("size",len(b),"head",repr(b[:300]))
s=b.decode("utf-8",errors="replace")
print("lines",s.count("\n")+1)
for term in ["showDamage","GameBattleAction","GameBattle","GCAnimation","拼点","骰子","闪避","命运","战败","gcImageShake","GameFunction.shake","damageUI","battleState","GameUI.load","1014","1015","shake","WitchPace"]:
    idxs=[m.start() for m in re.finditer(re.escape(term),s)]
    print("TERM",term,len(idxs))
    for pos in idxs[:4]:
        print("   ",pos,repr(s[max(0,pos-70):pos+100]))
