import urllib.request,json,sys,datetime,re,html
sys.stdout.reconfigure(encoding='utf-8',errors='replace')
UA={'User-Agent':'Mozilla/5.0'}
def getj(url):
    with urllib.request.urlopen(urllib.request.Request(url,headers=UA),timeout=30) as r: return json.loads(r.read().decode('utf-8','replace'))
for appid in ['3594590','2597460']:
    try:
        n=getj('https://api.steampowered.com/ISteamNews/GetNewsForApp/v2/?appid='+appid+'&count=500&maxlength=2000&format=json')
        items=n.get('appnews',{}).get('newsitems',[])
        ds=[datetime.datetime.fromtimestamp(it['date'],datetime.timezone.utc).strftime('%Y-%m-%d') for it in items]
        print('#####',appid,'news returned',len(items),'range',min(ds) if ds else '',max(ds) if ds else '')
        for it in items[:4]:
            print(' ',datetime.datetime.fromtimestamp(it['date'],datetime.timezone.utc).strftime('%Y-%m-%d'),it['title'])
        if appid=='3594590':
            for it in items:
                if 'bug fixing' in it['title']:
                    body=re.sub(r'\[\/?(?:b|i|u|url|img|h[1-6]|list|\*|p|br|hr|spoiler|quote|code|pre|noparse)[^\]]*\]',' ',it['contents'])
                    print(' DEV NOTE:',html.unescape(re.sub(r'\s+',' ',body)).strip()[:1200])
    except Exception as e: print('ERR news',e)
for demo in ['3599370','2664860']:
    try:
        j=getj('https://store.steampowered.com/api/appdetails?appids='+demo+'&cc=cn&l=schinese')
        x=j[demo]['data']; print('DEMO',demo,x.get('name'),x.get('type'),'is_free',x.get('is_free'),x.get('price_overview'), 'release',x.get('release_date'))
        print('  ',x.get('short_description'))
    except Exception as e: print('ERR demo',demo,e)