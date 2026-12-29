# -*- coding: utf-8 -*-
from pathlib import Path

root = Path(r'D:\360\魔女黏糊笔记Mod工作区\Mod源码与发布\WitchQoL\tests')
for f in ['ui.test.js', 'bundle.test.js', 'v021.test.js']:
    p = root / f
    s = p.read_text(encoding='utf-8')
    s2 = s.replace("'0.2.3'", "'0.3.0'").replace('v0\\.2\\.3', 'v0\\.3\\.0')
    if s2 != s:
        p.write_text(s2, encoding='utf-8')
        print('updated', f)
    else:
        print('unchanged', f)
