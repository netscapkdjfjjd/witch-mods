# -*- coding: utf-8 -*-
from pathlib import Path
import shutil, zipfile

root = Path(r'D:\360\魔女黏糊笔记Mod工作区\Mod源码与发布\WitchFlow')
ws = Path(r'D:\360\魔女黏糊笔记Mod工作区\工坊发布\steam-workshop-upload')

src = root / 'src' / 'witch-flow.js'
s = src.read_text(encoding='utf-8')
s = s.replace("var VERSION = '0.3.0-exp.2';", "var VERSION = '0.3.0-exp.3';", 1)
s = s.replace('/* WitchFlow 0.3.0-exp.2', '/* WitchFlow 0.3.0-exp.3', 1)
src.write_text(s, encoding='utf-8')

tp = root / 'tests' / 'async-save.test.js'
t = tp.read_text(encoding='utf-8')
t = t.replace("'0.3.0-exp.2'", "'0.3.0-exp.3'")
tp.write_text(t, encoding='utf-8')

for p in [root / 'README.md', root / 'release' / 'README.md', ws / 'content' / 'README.md', ws / 'description.txt']:
    d = p.read_text(encoding='utf-8')
    d = d.replace('v0.3.0-exp.2', 'v0.3.0-exp.3').replace('0.3.0-exp.2', '0.3.0-exp.3')
    p.write_text(d, encoding='utf-8')

# add exit-safety note to release README
rel = root / 'release' / 'README.md'
r = rel.read_text(encoding='utf-8')
if '退出安全' not in r:
    r += '\n\n## 退出安全（v0.3.0-exp.3）\n\n- `pagehide` / `beforeunload`：若还有未落盘的待写保存（dirty 或防抖计时中），立即绕过回合/最小间隔限制开始一次真实写盘；若此时原生保存在途，`beforeunload` 会返回「正在写入存档…」让 NW.js/Chromium 提示等待。\n- `visibilitychange`（页面隐藏/切后台）：调用 `flushSave(\'visibility-hidden\')`，只在不违反回合与最小间隔约束时提前写盘，不额外制造写盘。\n- 诊断新增 `exitFlushes`。注意：这仍是尽力而为——NW.js 关闭时异步写盘可能来不及完成，彻底防丢档需要配合正常退出或等 `getDiagnostics().asyncSave.pending === 0`；原生保存 `.bak→clone→delete` 双写未改。\n'
    rel.write_text(r, encoding='utf-8')
print('version/doc updated')

# copy & rebuild zip
shutil.copyfile(src, root / 'release' / 'WitchFlow' / 'script.js')
shutil.copyfile(src, ws / 'content' / 'script.js')
zpath = root / 'WitchFlow-v0.3.0-exp.3.zip'
with zipfile.ZipFile(zpath, 'w', zipfile.ZIP_DEFLATED) as z:
    for relp in ['WitchFlow/script.js', 'install.cmd', 'install.ps1', 'README.md', 'uninstall.cmd', 'uninstall.ps1']:
        z.write(root / 'release' / relp, relp)
import hashlib
print('script bytes', (root / 'release' / 'WitchFlow' / 'script.js').stat().st_size,
      'sha', hashlib.sha256((root / 'release' / 'WitchFlow' / 'script.js').read_bytes()).hexdigest())
print('zip', zpath.stat().st_size, hashlib.sha256(zpath.read_bytes()).hexdigest())
