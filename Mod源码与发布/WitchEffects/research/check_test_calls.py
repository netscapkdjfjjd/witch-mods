import re,sys
sys.stdout.reconfigure(encoding="utf-8")
for i,l in enumerate(open(r"D:/360/魔女黏糊笔记Mod工作区/Mod源码与发布/WitchEffects/tests/run-tests.js",encoding="utf-8"),1):
    for m in re.finditer(r"assert\.equal\(([^;]*?)\);", l):
        # count top-level commas
        s=m.group(1); depth=0; commas=0
        for ch in s:
            if ch in "([{": depth+=1
            elif ch in ")]}": depth-=1
            elif ch=="," and depth==0: commas+=1
        if commas==0:
            print(i,l.strip()[:230])
