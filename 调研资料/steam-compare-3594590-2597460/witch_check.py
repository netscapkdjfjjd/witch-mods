import urllib.request,json,re,sys
sys.stdout.reconfigure(encoding='utf-8',errors='replace')
UA={'User-Agent':'Mozilla/5.0'}
def get(url):
    with urllib.request.urlopen(urllib.request.Request(url,headers=UA),timeout=30) as r: return r.read().decode('utf-8','replace')
try:
    j=json.loads(get('https://store.steampowered.com/api/appdetails?appids=3265880&cc=cn&l=schinese'))['3265880']['data']
    print('name',j.get('name'),'dev',j.get('developers'),'pub',j.get('publishers'),'release',j.get('release_date',{}).get('date'))
    print('price',json.dumps(j.get('price_overview'),ensure_ascii=False),'recommendations',j.get('recommendations'))
    print('genres',[x['description'] for x in j.get('genres',[])],'categories',[x['description'] for x in j.get('categories',[])])
    print('short',j.get('short_description'))
except Exception as e: print('detail err',e)
try:
    s=get('https://store.steampowered.com/app/3265880/?cc=cn&l=schinese')
    for m in re.finditer(r'data-tooltip-html="([^"]*篇用户评测[^"]*)"',s): print('tooltip',m.group(1))
    for pat in [r'所有评测：[^<]{0,20}</div>.{0,800}',r'最近评测.{0,500}']: 
        mm=re.search(pat,s,re.S)
        if mm:
            t=re.sub(r'<[^>]+>',' ',mm.group(0)); print('ctx',re.sub(r'\s+',' ',t)[:260])
except Exception as e: print('html err',e)