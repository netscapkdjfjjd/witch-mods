# -*- coding: utf-8 -*-
from pathlib import Path

ws = Path(r'D:\360\魔女黏糊笔记Mod工作区\工坊发布\steam-workshop-upload')
p = ws / 'content' / 'README.md'
s = p.read_text(encoding='utf-8')
s = s.replace('- **战斗等待加速**：默认 4×（可调 1–8×）。只缩短战斗中 UI / 公共事件 / 片段事件里 `n >= 5` 的固定帧等待；1–4 帧轮询、毫秒等待、动画速度不改。',
              '- **战斗等待加速**：默认 4×，游戏内右下角 WitchFlow 菜单可关闭或选 2×/3×/4×/6×/8×（选择会记住）。只缩短战斗中公共事件 / 片段事件里 `n >= 5` 的固定帧等待；**UI 事件脚本不加速**，避免主动技等界面动画与等待错位；1–4 帧轮询、毫秒等待、动画速度不改。')
s = s.replace('  - 战斗外（房间到达、离开房间进入地图选择、宝箱房等）保存请求在下一 tick 确认，真实保存按防抖合并、严格串行；同一时刻最多 1 个真实保存在进行，最多追加 1 次尾部保存。',
              '  - 战斗外（房间到达、离开房间进入地图选择、宝箱房等）保存请求在下一 tick 确认，真实保存按防抖合并（防抖 800 ms / 最长 2600 ms / 最小间隔 1200 ms）、严格串行；检测到场景切换时把尚未落盘的保存重新起算防抖，让“点地图保存 + 切入场景保存”尽量合并为一次；同一时刻最多 1 个真实保存在进行，最多追加 1 次尾部保存。')
s = s.replace('  speed: 4,          // 1–8，默认 4', '  speed: 4,          // 1–8，默认 4（游戏内菜单可改；1 = 关闭加速）')
p.write_text(s, encoding='utf-8')
print('content README fixed')

p = Path(r'D:\360\魔女黏糊笔记Mod工作区\Mod源码与发布\WitchFlow\release\README.md')
s = p.read_text(encoding='utf-8')
s = s.replace('突发用 350 ms 防抖合并、1500 ms 最长等待封顶、1000 ms 最小启动间隔；',
              '突发用 800 ms 防抖合并、2600 ms 最长等待封顶、1200 ms 最小启动间隔；检测到场景切换时把尚未落盘的战斗外保存重新起算防抖，让“点地图保存 + 切入场景保存”尽量合并为一次；')
s = s.replace('saveDebounceMs: 350,', 'saveDebounceMs: 800,')
s = s.replace('saveDebounceMaxMs: 1500,', 'saveDebounceMaxMs: 2600,')
s = s.replace('saveMinIntervalMs: 1000,', 'saveMinIntervalMs: 1200,')
p.write_text(s, encoding='utf-8')
print('release README fixed')
