import re,sys
sys.stdout.reconfigure(encoding="utf-8")
lines=open(r"D:/360/魔女黏糊笔记Mod工作区/Mod源码与发布/WitchQoL/research/decoded_chunks.txt",encoding="utf-8",errors="replace").read().split("\n")
for i in range(62262,63026):
    l=lines[i-1]
    if any(k in l for k in ["loadData = function","_loadIDRD","loadData(v", "getInstanceID = function","GCAnimation.prototype.event = function","playAudio", "Audio"]):
        print(i,l.strip()[:200])
print("--- GameUI range: calls in load")
for i in range(60039,60255):
    l=lines[i-1]
    if "load = function" in l or "loadAnimation" in l or "GCAnimation" in l or "Math.random" in l:
        print(i,l.strip()[:200])
