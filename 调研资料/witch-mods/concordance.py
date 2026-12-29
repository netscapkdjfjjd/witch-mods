import json,sys,re,os
sys.stdout.reconfigure(encoding='utf-8',errors='replace')
rs=json.load(open(r'D:/360/魔女黏糊笔记Mod工作区/调研资料/witch-mods/reviews_recovered.json',encoding='utf-8'))['reviews']
groups={
'INFO_READ':['字特别','字小','字太','看不清','看不到','看不见','盲','显示','说明','提示','介绍','不懂','看不懂','不理解','不知道','不明','教程','指导','攻略','理解','规则','偷看','意图','血条','血量','牌面','信息'],
'DECK':['卡组','构筑','套牌','九张','9张','九卡','固定为','固定套','卡池','过牌','滤抽','抽牌','随机三卡','随机3卡','体系','流派','浓度','删牌','删卡','加牌','拿牌','选牌','牌库','不带','卡牌效果','卡牌之间','卡牌联动','联动','废牌','过渡牌','过度牌'],
'MISCLICK':['误','手滑','点错','选错','拿错','买错','误触','按错','手贱','点掉了','不小心','取消','确认','自动跳过','跳过回合','跳过我方','结束回合','快捷键','点不动','点了没反应','点牌也没反应','点了没','没反应'],
'STUCK_BUG':['卡死','卡住','卡在了','卡在','卡了','死机','黑屏','闪退','崩溃','未响应','无响应','不出牌','不出招','动不了','打不开','进不去','过不去','bug','BUG','Bug','出错','出bug','BUG'],
'PERF':['卡顿','掉帧','帧数','帧率','延迟','变慢','很慢','太慢','好慢','慢死','优化','流畅','内存','加载','长局','时间久','越来越卡','一卡一卡','有点卡','很卡','ppt','PPT'],
'SAVE_INSTALL':['存档','读档','保存','丢失','坏了','坏档','重装','安装','卸载','路径','启动不了','运行不了','未安装','补丁','模组','mod','Mod','MOD','创意工坊','工坊','插件','注入','启动'],
'ANIM_SPEED':['动画','特效','晃动','抖','震屏','震动','拖沓','墨迹','磨叽','漫长','出牌慢','速度慢','快进','倍速','等半天','等好久','拖时间','拖时长','磨蹭','烧绳'],
'PAIN_CORE':['随机','运气','平衡','数值','恶心','折磨','坐不住','坐牢','红温','难受','无聊','重复','拖','拼点','闪避','护盾','护甲','防御','诅咒','永久','束缚','凡庸','千目','吞']
}
for name,kws in groups.items():
    hits={}
    for i,x in enumerate(rs,1):
        txt=x['text']; found=[]
        for kw in kws:
            for m in re.finditer(re.escape(kw),txt):
                s=max(0,m.start()-30); e=min(len(txt),m.end()+40)
                found.append((kw,txt[s:e].replace('\n',' / ')))
        if found: hits[i]=(x,found)
    print('\n########',name,'reviews',len(hits),'positive',sum(x[0]['title']=='推荐' for x in hits.values()),'negative',sum(x[0]['title']=='不推荐' for x in hits.values()))
    for i,(x,found) in hits.items():
        seen=set(); show=[]
        for kw,sn in found:
            if sn not in seen: seen.add(sn); show.append(f'{kw}:{sn}')
        print(f"R{i:03d} | {x['title']} | {x['hours']} | {x['date'].replace('发布于：','')} | "+' || '.join(show[:4])[:420])
