import json,sys
sys.stdout.reconfigure(encoding='utf-8',errors='replace')
j=json.load(open(r'D:\360\魔女黏糊笔记Mod工作区\调研资料\steam-compare-3594590-2597460\witch_reviews_all.json',encoding='utf-8'))
r=j['reviews']
print('N',len(r),'stats',j['stats'])
print('=== ALL UNIQUE SORTED BY HELPFUL ===')
for i,x in enumerate(sorted(r,key=lambda x:(-x['helpful'],-x['funny']))):
    print(f"#{i+1} {x['date']} | {x['title']} | {x['hours']} | helpful {x['helpful']} funny {x['funny']} | chars {len(x['text'])} | id {x['id']}")
    print('   ',x['text'][:430].replace('\n',' / '))