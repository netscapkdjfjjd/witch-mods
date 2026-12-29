import re,html,sys
sys.stdout.reconfigure(encoding='utf-8',errors='replace')
base='D:/360/魔女黏糊笔记Mod工作区/调研资料/steam-compare-3594590-2597460/'
def clean(t):
    t=re.sub(r'<br\s*/?>',' / ',t); t=re.sub(r'<[^>]+>',' ',t); return re.sub(r'\s+',' ',html.unescape(t)).strip()
for appid in ['3594590','2597460']:
    s=open(base+'community_'+appid+'.html',encoding='utf-8').read()
    print('==========',appid,'==========')
    ms=list(re.finditer(r'<div class="apphub_CardTextContent">(.*?)</div>\s*</div>',s,re.S))
    print('review blocks',len(ms))
    for m in ms:
        pre=s[max(0,m.start()-1800):m.start()]
        hh=re.findall(r'<div class="hours">(.*?)</div>',pre)
        tt=re.findall(r'<div class="title">(.*?)</div>',pre)
        fm=re.findall(r'([0-9,]+) people found this review helpful',pre)
        txt=m.group(1)
        date=re.search(r'<div class="date_posted">(.*?)</div>',txt,re.S)
        dt=clean(date.group(1)) if date else ''
        if date: txt=txt.replace(date.group(0),'')
        print('---',dt,'|',hh[-1] if hh else '?','|',tt[-1] if tt else '?','| helpful',fm[-1] if fm else '?')
        print('   ',clean(txt)[:750])