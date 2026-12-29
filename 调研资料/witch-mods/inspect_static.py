import os,sys,json
sys.stdout.reconfigure(encoding='utf-8',errors='replace')
p=r'D:/steam/steamapps/common/魔女黏糊笔记/asset/json/startup.json'
b=open(p,'rb').read()
print(len(b),b[:100])
for enc in ['utf-8','utf-16']:
    try:
        s=b.decode(enc); print(enc,s[:350]); break
    except Exception as e: print(enc,type(e).__name__)