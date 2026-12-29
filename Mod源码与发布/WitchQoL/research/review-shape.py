import json,os
p=r'D:\360\魔女黏糊笔记Mod工作区\调研资料\steam-compare-3594590-2597460\witch_reviews_all.json'
d=json.load(open(p,encoding='utf-8'))
print(type(d),d.keys(),d.get('fetched_at'),d.get('stats'))
rs=d['reviews']; print(len(rs)); print(rs[0].keys())
for i,r in enumerate(rs[:4]): print(i,r.get('voted_up'),r.get('hours'),r.get('title'),str(r.get('text'))[:250].replace('\n',' / '))