import urllib.request,re,sys
sys.stdout.reconfigure(encoding="utf-8",errors="replace")
urls=["https://steamcommunity.com/app/3265880/reviews/?browsefilter=toprated&p=1","https://steamcommunity.com/app/3265880/reviews/?browsefilter=mostrecent&p=1","https://steamcommunity.com/app/3265880/reviews/?browsefilter=toprated&p=2"]
for u in urls:
 try:
  req=urllib.request.Request(u,headers={"User-Agent":"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36","Accept-Language":"zh-CN,zh;q=0.9"})
  with urllib.request.urlopen(req,timeout=20) as r: s=r.read().decode("utf-8","replace"); print(r.status,len(s),u,"cards",len(re.findall(r"apphub_Card modalContentLink",s)),"title",re.search(r"<title>(.*?)</title>",s).group(1)[:80])
 except Exception as e: print(type(e).__name__,str(e)[:150],u)