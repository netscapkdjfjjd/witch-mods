import re,sys,urllib.request
sys.stdout.reconfigure(encoding="utf-8",errors="replace")
s=open(r"D:/360/魔女黏糊笔记Mod工作区/调研资料/witch-mods/probe_recent_p2.html",encoding="utf-8").read()
m=s.find("userreviewscursor")
print(s[m-1600:m+1100])
print("--- apphub js ---")
u="https://community.fastly.steamstatic.com/public/javascript/apphub_home.js?v=up1cKKgGQzMi&l=schinese&_cdn=fastly"
try:
 t=urllib.request.urlopen(u,timeout=15).read().decode("utf-8","replace"); print("len",len(t)); print(t[:7000])
except Exception as e: print(type(e).__name__,str(e)[:200])