import urllib.request,re,sys,os
sys.stdout.reconfigure(encoding='utf-8',errors='replace')
UA={'User-Agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36','Accept-Language':'zh-CN,zh;q=0.9','Cookie':'birthtime=568022401; lastagecheckage=1-0-1990; mature_content=1; wants_mature_content=1; Steam_Language=schinese'}
for suffix in ['reviews/?browsefilter=toprated&p=2&mode=all','reviews/?browsefilter=toprated&p=1&mode=all','negativereviews/?browsefilter=toprated&p=1','positivereviews/?browsefilter=toprated&p=2','reviews/?browsefilter=mostrecent&p=13']:
    u='https://steamcommunity.com/app/3265880/'+suffix
    try:
        r=urllib.request.urlopen(urllib.request.Request(u,headers=UA),timeout=20); s=r.read().decode('utf-8','replace')
        cards=len(re.findall(r'apphub_CardTextContent',s)); dates=re.findall(r'class="date_posted">(.*?)</div>',s); nums=re.findall(r'name="p"[^>]*value="([0-9]+)"',s)
        print(r.status,'len',len(s),'final',r.geturl(),'cards',cards,'p_input',nums,'dates firstlast',dates[:1],dates[-1:])
    except Exception as e: print('ERR',type(e).__name__,str(e)[:200],u)