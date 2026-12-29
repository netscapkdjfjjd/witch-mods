import re,sys,urllib.request,urllib.parse,gzip,html
sys.stdout.reconfigure(encoding="utf-8",errors="replace")
s=open(r"D:/360/魔女黏糊笔记Mod工作区/调研资料/witch-mods/probe_recent_p2.html",encoding="utf-8").read()
form=re.search(r"<form[^>]+id=\"MoreContentForm2\".*?</form>",s,re.S).group(0)
fields=dict((html.unescape(n),html.unescape(v)) for n,v in re.findall(r"<input[^>]+name=\"([^\"]+)\"[^>]+value=\"([^\"]*)\"",form))
print(fields)
url="https://steamcommunity.com/app/3265880/homecontent/?"+urllib.parse.urlencode(fields)
req=urllib.request.Request(url,headers={"User-Agent":"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36","Accept-Language":"zh-CN,zh;q=0.9","Accept-Encoding":"gzip"})
with urllib.request.urlopen(req,timeout=25) as r: b=r.read(); print(r.status,r.headers.get("Content-Encoding"),len(b));
if b[:2]==b"\x1f\x8b": b=gzip.decompress(b)
t=b.decode("utf-8","replace"); print("len",len(t),"cards",len(re.findall(r"apphub_Card modalContentLink",t))); print(t[:700]); print("more forms",re.findall(r"id=\"MoreContentForm[^\"]*\"",t)); print("cursor",re.findall(r"name=\"userreviewscursor\" value=\"([^\"]*)",t))
open(r"D:/360/魔女黏糊笔记Mod工作区/调研资料/witch-mods/probe_next.html","w",encoding="utf-8").write(t)