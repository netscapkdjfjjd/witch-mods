import re,html,json,sys
sys.stdout.reconfigure(encoding='utf-8',errors='replace')
base='D:/360/魔女黏糊笔记Mod工作区/调研资料/steam-compare-3594590-2597460/'
for name in ['store_3594590.html','community_3594590.html','store_2597460.html','community_2597460.html']:
    s=open(base+name,encoding='utf-8',errors='replace').read()
    print('=====',name,'len',len(s),'=====')
    m=re.search(r'<title[^>]*>(.*?)</title>',s,re.S); print('title',html.unescape(m.group(1).strip()) if m else None)
    for kw in ['最近评测','全部评测','所有评测','条用户评测','篇用户评测','好评如潮','多半好评','特别好评','褒贬不一','多半差评','差评如潮','好评','差评','评测']:
        idx=[m.start() for m in re.finditer(kw,s)]
        if idx: print(kw,len(idx),'first',idx[0])
    if name.startswith('community'):
        print('has apphub', 'apphub_HomeHeaderContent' in s, 'review_', s.count('review_box'), 'apphub_Card', s.count('apphub_Card'))
        for m in re.finditer(r'class="(?:apphub_CardTextContent|apphub_CardContentMain|review_ReviewTitle|apphub_CardText)[^"]*"[^>]*>(.*?)</div>',s,re.S):
            t=re.sub(r'<br\s*/?>',' ',m.group(1)); t=re.sub(r'<[^>]+>',' ',t); t=html.unescape(re.sub(r'\s+',' ',t)).strip()
            if t: print('  TXT:',t[:280])
    else:
        for kw in ['最近评测','全部评测','所有评测','条用户评测','篇用户评测']:
            for m in list(re.finditer(kw,s))[:3]:
                a=max(0,m.start()-220); b=min(len(s),m.end()+500)
                t=re.sub(r'<script.*?</script>|<style.*?</style>',' ',s[a:b],flags=re.S)
                t=re.sub(r'<[^>]+>',' ',t); t=html.unescape(re.sub(r'\s+',' ',t)).strip()
                print('  CTX',kw,':',t[:420])
        for kw in ['price','discount','release_date','steam_release_date','workshop','Workshop','创意工坊']:
            hits=[m.start() for m in re.finditer(kw,s)]
            print('  key',kw,'count',len(hits))
        for m in re.finditer(r'<div[^>]+class="[^"]*(?:discount_final_price|discount_original_price|game_purchase_price|release_date|glance_ctn_responsive_left)[^"]*"[^>]*>(.*?)</div>',s,re.S):
            t=re.sub(r'<[^>]+>',' ',m.group(1)); t=html.unescape(re.sub(r'\s+',' ',t)).strip()
            if t: print('  INFO:',t[:200])