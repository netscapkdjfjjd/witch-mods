import sys,re,json,html
sys.stdout.reconfigure(encoding="utf-8")
d=json.load(open(r"D:/360/魔女黏糊笔记Mod工作区/调研资料/steam-compare-3594590-2597460/witch_reviews_all.json",encoding="utf-8"))
def strip(s):
    if isinstance(s,list): s="\n".join(strip(x) for x in s)
    if not isinstance(s,str): s=str(s or "")
    s=re.sub(r"<br\s*/?>","\n",s or "")
    s=re.sub(r"<[^>]+>"," ",s)
    return html.unescape(s)
kws=["卡顿","很卡","有点卡","一卡一卡","卡一下","很慢","好慢","太慢","太磨叽","动画","特效","数字","弹出","弹字","震动","震屏","晃","抖","粒子","重复","闪","快一点","加速","等待","拖","一次一次","一张一张"]
for r in d["reviews"]:
    alltxt=strip(r.get("title",""))+"\n"+strip(r.get("text",""))+"\n"+strip(r.get("comments_markup",""))
    hits=[]
    for kw in kws:
        for m in re.finditer(re.escape(kw),alltxt):
            s=max(0,m.start()-60);e=min(len(alltxt),m.end()+80)
            seg=alltxt[s:e].replace("\n"," ")
            # filter common false positives
            if kw=="闪" and any(x in seg for x in ["闪避","闪亮"]): continue
            if kw=="数字" and False: continue
            hits.append(f"  [{kw}] {seg}")
            break
    if hits:
        print(f"id={r['id']} date={r['date']} hours={r['hours']} up={r['voted_up']} len={len(alltxt)} comments={len(strip(r.get('comments_markup','')))}")
        for h in hits: print(h)
        print()