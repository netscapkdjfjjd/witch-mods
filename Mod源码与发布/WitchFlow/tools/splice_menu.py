# -*- coding: utf-8 -*-
from pathlib import Path

root = Path(r'D:\360\魔女黏糊笔记Mod工作区\Mod源码与发布\WitchFlow')
src = (root / 'src' / 'witch-flow.js').read_text(encoding='utf-8')
sec = (root / 'tools' / 'speed_menu_section.js').read_text(encoding='utf-8')
start_marker = '  // ------------------------------------------------------- in-game speed menu'
end_marker = '  var internals = {'
i = src.find(start_marker)
j = src.find(end_marker)
assert i >= 0 and j > i, (i, j)
new = src[:i] + sec + src[j:]
(root / 'src' / 'witch-flow.js').write_text(new, encoding='utf-8')
print('spliced: removed', len(src[i:j]), 'inserted', len(sec))
