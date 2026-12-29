import json,os,re
d=json.load(open(r'D:\360\魔女黏糊笔记Mod工作区\调研资料\steam-compare-3594590-2597460\witch_reviews_all.json',encoding='utf-8'))
out=[]
for i,r in enumerate(d['reviews']):
    txt=re.sub(r'\s+',' ',str(r.get('text') or ''))
    out.append(f"[{i:02}] {'推荐' if r.get('voted_up') else '不推荐'} | {r.get('hours')} | 赞{r.get('helpful')} 笑{r.get('funny')} | {r.get('title')} | {r.get('date')}\n{txt}\n")
open('research/reviews_flat.txt','w',encoding='utf-8').write('\n'.join(out))
print('chars',sum(len(x) for x in out))