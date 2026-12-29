import json,sys
sys.stdout.reconfigure(encoding='utf-8',errors='replace')
d=json.load(open(r'D:/360/魔女黏糊笔记Mod工作区/调研资料/witch-mods/reviews_recovered.json',encoding='utf-8')); rs=d['reviews']
print('TOPKEYS',list(d.keys()),'REC',list(rs[0].keys()))
for k,v in d.items():
    if k!='reviews': print(k,str(v)[:600])
refs=[47,9,105,181,264,52,144,155,202,212,240,215,172,135]
for i in refs:
    x=rs[i-1]
    print(f"\n===== R{i:03d} {x['title']} {x['hours']} {x['date']} =====")
    print(x['text'])
