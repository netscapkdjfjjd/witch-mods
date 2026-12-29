import json,sys,re
sys.stdout.reconfigure(encoding='utf-8',errors='replace')
d=json.load(open(r'D:/360/魔女黏糊笔记Mod工作区/Mod源码与发布/WitchQoL/research/startup-research.json',encoding='utf-8'))
for k in ['asset/json/custom/customModuleList.json','asset/json/ui/uiList.json','asset/json/custom/customCommandType.json']:
    v=d[k]; print('\nKEY',k,type(v).__name__,len(v)); 
    s=str(v)[:1600]; print(s)
# find short scalar strings with Chinese among non-module files
pats=['图鉴','教程','提示','手牌','牌库','牌组','卡牌','确认','跳过','遗物','宝物','帮助','返回']
for pat in pats:
    cnt=0; examples=[]
    def walk(x,path,depth=0):
        global cnt
        if isinstance(x,dict):
            for k,v in x.items():
                if isinstance(k,str) and pat in k and cnt<12:
                    examples.append(path+' {'+k+'}'); cnt+=1
                if depth<20: walk(v,path+'/'+str(k),depth+1)
        elif isinstance(x,list):
            for j,v in enumerate(x):
                if depth<20: walk(v,path+'['+str(j)+']',depth+1)
        elif isinstance(x,str) and pat in x and len(x)<500 and cnt<12:
            examples.append(path+' = '+x[:150]); cnt+=1
    # only ui data + config to save time
    for key,val in d.items():
        if key.startswith('asset/json/ui/') or key.startswith('asset/json/custom/customModule') and 'data/' not in key or key.startswith('asset/json/custom/customUI'):
            walk(val,key)
    print('\nSTRPAT',pat,'matched',cnt,examples[:8])