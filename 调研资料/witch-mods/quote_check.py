import json,sys
from collections import Counter
sys.stdout.reconfigure(encoding='utf-8',errors='replace')
d=json.load(open(r'D:/360/魔女黏糊笔记Mod工作区/调研资料/witch-mods/reviews_recovered.json',encoding='utf-8'))
rs=d['reviews']
for ref in ['R052','R144','R172','R215','R181','R202','R264','R105','R240','R047','R009','R135']:
    r=next(x for x in rs if x.get('ref')==ref)
    print('\n###',ref,r['title'],r['date'],r['hours'],'helpful',r['helpful'])
    print(r['text'])
ls=sorted(len(r['text']) for r in rs)
print('\nRANGE',rs[0]['ref'],rs[0]['date'],rs[-1]['ref'],rs[-1]['date'])
print('UP',Counter(r['voted_up'] for r in rs)); print('COUNT',len(ls),'CHARS',sum(ls),'MEDIAN',ls[len(ls)//2],'TOPKEYS',list(d.keys()))