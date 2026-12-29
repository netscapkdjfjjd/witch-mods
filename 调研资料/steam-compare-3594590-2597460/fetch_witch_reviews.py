import urllib.request,re,html,time,json,os,sys,hashlib
from collections import Counter
sys.stdout.reconfigure(encoding='utf-8',errors='replace')
BASE=os.path.dirname(os.path.abspath(__file__))
UA={'User-Agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36','Accept-Language':'zh-CN,zh;q=0.9','Cookie':'birthtime=568022401; lastagecheckage=1-0-1990; mature_content=1; wants_mature_content=1; Steam_Language=schinese'}
def clean(t):
    t=re.sub(r'<br\s*/?>','\n',t,flags=re.I); t=re.sub(r'<[^>]+>',' ',t); t=html.unescape(t)
    return '\n'.join(re.sub(r'[ \t]+',' ',ln).strip() for ln in t.split('\n') if ln.strip())
def parse_page(s):
    starts=[m.start() for m in re.finditer(r'<div data-panel="[^"]*" role="button" class="apphub_Card modalContentLink',s)]
    out=[]
    for idx,a in enumerate(starts):
        c=s[a:starts[idx+1] if idx+1<len(starts) else len(s)]
        tm=re.search(r'<div class="apphub_CardTextContent">(.*?)</div>\s*</div>',c,re.S)
        if not tm: continue
        txt=tm.group(1); dm=re.search(r'<div class="date_posted">(.*?)</div>',txt,re.S); date=clean(dm.group(1)) if dm else ''
        if dm: txt=txt.replace(dm.group(0),'')
        title=re.search(r'<div class="title">(.*?)</div>',c,re.S); hrs=re.search(r'<div class="hours">(.*?)</div>',c,re.S)
        helpful=re.search(r'有\s*([0-9,]+)\s*人觉得这篇评测有价值',c); funny=re.search(r'有\s*([0-9,]+)\s*人觉得这篇评测很欢乐',c)
        # stable-ish identity independent of dynamic award markup
        rid=hashlib.sha1((date+'|'+clean(txt)).encode('utf-8')).hexdigest()[:16]
        out.append({'id':rid,'date':date,'hours':clean(hrs.group(1)) if hrs else '','title':clean(title.group(1)) if title else '','voted_up':('推荐' in clean(title.group(1)) and '不推荐' not in clean(title.group(1))) if title else None,'helpful':int(helpful.group(1).replace(',','')) if helpful else 0,'funny':int(funny.group(1).replace(',','')) if funny else 0,'text':clean(txt),'has_dev_reply_marker':bool(re.search(r'开发者回复|开发人员回复|Developer Response',c,re.I)),'comments_markup':re.findall(r'class="apphub_CardCommentCount[^"]*"[^>]*>([^<]+)',c)})
    return out
all_reviews={}; stats=[]
variants=[('all_top','reviews/?browsefilter=toprated'),('all_recent','reviews/?browsefilter=mostrecent'),('pos_top','positivereviews/?browsefilter=toprated'),('neg_top','negativereviews/?browsefilter=toprated'),('pos_recent','positivereviews/?browsefilter=mostrecent'),('neg_recent','negativereviews/?browsefilter=mostrecent'),('pos_funny','positivereviews/?browsefilter=funny'),('neg_funny','negativereviews/?browsefilter=funny')]
for mode,suffix in variants:
    u='https://steamcommunity.com/app/3265880/'+suffix+'&p=1'
    try:
        with urllib.request.urlopen(urllib.request.Request(u,headers=UA),timeout=20) as r: s=r.read().decode('utf-8','replace')
    except Exception as e:
        print('ERR',mode,type(e).__name__,str(e)[:120],flush=True); continue
    revs=parse_page(s); new=[x for x in revs if x['id'] not in all_reviews]
    for x in new:
        x['first_seen_mode']=mode; x['first_seen_rank']=len(new)
    for x in new: all_reviews[x['id']]=x
    stats.append({'mode':mode,'cards':len(revs),'new':len(new),'len':len(s)})
    print('fetched',mode,'cards',len(revs),'new',len(new),'total',len(all_reviews),flush=True)
    time.sleep(0.5)
revs=list(all_reviews.values())
out={'fetched_at':'2026-12-27 Asia/Shanghai','stats':stats,'reviews':revs}
with open(os.path.join(BASE,'witch_reviews_all.json'),'w',encoding='utf-8') as f: json.dump(out,f,ensure_ascii=False,indent=1)
print('TOTAL UNIQUE',len(revs),'POS',sum(x['voted_up'] for x in revs),'NEG',sum(not x['voted_up'] for x in revs),'dev markers',sum(x['has_dev_reply_marker'] for x in revs))
print('dates',Counter(x['date'] for x in revs).most_common(15))