import re,sys
sys.stdout.reconfigure(encoding="utf-8")
lines=open(r"D:/360/魔女黏糊笔记Mod工作区/Mod源码与发布/WitchQoL/research/decoded_chunks.txt",encoding="utf-8",errors="replace").read().split("\n")
decls=[]
for i,l in enumerate(lines,1):
    m=re.match(r"^var ([A-Za-z_$][\w$]*) = /\*\* @class \*/ \(function",l) or re.match(r"^var ([A-Za-z_$][\w$]*) = \(function",l) or re.match(r"^var ([A-Za-z_$][\w$]*) = /\*\* @class \*/ \(function \(_super\)",l)
    if m: decls.append((i,m.group(1)))
print("classes",len(decls))
kw=["Damage","Number","Hp","HP","Hurt","Hit","Shake","Shake","Flash","Blur","Effect","Particle","Battle","Anim","Avatar","Buff","Popup","Float","Text","Screen","Camera","Shake","Shake"]
seen=set()
for i,n in decls:
    if any(k.lower() in n.lower() for k in ["damage","number","hp","hurt","hit","shake","flash","blur","effect","particle","battle","anim","avatar","buff","popup","float","screen","camera","tween","bloom","glow","fade","vibrat","emitter",]) or re.search(r"(?i)(num|txt|text|label)",n):
        print(i,n)