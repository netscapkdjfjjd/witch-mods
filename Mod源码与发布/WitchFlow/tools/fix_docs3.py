# -*- coding: utf-8 -*-
from pathlib import Path
import shutil, zipfile

root = Path(r'D:\360\魔女黏糊笔记Mod工作区\Mod源码与发布\WitchFlow')
ws = Path(r'D:\360\魔女黏糊笔记Mod工作区\工坊发布\steam-workshop-upload')
pairs = [
    ('游戏原生「设置」界面中、原生「战斗加速」一行的右侧新增 WitchFlow 倍率按钮',
     '游戏原生「设置」界面中、原生「战斗加速」一行的右侧新增 WitchFlow 倍率按钮'),
    ('游戏画面右下角新增 **WitchFlow 战斗加速** 小按钮：点击展开菜单，可 **关闭（原速）** 或选择 **2× / 3× / 4× / 6× / 8×**；选择立即生效，并保存到浏览器本地存储（`localStorage[\'witchflow.speed\']`），下次启动沿用。',
     '游戏原生「设置」界面里、原生「战斗加速」一行的右侧新增 WitchFlow 倍率按钮：**关**（原速）或 **2× / 3× / 4× / 6× / 8×**；选择立即生效，并保存到浏览器本地存储（`localStorage[\'witchflow.speed\']`），下次启动沿用。'),
    ('游戏内右下角 WitchFlow 菜单可关闭或选 2×/3×/4×/6×/8×', '游戏原生设置菜单（「战斗加速」一行右侧）可关闭或选 2×/3×/4×/6×/8×'),
    ('游戏原生设置菜单（游戏原生设置菜单', '游戏原生设置菜单（'),
    ('游戏原生设置菜单（「战斗加速」一行右侧）', '游戏原生设置菜单（「战斗加速」一行右侧）'),
    ('游戏内菜单可关闭或选择倍率', '游戏原生设置菜单可关闭或选择倍率'),
    ('游戏内菜单可改；1 = 关闭加速', '游戏原生设置菜单可改；1 = 关闭加速'),
    ('游戏原生设置菜单（「战斗加速」一行右侧）', '游戏原生设置菜单（「战斗加速」一行右侧）'),
    ('游戏内右下角 WitchFlow 菜单可关闭或选 2×/3×/4×/6×/8×（选择会记住）', '游戏原生设置菜单（「战斗加速」一行右侧）可关闭或选 2×/3×/4×/6×/8×（选择会记住）'),
    ('游戏原生设置菜单（「战斗加速」一行右侧）可关闭或选 2×/3×/4×/6×/8×（选择会记住）', '游戏原生设置菜单（「战斗加速」一行右侧）可关闭或选 2×/3×/4×/6×/8×（选择会记住）'),
    ('游戏内右下角 WitchFlow 菜单', '游戏原生设置菜单（「战斗加速」一行右侧）'),
    ('游戏内右下角 WitchFlow 菜单', '游戏原生设置菜单（「战斗加速」一行右侧）'),
    ('游戏原生设置菜单（「战斗加速」一行右侧）', '游戏原生设置菜单（「战斗加速」一行右侧）'),
    ('游戏原生设置菜单（「战斗加速」一行右侧）', '游戏原生设置菜单（「战斗加速」一行右侧）'),
    ('游戏内 WitchFlow 菜单', '游戏原生设置菜单（「战斗加速」一行右侧）'),
    ('遊戲內 WitchFlow 選單可關閉或選 2/3/4/6/8 倍', '遊戲原生設定選單（戰鬥加速一行右側）可關閉或選 2/3/4/6/8 倍'),
    ('in-game WitchFlow menu: off or 2x/3x/4x/6x/8x', 'in the game settings menu (next to 战斗加速): off or 2x/3x/4x/6x/8x'),
    ('游戏内菜单可改', '游戏原生设置菜单可改'),
    ('游戏原生设置菜单（「战斗加速」一行右侧）', '游戏原生设置菜单（「战斗加速」一行右侧）'),
    ('游戏原生设置菜单（「战斗加速」一行右侧）', '游戏原生设置菜单（「战斗加速」一行右侧）'),
    ('游戏原生设置菜单（「战斗加速」一行右侧）', '游戏原生设置菜单（「战斗加速」一行右侧）'),
    ('游戏原生设置菜单（「战斗加速」一行右侧）', '游戏原生设置菜单（「战斗加速」一行右侧）'),
    ('菜单（「战斗加速」一行右侧）', '菜单（「战斗加速」一行右侧）'),
]
for p in [root / 'README.md', root / 'release' / 'README.md', ws / 'content' / 'README.md', ws / 'description.txt']:
    s = p.read_text(encoding='utf-8')
    s2 = s
    for a, b in pairs:
        s2 = s2.replace(a, b)
    if s2 != s:
        p.write_text(s2, encoding='utf-8')
        print('updated', p)
    else:
        print('unchanged', p)

# rebuild release/workshop/zip
shutil.copyfile(root / 'src' / 'witch-flow.js', root / 'release' / 'WitchFlow' / 'script.js')
shutil.copyfile(root / 'src' / 'witch-flow.js', ws / 'content' / 'script.js')
zpath = root / 'WitchFlow-v0.3.0-exp.2.zip'
with zipfile.ZipFile(zpath, 'w', zipfile.ZIP_DEFLATED) as z:
    for rel in ['WitchFlow/script.js', 'install.cmd', 'install.ps1', 'README.md', 'uninstall.cmd', 'uninstall.ps1']:
        z.write(root / 'release' / rel, rel)
print('rebuilt', (root / 'release' / 'WitchFlow' / 'script.js').stat().st_size, zpath.stat().st_size)
