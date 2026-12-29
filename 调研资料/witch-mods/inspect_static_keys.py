import json,sys,re,collections
sys.stdout.reconfigure(encoding='utf-8',errors='replace')
d=json.load(open(r'D:/360/魔女黏糊笔记Mod工作区/Mod源码与发布/WitchQoL/research/startup-research.json',encoding='utf-8'))
ks=list(d)
print('prefix',collections.Counter('/'.join(k.split('/')[:4]) for k in ks).most_common(40))
for pat in ['指南','手记','图鉴','帮助','说明','提示','卡牌','牌库','boss','Boss','教程','手册','book','guide','handbook','message','Message','Tip','tip','Card','card','Deck','deck','Battle','battle']:
    m=[k for k in ks if pat in k]
    print('\nPAT',pat,len(m),m[:25])