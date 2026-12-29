import urllib.request,re,sys,hashlib
sys.stdout.reconfigure(encoding="utf-8",errors="replace")
hdr={"User-Agent":"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36","Accept-Language":"zh-CN,zh;q=0.9","Cookie":"birthtime=568022401; lastagecheckage=1-0-1990; mature_content=1; wants_mature_content=1; Steam_Language=schinese"}
urls=["https://steamcommunity.com/app/3265880/reviews/?browsefilter=mostrecent&p=2","https://steamcommunity.com/app/3265880/reviews/?browsefilter=mostrecent&p=3","https://steamcommunity.com/app/3265880/reviews/?browsefilter=upvoted&p=1","https://steamcommunity.com/app/3265880/reviews/?browsefilter=toprated&p=1&cc=cn&l=schinese"]
for u in urls:
 try:
  with urllib.request.urlopen(urllib.request.Request(u,headers=hdr),timeout=20) as r: s=r.read().decode("utf-8","replace"); print(hashlib.sha1(s.encode()).hexdigest()[:10],len(s),"cards",len(re.findall(r"apphub_Card modalContentLink",s)),u); print("titles",re.findall(r"<div class=\"title\">(.*?)</div>",s)[:2])
  if "p=2" in u and "mostrecent" in u:
   open(r"D:/360/魔女黏糊笔记Mod工作区/调研资料/witch-mods/probe_recent_p2.html","w",encoding="utf-8").write(s)
   for m in re.finditer(r"(?:page|Page|p=)[^<>\"]{0,80}",s):
    t=m.group(0)
    if "browsefilter" in t or "page" in t.lower(): print("PAG",t[:150])
 except Exception as e: print(type(e).__name__,str(e)[:150],u)