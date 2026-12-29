# -*- coding: utf-8 -*-
from pathlib import Path
import shutil, zipfile

root = Path(r'D:\360\魔女黏糊笔记Mod工作区\Mod源码与发布\WitchFlow')
ws = Path(r'D:\360\魔女黏糊笔记Mod工作区\工坊发布\steam-workshop-upload')

def repl(text, pairs):
    for a, b in pairs:
        text = text.replace(a, b)
    return text

common = [
    ('v0.3.0-exp.1', 'v0.3.0-exp.2'),
    ('0.3.0-exp.1', '0.3.0-exp.2'),
    ('防抖 350 ms、最长等待 1500 ms、最小启动间隔 1000 ms', '防抖 800 ms、最长等待 2600 ms、最小启动间隔 1200 ms'),
    ('防抖 350 ms、最长等待 1500 ms、最小启动间隔 1000 ms', '防抖 800 ms、最长等待 2600 ms、最小启动间隔 1200 ms'),
    ('saveDebounceMs: 350', 'saveDebounceMs: 800'),
    ('saveDebounceMaxMs: 1500', 'saveDebounceMaxMs: 2600'),
    ('saveMinIntervalMs: 1000', 'saveMinIntervalMs: 1200'),
    ('战斗固定帧等待缩短（默认 `speed: 4`）', '战斗固定帧等待缩短（默认 `speed: 4`，游戏内菜单可关闭或选择倍率；UI 事件脚本不加速）'),
]

menu_note = """
## 战斗加速菜单（v0.3.0-exp.2）

- 默认仍为 **4×**（`speed: 4`），与旧版一致；不再需要手改 `WitchFlowConfig`。
- 游戏画面右下角新增 **WitchFlow 战斗加速** 小按钮：点击展开菜单，可 **关闭（原速）** 或选择 **2× / 3× / 4× / 6× / 8×**；选择立即生效，并保存到浏览器本地存储（`localStorage['witchflow.speed']`），下次启动沿用。
- 加速只作用于战斗中的 **公共事件 / 片段事件** 固定帧等待；**UI 事件脚本不再加速**——UI 脚本里的等待与按帧推进的界面补间（如主动技牌的滑出/滑回动画）是配套的，单独缩短等待会导致主动牌使用后 alpha 停在约 0（牌“消失”而不显示冷却）。修复与默认档位无关：无论几倍速，主动牌冷却动画都按原生节奏播放。
- 战斗外的保存防抖窗口加大（800 ms / 最长 2600 ms / 最小间隔 1200 ms），并在检测到场景切换时把尚未落盘的保存重新起算防抖，让“点地图存档 + 进入场景存档”尽量合并为一次真实写盘。
"""

for p, pairs in [
    (root / 'README.md', common),
    (root / 'release' / 'README.md', common + [
        ('saveDebounceMs: 350,      // 突发防抖', 'saveDebounceMs: 800,      // 突发防抖'),
        ('saveDebounceMaxMs: 1500,  // 持续请求下的最长等待', 'saveDebounceMaxMs: 2600,  // 持续请求下的最长等待'),
        ('saveMinIntervalMs: 1000,  // 两次真实保存启动的最小间隔', 'saveMinIntervalMs: 1200,  // 两次真实保存启动的最小间隔'),
    ]),
    (ws / 'content' / 'README.md', common),
    (ws / 'description.txt', common + [
        ('默认 4×，可调 1–8×。只缩短战斗中 UI / 公共事件 / 片段事件里 n ≥ 5 的固定帧等待；1–4 帧轮询、毫秒等待、动画速度不改。',
         '默认 4×（游戏内右下角 WitchFlow 菜单可关闭或选 2×/3×/4×/6×/8×）。只缩短战斗中公共事件 / 片段事件里 n ≥ 5 的固定帧等待；UI 事件脚本不加速，避免主动技等界面动画错位；1–4 帧轮询、毫秒等待、动画速度不改。'),
        ('預設 4 倍，可調 1–8 倍', '預設 4 倍（遊戲內 WitchFlow 選單可關閉或選 2/3/4/6/8 倍）'),
        ('default 4x, adjustable 1-8x', 'default 4x (in-game WitchFlow menu: off or 2x/3x/4x/6x/8x)'),
        ('UI / 公共事件 / 片段事件', '公共事件 / 片段事件（UI 事件脚本不加速）'),
    ]),
]:
    s = p.read_text(encoding='utf-8')
    s2 = repl(s, pairs)
    if p.name == 'README.md' and p.parent == root:
        pass
    if s2 != s:
        p.write_text(s2, encoding='utf-8')
        print('updated', p)
    else:
        print('unchanged', p)

# Append the menu section to the two witch-flow READMEs once.
for p in [root / 'release' / 'README.md']:
    s = p.read_text(encoding='utf-8')
    if '## 战斗加速菜单' not in s:
        s = s.rstrip() + '\n' + menu_note
        p.write_text(s, encoding='utf-8')
        print('appended menu section to', p)

# Build release script + workshop content script
src = (root / 'src' / 'witch-flow.js').read_bytes()
shutil.copyfile(root / 'src' / 'witch-flow.js', root / 'release' / 'WitchFlow' / 'script.js')
shutil.copyfile(root / 'src' / 'witch-flow.js', ws / 'content' / 'script.js')
print('copied script bytes', len(src))

# Rebuild zip
zpath = root / 'WitchFlow-v0.3.0-exp.2.zip'
with zipfile.ZipFile(zpath, 'w', zipfile.ZIP_DEFLATED) as z:
    for rel in ['WitchFlow/script.js', 'install.cmd', 'install.ps1', 'README.md', 'uninstall.cmd', 'uninstall.ps1']:
        z.write(root / 'release' / rel, rel)
print('zip', zpath.stat().st_size)
