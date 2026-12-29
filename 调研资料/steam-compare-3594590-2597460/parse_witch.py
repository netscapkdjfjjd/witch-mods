import re,html,sys,os
sys.stdout.reconfigure(encoding='utf-8',errors='replace')
s=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'witch_comm_top.html'),encoding='utf-8').read()
def clean(t):
    t=re.sub(r'<br\s*/?>',' / ',t); t=re.sub(r'<[^>]+>',' ',t); return re.sub(r'\s+',' ',html.unescape(t)).strip()
ms=list(re.finditer(r'<div class="apphub_CardTextContent">(.*?)</div>\s*</div>',s,re.S))
print('blocks',len(ms))
for i,m in enumerate(ms):
    pre=s[max(0,m.start()-2600):m.start()]
    hh=re.findall(r'<div class="hours">(.*?)</div>',pre); tt=re.findall(r'<div class="title">(.*?)</div>',pre); fm=re.findall(r'([0-9,]+)\s*(?:people found this review helpful|人觉得此评测有帮助)',pre)
    txt=m.group(1); date=re.search(r'<div class="date_posted">(.*?)</div>',txt,re.S); dt=clean(date.group(1)) if date else ''
    if date: txt=txt.replace(date.group(0),'')
    print('---',i+1,dt,'|',clean(hh[-1]) if hh else '?','|',clean(tt[-1]) if tt else '?','| helpful',fm[-1] if fm else '?')
    print('   ',clean(txt))
print('=== pagination/context ===')
for pat in [r'<div class="reviews_summary_table_options[^"]*">.{0,1800}',r'<div class="workshopBrowsePagingControls[^"]*">.{0,1800}',r'<div class="pageLinks">.{0,1800}',r'([0-9,]+)\s*(?:篇用户评测|条用户评测|reviews)']:
    for m in list(re.finditer(pat,s,re.S))[:2]: print(clean(m.group(0))[:700])
print('=== scripts hints ===')
for kw in ['userreviewscount','reviews_total','browsefilter','load_more','user_reviews','g_rgAppData']:
    for m in list(re.finditer(kw,s))[:3]: print(kw,clean(s[max(0,m.start()-60):m.start()+180])[:210])