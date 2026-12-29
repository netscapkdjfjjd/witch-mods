import re,sys
sys.stdout.reconfigure(encoding="utf-8")
t=open(r"D:/360/魔女黏糊笔记Mod工作区/Mod源码与发布/WitchQoL/research/decoded_chunks.txt",encoding="utf-8",errors="replace").read()
print("len",len(t),"lines",t.count("\n"))
pats=["Damage","damage","Popup","popup","Shake","shake","Particle","particle","Flash","flash","Tween","tween","Effect","effect","Motion","motion"]
for p in pats:
    ms=list(re.finditer(p,t))
    print(p,len(ms))
# class / function definitions summary
classes=re.findall(r"(?m)^\s*(?:var |let |const )?([A-Za-z_$][\w$]*)\s*=\s*\(function \(_super\)|^\s*var ([A-Za-z_$][\w$]*) = /\(function \(_super\)",t)
print("classes matched",len(classes))
for p in ["Damage","Number","Popup","Shake","Flash","Particle","Effect","Motion","ShakeEffect","ScreenEffect"]:
    rs=re.findall(r"(?m)^(?:var|function|class) [^\n]*"+p+"[^\n]*",t)
    print("--decl",p,len(rs)); print("\n".join(rs[:30]))