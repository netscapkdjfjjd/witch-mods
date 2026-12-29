import json,sys,re,collections,os
sys.stdout.reconfigure(encoding='utf-8',errors='replace')
BASE=os.path.dirname(os.path.abspath(__file__))
d=json.load(open(os.path.join(BASE,'reviews_recovered.json'),encoding='utf-8')); rs=d['reviews']
# stable immutable evidence numbers R001..R273 in recovered snapshot order (newest->oldest as paginated)
for i,x in enumerate(rs,1):
    x['ref']=f'R{i:03d}'
    x['flat_index']=i-1
out=[]
for x in rs:
    out.append(f"[{x['ref'].replace('R','')}] {x['ref']} | {x['title']} | {x['hours']} | 赞{x['helpful']} 笑{x['funny']} | {x['date']}\n{x['text']}\n")
open(os.path.join(BASE,'reviews_273_flat.txt'),'w',encoding='utf-8').write('\n'.join(out))
json.dump(d,open(os.path.join(BASE,'reviews_recovered.json'),'w',encoding='utf-8'),ensure_ascii=False,indent=1)
print('n',len(rs),'voted',collections.Counter(x['title'] for x in rs),'helpful',sum(x['helpful'] for x in rs))
lens=sorted(len(x['text']) for x in rs)
print('chars',sum(lens),'min/median/p90/p95/max',lens[0],lens[len(lens)//2],lens[int(len(lens)*.9)],lens[int(len(lens)*.95)],lens[-1])
for th in [0,5,10,20,40,80,160,320,640,1280]: print('len >',th,sum(n>th for n in lens))
print('HELPFUL TOP')
for x in sorted(rs,key=lambda x:-x['helpful'])[:15]: print(x['ref'],x['helpful'],x['funny'],x['hours'],x['date'],x['text'][:70])
# overlap with frozen 47-review excerpt
old=open(r'D:/360/魔女黏糊笔记Mod工作区/Mod源码与发布/WitchQoL/research/reviews_flat.txt',encoding='utf-8').read(); blocks=re.findall(r'^\[(\d+)\] .*?\n(.*?)(?=\n\[|\Z)',old,re.M|re.S)
oldtexts={re.sub(r'\s+',' ',b).strip()[:42] for _,b in blocks}
newtexts={re.sub(r'\s+',' ',x['text']).strip()[:42] for x in rs}
print('old blocks',len(blocks),'exact prefix matches',len(oldtexts&newtexts),'old missing',len(oldtexts-newtexts))
print('missing examples',list(oldtexts-newtexts)[:5])
