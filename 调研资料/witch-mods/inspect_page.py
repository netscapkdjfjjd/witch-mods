import re,sys
sys.stdout.reconfigure(encoding="utf-8",errors="replace")
s=open(r"D:/360/魔女黏糊笔记Mod工作区/调研资料/witch-mods/probe_recent_p2.html",encoding="utf-8").read()
for needle in ["pages --","pageLinks","apphub_Cards","AppHub","apphub_Card modalContentLink","Page = 0","InitializeReview","userreview"]:
 print("###",needle)
 for m in list(re.finditer(re.escape(needle),s))[:5]: print(repr(s[max(0,m.start()-160):m.end()+260]))
print("inner card count",len(re.findall(r"data-modal-content-url=",s)),"hidden",s.count("display: none"))