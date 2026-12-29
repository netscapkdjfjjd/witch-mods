# -*- coding: utf-8 -*-
from pathlib import Path

p = Path(r'D:\360\魔女黏糊笔记Mod工作区\文档\HANDOFF-2026-12-28.md')
s = p.read_text(encoding='utf-8')
s = s.replace('- ⏳ 原生保存 `.bak→clone→delete` 双写 + 全量序列化（未改；只减少调用次数）。',
              '- ❌ 原生保存 `.bak→clone→delete` 双写 + 全量序列化：**用户决定不做（2026-12-28，“那算了吧”），保持原样**；只减少真实保存调用次数。')
s = s.replace('原生保存仍是 `.bak` 写 + clone + delete 双写（未改）；Steam Cloud 冲突（用户侧）；读档黑屏（游戏 bug）。',
              '原生保存 `.bak` 双写与格式：用户决定不做（保持原样）；Steam Cloud 冲突已于 2026-12-28 13:07 实机解决（选本地存档 + 重启 Steam，云日志 Upload OK / File is in sync / all sync\'d up）；读档黑屏（游戏 bug）。')
s = s.replace('- **仍未做**（下一步）：退出/断电防丢档（WitchFlow 退出前 flush/提示）；战斗加速扩展到毫秒等待（有风险）；原生保存双写（未改）；Steam Cloud 冲突（用户侧）；读档黑屏（游戏 bug）。',
              '- **仍未做 / 已决定不做**：战斗加速扩展到毫秒等待（有风险，未做）；原生保存双写与存档格式（用户决定不做）；退出安全 flush 已有 exp.3（待一次实机退出验证）；Steam Cloud 冲突已解决（13:07 上传 OK、in sync）；读档黑屏（游戏 bug，未处理）。')
p.write_text(s, encoding='utf-8')
print('decision recorded')
