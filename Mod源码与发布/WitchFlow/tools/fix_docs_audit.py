# -*- coding: utf-8 -*-
from pathlib import Path

# --- QoL README stale lines ---
p = Path(r'D:\360\魔女黏糊笔记Mod工作区\Mod源码与发布\WitchQoL\README.md')
s = p.read_text(encoding='utf-8')
old_thumb = '真实新开一局时，原生存档槽位回调确实提供了截图，快照写入了预览并记录摘要。但打开手札查看该页时，缩略图位置实际呈黑色/空白，未能看到可辨认的卡片画。**原始图是游戏生成的，显示为何不正确尚未定位，必须视为仍故障。** 不把“文件已保存”“界面未报错”或测试替身当作截图可用的证明。'
new_thumb = '**v0.3.0 已修复**：v0.2.x 时游戏原生槽位提供的截图在手札里显示为黑/白图（原因未定位）；v0.3.0 改用 `Laya.stage.drawToCanvas(...)` 重新渲染整个 stage 再缩成 320 宽 JPEG 缩略图（直接对游戏 WebGL canvas `toDataURL` 得到的是空白黑图），自动/手动快照都会抓真实画面，写入时带 `previewSha256` 校验；空白过渡帧（采样最大亮度<6）不生成预览，回退到文字占位/游戏原生截图。实机已验证（2026-12-28，手动留存「测试标签」抓到真实标题画面 320×180 非黑）。'
if old_thumb in s:
    s = s.replace(old_thumb, new_thumb)
old_keep = '- 自动页按普通自动页与原生槽位页分别保留，默认各 10 份，可选 5/10/20；手动页、恢复前保全页不参与自动轮换。槽位缩略图问题如上，不承诺所有卡片都有图。'
new_keep = '- 自动页按普通自动页与原生槽位页分别保留，默认各 10 份，可选 5/10/20 或自定义 1–100（v0.3.0）；手动页、恢复前保全页不参与自动轮换。自动/手动快照现在都带真实截图缩略图（空白过渡帧除外，回退文字占位）。'
if old_keep in s:
    s = s.replace(old_keep, new_keep)
old_test = 'tests/bundle.test.js tests/v021.test.js`；基准命令'
new_test = 'tests/bundle.test.js tests/v021.test.js tests/v030.test.js`；基准命令'
if old_test in s:
    s = s.replace(old_test, new_test)
p.write_text(s, encoding='utf-8')
print('qol README updated')

# --- WitchFlow release README verification status ---
p2 = Path(r'D:\360\魔女黏糊笔记Mod工作区\Mod源码与发布\WitchFlow\release\README.md')
s2 = p2.read_text(encoding='utf-8')
old_line = '- 实机效果（回合内写盘次数、帧冻结下降、QoL 热路径耗时）需主代理在游戏内复核；本仓库只完成了隔离 Node 测试与临时目录基准。'
new_line = '- 实机效果：v0.3.0-exp.1 已在本机游戏内实测（10 回合 41 次战斗内存档请求 → 真实写盘 10 次，最大积压 1，保存完成时主线程 jank 约 39–55ms，旧版同位置 381–495ms）；v0.3.0-exp.2 的「UI 事件脚本不加速」「设置菜单倍率入口」「新防抖/场景切换合并」已装入并验证部分（设置菜单 DOM 在游戏原生设置 UI 中显示、档位切换 3×/4× 立即生效并写入 localStorage；主动牌冷却实机与场景合并仍待复核）。本仓库的 Node 测试与临时目录基准只能证明逻辑与不阻塞，不等于全流程实机验证。'
if old_line in s2:
    s2 = s2.replace(old_line, new_line)
old_bad = '- **未验证**：未在运行中的游戏/NW.js 中加载本版；未实测真实流程（宝箱房间、地图选择、多场战斗、胜负结算、SL 读档）；未做断电/崩溃恢复测试。请主代理安装后以 `WitchFlow.getDiagnostics().asyncSave` 的 `requested/battleRequests/battleRealStarted/realCompleted/realFailed/maxPending/backgroundMs` 与帧时序复核；这不是稳定版。'
new_bad = '- **已做/未做**：本版已在本机游戏（NW.js / 1.14）中加载并运行，设置菜单倍率入口已实测；v0.3.0-exp.1 的回合内写盘次数与卡顿数据已有实机记录。**未完整实测**：宝箱房间与地图选择的合并写盘、主动牌冷却（UI waitFrame 修复后）、多场战斗/胜负结算/SL 读档、断电/崩溃恢复测试（异步提前回调仍可能丢未落盘进度）。请以 `WitchFlow.getDiagnostics().asyncSave` 的 `requested/battleRequests/battleRealStarted/realCompleted/realFailed/maxPending/backgroundMs` 与帧时序复核；这不是稳定版。'
if old_bad in s2:
    s2 = s2.replace(old_bad, new_bad)
p2.write_text(s2, encoding='utf-8')
print('flow release README updated')

# --- root HANDOFF status consistency ---
p3 = Path(r'D:\360\魔女黏糊笔记Mod工作区\文档\HANDOFF-2026-12-28.md')
s3 = p3.read_text(encoding='utf-8')
s3 = s3.replace('- **本地已安装但未发布**：`WitchQoL` v0.2.3（用户明确“还不满意暂时不要发布”）。正在改 v0.3.0：缩略图、自定义上限、命名留存、一键读档直达、删除快照（进行中）。',
                '- **本地已安装但未发布**：`WitchQoL` **v0.3.0**（完成：缩略图、自定义上限、命名留存、一键读档+自动继续、删除快照、恢复后安静窗口；用户要求本地验收后再决定是否发布）。旧 v0.2.3 仍在 release/ 中。')
s3 = s3.replace('**v0.3.0 五项待实现（本次正在做）**', '**v0.3.0 五项已实现（详情见本节后「v0.3.0 已完成」，以下保留需求原文）**')
s3 = s3.replace('- ⏳ **WitchQoL 五项（缩略图/自定义上限/命名留存/一键读档直达/删除快照）— 正在实现**',
                '- ✅ **WitchQoL 五项（缩略图/自定义上限/命名留存/一键读档直达/删除快照）+ 恢复后安静窗口 — 已实现并实机验证（v0.3.0，本地未发布）**')
p3.write_text(s3, encoding='utf-8')
print('handoff status updated')
