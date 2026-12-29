# WitchFlow · 魔女黏糊笔记战斗流程加速

《魔女黏糊笔记》1.14 的本地客户端 mod。当前版本为 **v0.3.0-exp.5（异步保存引擎实验版）**；稳定回退包 **v0.1.0** 与旧实验包 **v0.2.0-exp.1** 均保留在仓库中。

## 目录

- `src/witch-flow.js`：可读源码。
- `release/WitchFlow/script.js`：可安装脚本，与源码字节一致。
- `release/install.cmd`、`release/uninstall.cmd`：Windows 安装/卸载入口。
- `WitchFlow-v0.1.0.zip`：稳定版回退包。
- `WitchFlow-v0.2.0-exp.1.zip`：旧异步存档实验版分发包（原样保留）。
- `WitchFlow-v0.3.0-exp.5.zip`：本版分发包（原样保留旧包之外新增）。
- `tests/`：隔离 Node 测试；不会连接游戏或修改正式存档。

## 快速开始

1. 退出游戏并备份 `savedata`。
2. 解压对应版本，运行 `install.cmd`；或把 `WitchFlow/script.js` 放到 `…\魔女黏糊笔记\mod\WitchFlow\script.js`。
3. 建议 `mod.txt` 中 **WitchQoL 排在 WitchFlow 之前**（让 WitchQoL 的原生保存包装器处于 WitchFlow 内层；否则提前成功回调可能被 WitchQoL 误当成真实保存完成）。
4. 重启游戏，进入战斗。`WitchFlow.getDiagnostics()` 可查看帧缩短与异步保存计数（`asyncSave`）。

## 保存策略（v0.3.0-exp.5）

- 默认 `saveMode: 'async'`：所有 `saveGlobalData(onFin, null/undefined)` 请求下一 tick 回调成功，事件脚本不再等待落盘或备份；`globalData != null` 的显式数据调用保持原生同步透传。
- 真实保存严格串行：防抖 1200 ms、最长等待 4000 ms、最小启动间隔 5000 ms；突发合并为 1 次、在途期间最多追加 1 次 trailing save，不并发堆积。回合外约 5 秒窗口内的多次存档请求合并为一次真实写盘。
- `ObjectUtils.jsonSerialize` 的 `format: true`（4 空格缩进）被强制改为 `false`：存档更小、序列化与写盘更快；调用计数见 `getDiagnostics().jsonSerialize`。
- 生活存档（`life.gcdata`）的 `.gcdatabak → clone → delete` 三步改为 `fs.renameSync(bak → gcdata)` + 确认删除回调：省掉一次整文件拷贝和一次删除，失败时回退原生路径；统计见 `getDiagnostics().savePath`。
- **战斗内每回合最多 1 次真实写盘**，时机为新回合开始/发牌/玩家拿回操作权窗口（或战斗结束后对未保存尾部的战斗外 flush）；同一回合其余 save 命令只合并记账，不逐个写盘。
- 战斗外（房间到达、离开房间到地图选择、宝箱房间等）仍按实际存档请求异步合并写盘。
- 可切换 `room`（战斗内完全不写、战斗结束 flush）、`deal`（仅在发牌/控制检查点有存档命令时写一次，尾部战斗结束 flush）、`native`（完全不拦截）；`setAsyncSave(false/true)` 兼容旧版（false → native，true → async）。
- 详细接口、诊断字段、风险与回退见 [`release/README.md`](release/README.md)。

## 版本选择

- **v0.3.0-exp.5 / 实验（当前）**：战斗固定帧等待缩短（默认 `speed: 4`，游戏原生设置菜单可关闭或选择倍率；UI 事件脚本不加速）+ 串行异步保存引擎，战斗内每回合至多一次真实写盘。
- **v0.2.0-exp.1 / 旧实验**：战斗检查点提前回调但后台每次真实保存仍执行且可并发（实测最多 3 个并发、QoL 保存后卡顿明显）。
- **v0.1.0 / 稳定**：只缩短战斗中的长帧等待，默认 `speed: 4`，不拦截保存。

## 仓库说明

本仓库是个人 mod 源码与发行包备份；不包含游戏本体、游戏资源、正式存档或用户凭据。非官方 mod，与游戏作者无关。
