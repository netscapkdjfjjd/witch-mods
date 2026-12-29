import re,sys,os,html
sys.stdout.reconfigure(encoding='utf-8',errors='replace')
s=open(r'D:\360\魔女黏糊笔记Mod工作区\调研资料\steam-compare-3594590-2597460\witch_comm_top.html',encoding='utf-8').read()
for kw in ['p=2','paging','Paging','load_more','LoadMore','review_','reviews/?','user_reviews_','browsefilter','rating','rated_up','rated_down','helpful']:
    hits=[m.start() for m in re.finditer(re.escape(kw),s)]
    print('KW',kw,'count',len(hits))
    for pos in hits[-3:]: print('   ',re.sub(r'\s+',' ',s[max(0,pos-80):pos+170]))
print('--- headings ---')
for m in re.finditer(r'<(?:div|span|a|button)[^>]*(?:page|more|More|filters|Filter|summary|Summary|rating|Rating)[^>]*>[^<]{0,100}',s):
    t=re.sub(r'\s+',' ',m.group(0))
    if len(t)<400: print(t[:260])