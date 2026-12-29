import json,re,sys
sys.stdout.reconfigure(encoding='utf-8',errors='replace')
rs=json.load(open(r'D:/360/魔女黏糊笔记Mod工作区/调研资料/witch-mods/reviews_recovered.json',encoding='utf-8'))['reviews']
sets={
'图鉴教程提示':['图鉴','教程','提示','引导','一掠而过','略过','错过','忘了','狂点','小字','字特别','字很小','字太小','字体','看不清字','效果的字','不明','不懂','看不懂','没看懂','不明白','不理解','意义不明','说明','怎么就','什么用','作用','什么意思'],
'构筑':['九张','九卡','9张','牌库','牌组','卡组','体系','流派','构筑','build','滤抽','过牌','抽牌','抽三','抽到三','随机三','手牌上限','手牌保留','保留手牌','删牌','删卡','拿牌','选牌','抓牌','卡牌之间','牌的联动','联动','卡池','自组','传承','卡牌容量','卡槽'],
'误操作':['误','手滑','点错','选错','拿错','买错','误触','按错','手贱','点掉了','不小心','取消','确认','自动跳过','跳过回合','结束回合','快捷键','右键','关闭','点开','点一下','手快','多点了','乱点','点太快','手抖','重开','浪费'],
'性能':['卡顿','掉帧','帧数','帧率','延迟','变慢','很慢','太慢','好慢','慢死','优化','流畅','内存','加载','长局','时间久','越来越卡','一卡一卡','有点卡','很卡','ppt','PPT','卡个','卡一会','卡几','卡两','花屏','闪屏','黑屏','重启','显卡','CPU','cpu','风扇','发热','耗电','崩溃','闪退'],
'存档安装':['存档','读档','保存','丢失','坏档','重装','安装','卸载','路径','启动不了','运行不了','未安装','模组','mod','Mod','MOD','创意工坊','工坊','插件','注入','mod.txt','冲突','不生效','失效','覆盖','前置'],
'卡住故障':['卡死','卡住','卡在了','死在','卡在','不出牌','不出招','没反应','无反应','动不了','不能动','无法操作','死机','未响应','鼠标变黑','选择线','结算完','结算后','战斗进程','蓝屏','重启']
}
for fn,note in [('consolidated_hits.txt','')]:
    pass
out=[]
for name,kws in sets.items():
    hits={}
    for i,x in enumerate(rs,1):
        txt=x['text']; found=[]
        for kw in kws:
            pos=0
            while True:
                p=txt.find(kw,pos)
                if p<0: break
                s=max(0,p-18); e=min(len(txt),p+len(kw)+28)
                found.append((kw,txt[s:e].replace('\n',' / ')))
                pos=p+len(kw)
        if found: hits[i]=(x,found)
    out.append(f"\n######## {name} | reviews={len(hits)} | 推荐={sum(x[0]['title']=='推荐' for x in hits.values())} | 不推荐={sum(x[0]['title']=='不推荐' for x in hits.values())}")
    print(out[-1])
    for i,(x,found) in hits.items():
        kwlist=list(dict.fromkeys(kw for kw,_ in found))
        snippets=list(dict.fromkeys(sn for _,sn in found))
        line=f"R{i:03d} | {x['title']} | {x['hours']} | {x['date'].replace('发布于：','')} | hits={','.join(kwlist)} | "+' || '.join(snippets[:7])[:650]
        out.append(line)
        if name not in ['图鉴教程提示','误操作'] or len(snippets)>0:
            # compact all still
            print(f"R{i:03d} [{x['title']} {x['hours']} {x['date'].replace('发布于：','')}] {','.join(kwlist)} :: "+' || '.join(snippets[:3])[:235])
open(r'D:/360/魔女黏糊笔记Mod工作区/调研资料/witch-mods/keyword_hits.txt','w',encoding='utf-8').write('\n'.join(out))
