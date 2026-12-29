import re,sys
sys.stdout.reconfigure(encoding="utf-8")
p=r"D:/360/魔女黏糊笔记Mod工作区/Mod源码与发布/WitchQoL/research/decoded_chunks.txt"
lines=open(p,encoding="utf-8",errors="replace").read().split("\n")
def scan(pat,limit=120,width=200,flags=0):
    print("=====",pat)
    n=0
    for i,l in enumerate(lines,1):
        if re.search(pat,l,flags):
            print(f"{i}: {l.strip()[:width]}")
            n+=1
            if n>=limit: print("...more"); break
    print("count shown",n)
scan(r"showDamage")
scan(r"GameFunction\.shake\s*\(")
scan(r"gcImageShake|imageShake|ImageShake")
scan(r"gcCamera|CameraShake|shakeCamera|camera\.offset",80)
scan(r"game\.shake|Game\.shake|playShake|\.shake\(",80)
