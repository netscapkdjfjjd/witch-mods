import json,sys,os
sys.stdout.reconfigure(encoding='utf-8',errors='replace')
p=r'D:/360/魔女黏糊笔记Mod工作区/Mod源码与发布/WitchQoL/research/startup-research.json'
d=json.load(open(p,encoding='utf-8'))
print(type(d).__name__,len(d))
if isinstance(d,dict):
    for k,v in list(d.items())[:45]:
        print(str(k)[:120],type(v).__name__, (len(v) if hasattr(v,'__len__') else ''), str(v)[:90].replace('\n',' '))
