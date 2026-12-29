# -*- coding: utf-8 -*-
from pathlib import Path

p = Path(r'D:\360\魔女黏糊笔记Mod工作区\Mod源码与发布\WitchQoL\README.md')
s = p.read_text(encoding='utf-8')
s = s.replace('# WitchQoL · 时光手札 v0.2.3', '# WitchQoL · 时光手札 v0.3.0', 1)
v030 = '''## v0.3.0：缩略图、自定义上限、命名留存、一键读档、删除快照

- **真实截图缩略图**：自动（原生进度 / 槽位）与手动快照在保存时用 `Laya.stage.drawToCanvas(...)` 渲染整个 stage 到离屏画布（游戏 WebGL canvas 直接 `toDataURL` 是空白/黑图，实测不可用），缩到 320 宽 JPEG（质量 0.6）写入 `native-preview.txt`，并沿用 `preview:true` + `previewSha256` 的封存校验；写失败不影响快照本体。黑屏/空白帧（采样最大亮度 < 6）不生成缩略图，回退到游戏原生 `screenshotImg`（槽位）或文字占位。
- **自定义自动页上限**：`autoKeep` 可为 1–100 的任意整数（`sanitizeSettings` 与 `setAutoKeep` 同时放宽；非整数向下取整，越界拒绝）；设置里 5/10/20 预设保留，新增数字输入 + 「应用」立即轮转。两个桶（native-slot / automatic）仍各自独立计数；手动与恢复前快照不参与轮转。
- **自定义命名留存**：`runtime.backupNow(label)`（UI 里「名字（可留空）」输入框 + 「立即留存」）；名字清洗为单行 ≤40 字，写入 `manifest.details.label`；列表/详情显示为「手动留存 · 名字」。留空与旧行为一致。
- **一键读档直达该时刻**：详情里的「立即读档」直接 `confirmRestore(id)`（不再经过确认框）→ 写 `pending-restore.json` → 180ms 后 `location.reload()` → 新启动先做 `pre-restore` 保全再替换文件 → `bootInfo.status === 'restored'` 时设一个 500ms 轮询（独立于 hook ticker，因为安装保存 hook 后原 ticker 会被清掉）等待标题 UI（`GameUI.uiDatas['1']`），找到「继续」按钮（name 含 继续 或子文本归一化后含 继续，向上找 `hasCommand[0]` 的可点击祖先）后调用 `GameCommand.startUICommand(btn, 0, null)` 一次，直接载入该存档时刻；120s 超时或失败会写日志并提示手动点「继续」。只在本次启动确实恢复成功时才自动点。
- **删除快照**：`Core.deleteSnapshot(id, o)`（校验 ID、可删损坏快照、不要求先 inspect；拒绝删除排队恢复的目标 `backupId` 与恢复前保全 `preRestoreId`；删完清缓存）与 `runtime.deleteBackup(id)`（refreshing 列表、消息、日志）。UI：有效快照详情里「删除快照」按钮两次点击确认；损坏条目右上角「删除」同样二次确认。删除只删快照目录，不影响 `savedata` 当前存档；`wq-del-invalid` 点击会 stopPropagation，不改变选中。
- **测试**：新增 `tests/v030.test.js`（Core 标签/删除/挂起保护；runtime 自定义上限/命名/删除/自动继续），并更新旧测试（版本号、autoKeep 7 合法、一键恢复流程）。`node --test tests/core.test.js tests/runtime.test.js tests/native-art.test.js tests/ui.test.js tests/bundle.test.js tests/v021.test.js tests/v030.test.js` → **51/51 通过**。
- **实机验证（2026-12-28，游戏 1.14 / NW.js，本机）**：v0.3.0 构建（134,546 字节，SHA-256 `91931a475ca96e4d61ea39959433ee50e0c471d4bb765b7ea284a216a45f5f03`）装入 `mod\\WitchQoL\\script.js` 并重载；手动留存「测试标签」生成 320×180 真实标题画面 JPEG（12,307 字符 data URL，非黑）；手札显示标签、缩略图、命名输入、上限输入（应用 12 → 立即轮转、预设 10 还原）、「立即读档」「删除快照」按钮；用该快照执行一次 confirmRestore → 启动恢复 42ms → 约 4.4s 后自动点标题「继续」，日志出现「恢复完成后自动进入（标题「继续」）」，游戏离开标题直接进入存档时刻。测试触发多次重载曾生成 22 份重复 pre-restore 及 1 份测试手动快照，已用 `deleteBackup` 清理（剩 25 份原有/正常快照）。
- **注意（开发用）**：通过 `D:\\360\\witch-click\\lab\\send.py` 发送 `location.reload()` 时，因为 `command.json` 仍在、重载后 WitchClickLab 会再次执行同一命令 → 无限重载循环。发送 reload 后应立刻发送一个无害命令覆盖 `command.json`（或让脚本自身在 `bootInfo.status==='restored'` 时跳过）。游戏内 `confirmRestore` 的 `location.reload()` 不经 lab，不受此影响。

'''
marker = '## v0.2.3：保存后热路径优化'
if '## v0.3.0：' not in s:
    s = s.replace(marker, v030 + marker, 1)
s = s.replace('`v0.2.3`', '`v0.3.0`')
s = s.replace('自动回归 **49 / 49 通过**', '自动回归 **51 / 51 通过**（含 v0.3.0 新增 2 组）')
p.write_text(s, encoding='utf-8')
print('README updated')
