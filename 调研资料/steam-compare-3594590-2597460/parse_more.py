import re,html,sys,glob,os
sys.stdout.reconfigure(encoding='utf-8',errors='replace')
base='D:/360/魔女黏糊笔记Mod工作区/调研资料/steam-compare-3594590-2597460/'
def clean(t):
    t=re.sub(r'<br\s*/?>',' / ',t); t=re.sub(r'<[^>]+>',' ',t); return re.sub(r'\s+',' ',html.unescape(t)).strip()
for fn in sorted(glob.glob(base+'comm_*.html')):
    s=open(fn,encoding='utf-8').read()
    print('==========',os.path.basename(fn),'==========')
    ms=list(re.finditer(r'<div class="apphub_CardTextContent">(.*?)</div>\s*</div>',s,re.S))
    print('review blocks',len(ms))
    for m in ms[:12]:
        pre=s[max(0,m.start()-1600):m.start()]
        hh=re.findall(r'<div class="hours">(.*?)</div>',pre)
        tt=re.findall(r'<div class="title">(.*?)</div>',pre)
        txt=m.group(1)
        date=re.search(r'<div class="date_posted">(.*?)</div>',txt,re.S)
        dt=clean(date.group(1)) if date else ''
        if date: txt=txt.replace(date.group(0),'')
        print('---',dt,'|',hh[-1] if hh else '?','|',tt[-1] if tt else '?')
        print('   ',clean(txt)[:520])