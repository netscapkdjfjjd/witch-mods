# -*- coding: utf-8 -*-
from pathlib import Path

old = 'v0.3.0 构建（134,546 字节，SHA-256 `91931a475ca96e4d61ea39959433ee50e0c471d4bb765b7ea284a216a45f5f03`）'
new = 'v0.3.0 构建（安静窗口版 135,301 字节，SHA-256 `dcf14654b8bc1360f1e86ee097b295def49d3f19312daf805ed7c3127ce919a7`；初版 134,546 字节 `91931a475ca96e4d61ea39959433ee50e0c471d4bb765b7ea284a216a45f5f03`）'
p = Path(r'D:\360\魔女黏糊笔记Mod工作区\Mod源码与发布\WitchQoL\README.md')
s = p.read_text(encoding='utf-8')
if old in s:
    p.write_text(s.replace(old, new), encoding='utf-8')
    print('README hash updated')
else:
    print('README unchanged')

old2 = '`release/WitchQoL/script.js` **134,546 字节，SHA-256 `91931a475ca96e4d61ea39959433ee50e0c471d4bb765b7ea284a216a45f5f03`**（fingerprint 16426e2810c56472）'
new2 = '`release/WitchQoL/script.js` **最新：135,301 字节（安静窗口版），SHA-256 `dcf14654b8bc1360f1e86ee097b295def49d3f19312daf805ed7c3127ce919a7`**（fingerprint 59b1db021bad8837）；初版 134,546 字节 `91931a475ca96e4d61ea39959433ee50e0c471d4bb765b7ea284a216a45f5f03`'
p2 = Path(r'D:\360\魔女黏糊笔记Mod工作区\文档\HANDOFF-2026-12-28.md')
s2 = p2.read_text(encoding='utf-8')
if old2 in s2:
    s2 = s2.replace(old2, new2)
    p2.write_text(s2, encoding='utf-8')
    print('HANDOFF hash updated')
else:
    print('HANDOFF unchanged')
