import json,sys,collections
sys.stdout.reconfigure(encoding='utf-8',errors='replace')
j=json.load(open(r'D:\360\魔女黏糊笔记Mod工作区\调研资料\steam-compare-3594590-2597460\witch_reviews_all.json',encoding='utf-8'))
r=j['reviews']; known={'30fee8a5960cfd5a','9dbff96ca28310f8','fa6ebd1d841dae7e','3e8b771414ff7130','851383bc91a533bd','a52851c2a4562d90','a120366cc7fae8e5','b25e0df0836bf9b2','c56d03532e150dd6','c1d94011bbe12ba6','6036b9e51d0660d1','843bd7f5099b4ec7','38778ad41d9385e3','75ca80b7af0952a8','7fb5ca521f0b9ce9','60f65ce2788d8d2e','46bd56483a463dbf','4eb9cf4f54184654','173c8a7bebe4b5c4','7c554863b127c5ba'}
print('=== NEW REVIEWS NOT IN FIRST 20 ===')
order=['pos_top','neg_top','pos_recent','neg_recent','pos_funny','neg_funny']
for mode in order:
    sel=[x for x in r if x['first_seen_mode']==mode and x['id'] not in known]
    print('#####',mode,len(sel))
    for x in sel:
        print(f"--- {x['date']} | {x['title']} | {x['hours']} | helpful {x['helpful']} funny {x['funny']} | chars {len(x['text'])}")
        print(x['text'][:780].replace('\n',' / '))
print('=== YEAR COUNTS IN SAMPLE ===')
def year(d):
    if '2024 年' in d: return '2024'
    if '2025 年' in d: return '2025'
    return '2026(no year shown, recent view)'
for mode in ['all_top','all_recent','pos_top','neg_top','pos_recent','neg_recent','pos_funny','neg_funny']:
    sel=[x for x in r if x['first_seen_mode']==mode]
    print(mode,'n',len(sel),'pos',sum(x['voted_up'] for x in sel),'neg',sum(not x['voted_up'] for x in sel),'years',dict(collections.Counter(year(x['date']) for x in sel)),'helpfulmax',max((x['helpful'] for x in sel),default=0))
print('=== TEXT FLAGS IN SAMPLE 47 ===')
for kw in ['mod','Mod','MOD','模组','工坊','死','跑路','更新','BUG','Bug','bug','卡死','卡顿','闪退','简单','难度','剧情','CG','cg','瑟瑟','色色','抄袭','random','随机','平衡','画风','可爱','便宜','退款','未来','期待']:
    m=[x for x in r if kw in x['text']]; print(kw,len(m),'pos',sum(x['voted_up'] for x in m),'neg',sum(not x['voted_up'] for x in m))