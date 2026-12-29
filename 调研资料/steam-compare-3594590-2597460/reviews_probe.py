import sys, json, urllib.request, urllib.parse, gzip, re
UA={'User-Agent':'Mozilla/5.0','Accept-Language':'zh-CN,zh;q=0.9,en;q=0.8'}
def get(url):
    req=urllib.request.Request(url,headers=UA)
    with urllib.request.urlopen(req,timeout=30) as r:
        b=r.read()
        if r.headers.get('Content-Encoding')=='gzip': b=gzip.decompress(b)
        return b.decode('utf-8','replace')
import datetime
def dt(t): return datetime.datetime.fromtimestamp(t,datetime.timezone.utc).strftime('%Y-%m-%d')
for appid in ['3594590','2597460']:
    print('################',appid,'################')
    for flt in ['all','recent']:
        url='https://store.steampowered.com/appreviews/'+appid+'?json=1&language=all&purchase_type=all&filter='+flt+'&num_per_page=100'
        try:
            raw=get(url)
            print('filter',flt,'first80',repr(raw[:80]))
            j=json.loads(raw)
            print('success',j.get('success'),'summary',json.dumps(j.get('query_summary'),ensure_ascii=False))
            revs=j.get('reviews',[])
            print('returned',len(revs),'range',dt(revs[-1]['timestamp_created'])+' .. '+dt(revs[0]['timestamp_created']) if revs else '')
            if flt=='all':
                for label,voted in [('POS',True),('NEG',False)]:
                    sel=[v for v in revs if v.get('voted_up')==voted]
                    sel.sort(key=lambda v:(v.get('votes_up',0),v.get('weighted_vote_score',0)),reverse=True)
                    for v in sel[:6 if voted else 8]:
                        txt=re.sub(r'\s+',' ',v.get('review','')).strip()
                        print(' [',label,'help=',v.get('votes_up'),'hrs=',round(v.get('author',{}).get('playtime_forever',0)/60,1),'reviewhrs=',round(v.get('author',{}).get('playtime_at_review',0)/60,1),'date=',dt(v['timestamp_created']),'lang=',v.get('language'),'steam=',v.get('steam_purchase'),']',txt[:520])
            else:
                sel=sorted(revs,key=lambda v:v.get('timestamp_created',0),reverse=True)
                pos=[v for v in sel if v.get('voted_up')]; neg=[v for v in sel if not v.get('voted_up')]
                print('recent sample pos',len(pos),'neg',len(neg),'latest',dt(sel[0]['timestamp_created']))
                for v in neg[:10]:
                    txt=re.sub(r'\s+',' ',v.get('review','')).strip()
                    print(' [RECENT NEG',dt(v['timestamp_created']),'hrs=',round(v.get('author',{}).get('playtime_forever',0)/60,1),'lang=',v.get('language'),'help=',v.get('votes_up'),']',txt[:360])
                for v in pos[:5]:
                    txt=re.sub(r'\s+',' ',v.get('review','')).strip()
                    print(' [RECENT POS',dt(v['timestamp_created']),'hrs=',round(v.get('author',{}).get('playtime_forever',0)/60,1),'lang=',v.get('language'),'help=',v.get('votes_up'),']',txt[:300])
        except Exception as e:
            print('ERR',flt,type(e).__name__,str(e)[:200])