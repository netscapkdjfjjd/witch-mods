import urllib.request,re,hashlib,sys
sys.stdout.reconfigure(encoding='utf-8',errors='replace')
UA={'User-Agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36','Accept-Language':'zh-CN,zh;q=0.9','Cookie':'birthtime=568022401; lastagecheckage=1-0-1990; mature_content=1; wants_mature_content=1; Steam_Language=schinese'}
suffixes=['reviews/?browsefilter=mostrecent&p=1','reviews/?browsefilter=mostrecent&p=2','reviews/?browsefilter=mostrecent&p=2&mode=all','reviews/?browsefilter=mostrecent&p=2&pp=100','reviews/?browsefilter=mostrecent&p=2&snr=1_5_100010_&pp=100','reviews/?browsefilter=mostrecent&p=2&filterLanguage=schinese','reviews/?browsefilter=trendmonth&p=1','reviews/?browsefilter=toprated&p=2&mode=all']
for suffix in suffixes:
    u='https://steamcommunity.com/app/3265880/'+suffix
    try:
        r=urllib.request.urlopen(urllib.request.Request(u,headers=UA),timeout=20); b=r.read(); s=b.decode('utf-8','replace')
        dates=re.findall(r'class="date_posted">(.*?)</div>',s); texts=re.findall(r'<div class="apphub_CardTextContent">(.*?)</div>\s*</div>',s,re.S)
        t=re.sub(r'<[^>]+>',' ',texts[0])[:75] if texts else ''
        print(suffix,'| bytes',len(b),'len',len(s),'cards',len(texts),'dates',dates[:1],dates[-1:],'pNext',re.findall(r'name="p"[^>]*value="([0-9]+)"',s),'first',re.sub(r'\s+',' ',t),'sha',hashlib.sha1(b).hexdigest()[:8])
    except Exception as e: print('ERR',type(e).__name__,str(e)[:120],suffix)