# -*- coding: utf-8 -*-
from pathlib import Path

p = Path(r'D:\360\魔女黏糊笔记Mod工作区\文档\HANDOFF-2026-12-28.md')
s = p.read_text(encoding='utf-8')
old = '- 注意：`installNativeHooks()` 成功后原 `ticker` 会被清掉'
new = ('- **v0.3.0 追加（12:33）**：恢复后“又多了几个存档”根因是**游戏自身**：saveGlobalData 追踪栈显示“继续”后 '
       '`Command.customCommand_4006`（事件脚本保存命令）经 `SinglePlayerGame.startTriggerCommandV2/triggerEvent/ClientMsgSender.requestTriggerEvent` '
       '在 ~0.3s 内发出 4 次保存请求（ui=1），WitchFlow 合并为 1 次真实写盘，QoL 自动记页便记录为 1 个 auto 页'
       '（并非 QoL/WitchFlow 主动发起的保存）。为此加入**恢复后安静窗口**：`restoreQuietUntil`（恢复启动 +15s；自动点继续后再 +8s），'
       '`captureNative` 在窗口内跳过自动记页并写日志 `恢复后安静窗口：跳过自动记页`。重新构建 135,301 字节 SHA-256 '
       '`dcf14654b8bc1360f1e86ee097b295def49d3f19312daf805ed7c3127ce919a7`，51/51 测试通过，已安装；实机验证 auto-continue 后的原生保存被安静窗口跳过、无新增 auto 页'
       '（恢复前保全 pre-restore 仍会正常生成 1 页）。\n'
       + old)
if '恢复后安静窗口' not in s:
    s = s.replace(old, new, 1)
    p.write_text(s, encoding='utf-8')
    print('handoff updated')
else:
    print('already')
