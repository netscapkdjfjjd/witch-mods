import urllib.request, urllib.parse, json, sys, time
sys.stdout.reconfigure(encoding="utf-8",errors="replace")
url="https://store.steampowered.com/appreviews/3265880?"+urllib.parse.urlencode({"json":1,"language":"all","type":"all","purchase_type":"all","filter":"recent","num_per_page":100,"review_type":"all"})
try:
 req=urllib.request.Request(url,headers={"User-Agent":"Mozilla/5.0","Accept-Language":"zh-CN,zh;q=0.9"})
 with urllib.request.urlopen(req,timeout=25) as r: j=json.loads(r.read().decode("utf-8","replace"))
 print("success",j.get("success")); print("summary",json.dumps(j.get("query_summary"),ensure_ascii=False)); print("page",len(j.get("reviews",[])),"cursor",str(j.get("cursor"))[:100])
 print("first",[(x.get("recommendationid"),x.get("language"),len(x.get("review",""))) for x in j.get("reviews",[])[:3]])
except Exception as e: print(type(e).__name__,str(e))