# -*- coding: utf-8 -*-
from pathlib import Path

p = Path(r'D:\360\魔女黏糊笔记Mod工作区\文档\HANDOFF-2026-12-28.md')
s = p.read_text(encoding='utf-8')
s = s.replace('地图点击合并待实机确认；主动牌修复待实机确认（游戏重载后确认冷却显示）；异步提前回调意味着退出/断电可能丢最新未落盘进度（未做退出前 flush/提示）；',
              '地图点击合并待实机确认；**主动牌冷却显示已由用户实机确认修复（2026-12-28）**；退出安全已有 v0.3.0-exp.3（pagehide/beforeunload/visibility flush，仍待一次实机退出验证）；')
s = s.replace('- ✅ UI 事件脚本不再加速（修主动牌使用后消失/不进冷却）— 待实机复核',
              '- ✅ UI 事件脚本不再加速（修主动牌使用后消失/不进冷却）— **已由用户实机确认（2026-12-28）**')
p.write_text(s, encoding='utf-8')
print('handoff marked verified')

p2 = Path(r'D:\360\魔女黏糊笔记Mod工作区\Mod源码与发布\WitchFlow\release\README.md')
s2 = p2.read_text(encoding='utf-8')
s2 = s2.replace('主动牌冷却实机与场景合并仍待复核', '主动牌冷却已由用户实机确认修复；地图点击 vs 场景切换的合并仍待复核')
p2.write_text(s2, encoding='utf-8')
print('flow readme marked verified')
