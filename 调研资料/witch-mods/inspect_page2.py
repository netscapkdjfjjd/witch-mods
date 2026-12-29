import re,sys
sys.stdout.reconfigure(encoding="utf-8",errors="replace")
s=open(r"D:/360/魔女黏糊笔记Mod工作区/调研资料/witch-mods/probe_recent_p2.html",encoding="utf-8").read()
print("scripts external:"); [print(x) for x in re.findall(r"<script[^>]+src=\"([^\"]+)",s) if "apphub" in x or "community" in x][:30]
for needle in ["CheckForMoreContent","GetMoreContent","userreviewsoffset","InitialContent","HomeContent","reviewsoffset","apphub_InitialContent"]:
 print("###",needle)
 for m in list(re.finditer(re.escape(needle),s))[:4]: print(repr(s[max(0,m.start()-100):m.end()+180]))
print("inline apphub js blocks")
for m in re.finditer(r"<script[^>]*>(.*?)</script>",s,re.S):
 t=m.group(1)
 if any(x in t for x in ["CheckForMoreContent","InfiniteScrolling","apphub_"]): print(t[:2000])