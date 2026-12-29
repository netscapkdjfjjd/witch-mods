# -*- coding: utf-8 -*-
from pathlib import Path

p = Path(r'D:\360\魔女黏糊笔记Mod工作区\文档\HANDOFF-2026-12-28.md')
s = p.read_text(encoding='utf-8')
if 'v0.3.0-exp.3' not in s:
    s = s.replace('- 版本记录：0.1 → 0.2-exp.1 → 0.3.0-exp.1（异步引擎）→ 0.3.0-exp.2（UI 不加速/设置菜单/新防抖）。GitHub 未提交 0.3 变更。',
                  '- 版本记录：0.1 → 0.2-exp.1 → 0.3.0-exp.1（异步引擎）→ 0.3.0-exp.2（UI 不加速/设置菜单/新防抖）→ **0.3.0-exp.3（退出安全）**。GitHub 未提交 0.3 变更。\n'
                  '- **v0.3.0-exp.3（退出安全）**：新增 `installExitHooks/removeExitHooks/exitFlushHandler/visibilityFlushHandler`；`pagehide`/`beforeunload` 若有待写（dirty/timer/seq）则 `startRealSave(eng,"pagehide-flush",true)` 绕过回合与最小间隔立即写盘，保存在途时 `beforeunload` 设 `returnValue="正在写入存档…"` 提示等待；`visibilitychange` 隐藏时 `api.flushSave("visibility-hidden")`（仍遵守回合/间隔）；`startRealSave` 增加 `force` 参数（force 时不改 `lastBattleSavedRound`）；诊断新增 `exitFlushes`。构建 46,235 字节 SHA-256 `5ceb812ce62bfaa57180fb24fae071ce09d5673649e420993996a1bbf6bfb88f`；zip `WitchFlow-v0.3.0-exp.3.zip` 20,549 字节 SHA `3383177038ad780c525a772113af38c86534d2668149da04da813fbbcc6b465f`；测试 2/2 文件通过。已装入游戏 `mod\\WitchFlow\\script.js`（SHA 5ceb812c…），**需重载页面/重启才生效**。工坊上传（item 3864857466）首次 EResult=2 超时失败，正在后台重试（见 `steam-workshop-upload\\exp3-upload*.log`）；未重试成功前工坊线上仍是 exp.2。\n'
                  '- exp.2 实机补验：设置菜单入口（原生设置 UI 6）打开时 `#witchflow-settings` 为 `wf-settings wf-open`，位置约 (272,421) 223×33，按钮 关/2×/3×/4×/6×/8×，点 3× → speed 3、点回 4× → speed 4 且 localStorage=4；关闭设置后 `display:none`。主动牌冷却与地图合并仍在游戏里待验证（当前一轮战斗进行中，未打断）。')
    p.write_text(s, encoding='utf-8')
    print('handoff exp3 updated')
else:
    print('already has exp.3')
