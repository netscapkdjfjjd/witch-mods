import re,sys,collections
s=open(r'D:\360\魔女黏糊笔记Mod工作区\调研资料\steam-compare-3594590-2597460\witch_comm_top.html',encoding='utf-8').read()
print(collections.Counter(re.findall(r'class="(apphub_[A-Za-z0-9_]+)',s)).most_common(35))
i=s.find('apphub_CardTextContent'); a=s.rfind('<div class="apphub_Card',0,i); print('card start',a,'i',i); t=s[a:i+1200]
t=re.sub(r'https://[^" ]{120,}','[URL]',t); print(t[:6500])