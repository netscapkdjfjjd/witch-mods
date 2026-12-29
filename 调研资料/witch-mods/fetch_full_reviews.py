import urllib.request, urllib.parse, re, html, time, json, os, sys, hashlib, gzip
from collections import Counter
sys.stdout.reconfigure(encoding='utf-8', errors='replace')
BASE=os.path.dirname(os.path.abspath(__file__))
UA={'User-Agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36','Accept-Language':'zh-CN,zh;q=0.9','Accept-Encoding':'gzip','Cookie':'birthtime=568022401; lastagecheckage=1-0-1990; mature_content=1; wants_mature_content=1; Steam_Language=schinese'}
def clean(t):
    t=re.sub(r'<br\s*/?>','\n',t,flags=re.I); t=re.sub(r'<[^>]+>',' ',t); t=html.unescape(t)
    return '\n'.join(re.sub(r'[ \t]+',' ',ln).strip() for ln in t.split('\n') if ln.strip())
def parse_cards(s):
    starts=[m.start() for m in re.finditer(r'<div data-panel="[^"]*" role="button" class="apphub_Card modalContentLink',s)]
    out=[]
    for idx,a in enumerate(starts):
        c=s[a:starts[idx+1] if idx+1<len(starts) else len(s)]
        tm=re.search(r'<div class="apphub_CardTextContent">(.*?)</div>\s*</div>',c,re.S)
        if not tm: continue
        txt=tm.group(1); dm=re.search(r'<div class="date_posted">(.*?)</div>',txt,re.S); date=clean(dm.group(1)) if dm else ''
        if dm: txt=txt.replace(dm.group(0),'')
        body=clean(txt); title_m=re.search(r'<div class="title">(.*?)</div>',c,re.S); hrs=re.search(r'<div class="hours">(.*?)</div>',c,re.S)
        helpful=re.search(r'有\s*([0-9,]+)\s*人觉得这篇评测有价值',c); funny=re.search(r'有\s*([0-9,]+)\s*人觉得这篇评测很欢乐',c)
        url_m=re.search(r'data-modal-content-url="([^"]+)"',c)
        author_url=html.unescape(url_m.group(1)) if url_m else ''
        rid=hashlib.sha1((date+'|'+body+'|'+author_url).encode('utf-8')).hexdigest()[:16]
        out.append({'id':rid,'date':date,'hours':clean(hrs.group(1)) if hrs else '','title':clean(title_m.group(1)) if title_m else '','voted_up':('推荐' in clean(title_m.group(1)) and '不推荐' not in clean(title_m.group(1))) if title_m else None,'helpful':int(helpful.group(1).replace(',','')) if helpful else 0,'funny':int(funny.group(1).replace(',','')) if funny else 0,'text':body,'url':html.unescape(url_m.group(1)) if url_m else ''})
    return out
def fetch(url):
    for attempt in range(5):
        try:
            req=urllib.request.Request(url,headers=UA)
            with urllib.request.urlopen(req,timeout=30) as r:
                b=r.read()
                if b[:2]==b'\x1f\x8b': b=gzip.decompress(b)
                return b.decode('utf-8','replace')
        except Exception as e:
            if attempt==4: raise
            print('retry',attempt+1,type(e).__name__,str(e)[:80],flush=True); time.sleep(1.5*(attempt+1))
def parse_fields(s):
    forms=re.findall(r'<form[^>]+id="MoreContentForm\d+".*?</form>',s,re.S)
    if not forms: return None
    form=forms[-1]
    return dict((html.unescape(n),html.unescape(v)) for n,v in re.findall(r'<input[^>]+name="([^"]+)"[^>]+value="([^"]*)"',form))
all_reviews={}; pages=[]
if os.path.exists(os.path.join(BASE,'reviews_recovered.json')) and '--fresh' not in sys.argv:
    with open(os.path.join(BASE,'reviews_recovered.json'),encoding='utf-8') as f0:
        prev=json.load(f0); all_reviews={x['id']:x for x in prev.get('reviews',[])}; pages=prev.get('pages',[])
for mode in [x for x in sys.argv[1:] if not x.startswith('--')] or ['mostrecent']:
    url='https://steamcommunity.com/app/3265880/reviews/?'+urllib.parse.urlencode({'browsefilter':mode,'p':'1','l':'schinese'})
    try: s=fetch(url)
    except Exception as e: print('ERR init',mode,type(e).__name__,str(e)[:180],flush=True); continue
    for page in range(1,61):
        cards=parse_cards(s); new=0
        for x in cards:
            if x['id'] not in all_reviews:
                x.update({'first_seen_mode':mode,'first_seen_rank':len(all_reviews)+1}); all_reviews[x['id']]=x; new+=1
        pages.append({'mode':mode,'page':page,'cards':len(cards),'new':new,'total':len(all_reviews),'chars':len(s)})
        print('mode',mode,'page',page,'cards',len(cards),'new',new,'total',len(all_reviews),flush=True)
        out={'fetched_at':'2026-12-27 Asia/Shanghai','source':'https://steamcommunity.com/app/3265880/reviews/','pages':pages,'reviews':list(all_reviews.values())}
        with open(os.path.join(BASE,'reviews_recovered.json'),'w',encoding='utf-8') as f: json.dump(out,f,ensure_ascii=False,indent=1)
        if not cards: break
        fields=parse_fields(s)
        if not fields or not fields.get('userreviewscursor'): print('no next cursor'); break
        time.sleep(0.65)
        try: s=fetch('https://steamcommunity.com/app/3265880/homecontent/?'+urllib.parse.urlencode(fields))
        except Exception as e: print('ERR next',mode,page,type(e).__name__,str(e)[:180],flush=True); break
with open(os.path.join(BASE,'reviews_recovered.json'),encoding='utf-8') as f: d=json.load(f)
rs=d['reviews']
print('TOTAL',len(rs),'POS',sum(bool(x['voted_up']) for x in rs),'NEG',sum(not x['voted_up'] for x in rs),'chars',sum(len(x['text']) for x in rs))
print('dates',Counter(x['date'] for x in rs).most_common(20))
