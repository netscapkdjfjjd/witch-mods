import sys, json, urllib.request, urllib.parse, time, os
from collections import Counter
sys.stdout.reconfigure(encoding='utf-8', errors='replace')
UA={'User-Agent':'Mozilla/5.0','Accept-Language':'zh-CN,zh;q=0.9,en;q=0.8'}
APP='3265880'
BASE=os.path.dirname(os.path.abspath(__file__))
def fetch(flt):
    cursor='*'; out=[]; summary=None; seen=set(); page=0
    while page<12:
        params={'json':1,'language':'all','type':'all','purchase_type':'all','filter':flt,'num_per_page':100,'review_type':'all'}
        if cursor and cursor!='*': params['cursor']=cursor
        url='https://store.steampowered.com/appreviews/'+APP+'?'+urllib.parse.urlencode(params)
        try:
            with urllib.request.urlopen(urllib.request.Request(url,headers=UA),timeout=35) as r: j=json.loads(r.read().decode('utf-8','replace'))
        except Exception as e:
            print('ERR page',page,type(e).__name__,str(e)[:180]); time.sleep(2); continue
        if not j.get('success'): print('UNSUCCESS',j); break
        if summary is None: summary=j.get('query_summary')
        revs=j.get('reviews',[]); page+=1; new=0
        for v in revs:
            rid=(v.get('recommendationid') or v.get('review','')[:60])
            if rid not in seen: seen.add(rid); out.append(v); new+=1
        print('fetch',flt,'page',page,'got',len(revs),'new',new,'total',len(out),'cursor',str(j.get('cursor'))[:35],flush=True)
        nc=j.get('cursor')
        if not revs or new==0 or not nc or nc==cursor: break
        cursor=nc; time.sleep(0.7)
    with open(os.path.join(BASE,'witch_reviews_'+flt+'.json'),'w',encoding='utf-8') as f: json.dump({'summary':summary,'reviews':out},f,ensure_ascii=False,indent=1)
    print('DONE',flt,len(out),'summary',json.dumps(summary,ensure_ascii=False))
    return out
for flt in ['all','recent']: fetch(flt)