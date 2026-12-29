# -*- coding: utf-8 -*-
from pathlib import Path

p = Path(r'D:\360\魔女黏糊笔记Mod工作区\文档\HANDOFF-2026-12-28.md')
s = p.read_text(encoding='utf-8')

# 1) lab reload-loop hazard note in section 2
anchor = '- 游戏日志/输出：`D:\\360\\witch-click\\lab\\gate.log`。'
note = ('- **重载循环陷阱（lab）**：通过 `send.py` 发送 `location.reload()` 后，`command.json` 仍保留该命令；WitchClickLab 在每次页面重载后 `last=null`，会再次执行同一命令 → 无限重载循环。发送 reload 后要立刻发送一个无害命令覆盖 `command.json`（或让脚本在 `bootInfo.status === \'restored\'` 时跳过）。游戏内 `confirmRestore` 直接调用 `location.reload()`，不经 lab，不受影响。\n')
if '重载循环陷阱' not in s:
    s = s.replace(anchor, anchor + '\n' + note, 1)

# 2) append v0.3.0 completion status to section 5
old_tail = '**测试影响（改代码时要同步）**：'
add = '''**v0.3.0 已完成（2026-12-28）**：
- 源码 `src/core.js`（新增 `deleteSnapshot`、`normalizeLabel`、manifest label）、`src/runtime.js`（VERSION 0.3.0；capturePreview 用 `Laya.stage.drawToCanvas` → 320 宽 JPEG；captureNative 用 `capturePreview() || gamePreview`；backupNow(label)；deleteBackup(id)；setAutoKeep 支持 1..100；自动继续：armAutoContinue/stopAutoContinueTimer/tryAutoContinue/findContinueButton（匹配 name 含“继续”或文本归一化含“继续”，向上找 hasCommand[0] 的可点祖先，`GameCommand.startUICommand(btn,0,null)`；500ms 独立定时器，120s 超时；dispose 清理））、`src/ui.js`（EXTRA_CSS；命名输入 `.wq-name-input`+`.wq-mini-primary`；上限输入 `.wq-keep-input`+`.wq-keep-apply`；`.wq-restore` 改为直接 `confirmRestore(id)` 的“立即读档”；详情 `.wq-del` 二次确认、损坏条目 `.wq-del-invalid`；标题/列表显示 label）。
- 构建：`release/WitchQoL/script.js` **134,546 字节，SHA-256 `91931a475ca96e4d61ea39959433ee50e0c471d4bb765b7ea284a216a45f5f03`**（fingerprint 16426e2810c56472）；`release/WitchQoL-0.3.0.zip` 50,563 字节 SHA-256 `e9e8b72a45d983d8de60f1858de3f4181c8b16fadfdd9cb7537236138f15ee4e`（7 成员/6 校验）。测试 **51/51 通过**（新增 `tests/v030.test.js`；旧测试改了版本号、autoKeep 7 合法、一键恢复流程、bundle 版本/流程）。
- 实机（2026-12-28 本机 1.14）：v0.3.0 装入 `mod\\WitchQoL\\script.js` 并重载；手动留存「测试标签」→ 320×180 真实标题画面 JPEG（12,307 字符 data URL，非黑，已另存 `steam-workshop-upload\\qol-preview-test.jpg` 查看）；手札显示标签/缩略图/命名输入/上限输入（应用 12 → 自动轮转、预设 10 还原）/立即读档/删除快照；`confirmRestore` → 启动恢复 42ms → 约 4.4s 自动点标题「继续」，日志 `恢复完成后自动进入（标题「继续」）`，游戏离开标题直接进入存档时刻。测试循环生成的 22 份重复 pre-restore + 1 份测试手动快照已用 deleteBackup 清理，剩 25 份正常快照。
- 注意：`installNativeHooks()` 成功后原 `ticker` 会被清掉（只用于 hook 重试），所以自动继续必须用自己的定时器（已实现 `autoTimer` 500ms）。`capturePreview` 在空白/黑帧（最大亮度<6）返回 null；实测个别过渡帧快照没有预览、之后恢复（可接受）。
- **仍未做**（下一步）：退出/断电防丢档（WitchFlow 退出前 flush/提示）；战斗加速扩展到毫秒等待（有风险）；原生保存双写（未改）；Steam Cloud 冲突（用户侧）；读档黑屏（游戏 bug）。
- WitchQoL 0.3.0 **尚未发布工坊**（用户此前要求暂不发布，等验收）。发布前还要更新工坊说明/preview 图（`previews_qol` 是新功能的旧版 preview 素材，需重做或更新）。

**测试影响（改代码时要同步）**：'''
if '**v0.3.0 已完成（2026-12-28）**' not in s:
    s = s.replace(old_tail, add, 1)

p.write_text(s, encoding='utf-8')
print('handoff updated', len(s))
