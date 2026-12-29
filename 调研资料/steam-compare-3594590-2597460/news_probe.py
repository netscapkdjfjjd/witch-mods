import urllib.request,json,sys,re,datetime,html
sys.stdout.reconfigure(encoding='utf-8',errors='replace')
UA={'User-Agent':'Mozilla/5.0'}
def getj(url):
    with urllib.request.urlopen(urllib.request.Request(url,headers=UA),timeout=30) as r: return json.loads(r.read().decode('utf-8','replace'))
for appid in ['3594590','2597460']:
    print('################',appid,'################')
    try:
        j=getj('https://store.steampowered.com/api/appdetails?appids='+appid+'&cc=cn&l=schinese')
        x=j[appid]['data']
        print('detail keys:',', '.join(sorted(x.keys())))
        for k in ['name','release_date','price_overview','recommendations','demos','dlc','packages','ratings','review_score']:
            if k in x: print(' ',k,'=',json.dumps(x[k],ensure_ascii=False)[:350])
        print('  short desc=',x.get('short_description'))
    except Exception as e: print('DETAIL ERR',type(e).__name__,str(e)[:160])
    try:
        n=getj('https://api.steampowered.com/ISteamNews/GetNewsForApp/v2/?appid='+appid+'&count=40&maxlength=600&format=json')
        items=n.get('appnews',{}).get('newsitems',[])
        print('news count returned',len(items))
        for it in items[:25]:
            dt=datetime.datetime.fromtimestamp(it['date'],datetime.timezone.utc).strftime('%Y-%m-%d')
            title=it.get('title','')
            body=re.sub(r'\[\/?(?:b|i|u|url|img|h[1-6]|list|\*|p|br|hr|spoiler|quote|code|pre|noparse)[^\]]*\]',' ',it.get('contents',''))
            body=html.unescape(re.sub(r'\s+',' ',body)).strip()
            print(' ',dt,'|',title[:70],'| feed',it.get('feedlabel'),'|',body[:145])
    except Exception as e: print('NEWS ERR',type(e).__name__,str(e)[:160])
    try:
        g=getj('https://steamcommunity.com/actions/ajaxresolveuserscreenshots?maxlifetime=604800')
    except: pass