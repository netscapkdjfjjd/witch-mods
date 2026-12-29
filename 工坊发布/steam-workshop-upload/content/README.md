# WitchFlow v0.3.0-exp.5（异步保存引擎实验版）

《魔女黏糊笔记》NW.js / GameCreator 1.14 的客户端流程加速 mod。保留 v0.1.0 的战斗固定帧等待缩短（默认 4×），并把保存/写盘机制改为**串行异步、按回合与房间边界合并**的保存引擎。

> v0.3.0-exp.5 新增：场景切换后重新起算的写盘至少再等 `saveSceneSettleMs`（默认 2500 ms），让宝箱房 / 房间进入的写盘避开转场动画，减少点击宝箱房时的卡顿感。
>
> 这是实验版，不是稳定版。`WitchFlow-v0.1.0.zip` 与 `WitchFlow-v0.2.0-exp.1.zip` 原样保留，可随时回退。本版不修改快照内容、随机数、伤害、骰子、费用、奖励或磁盘存档格式；只改变「何时真正调用原生保存、何时恢复游戏事件脚本」。

## 安装 / 回退

- **创意工坊订阅**：在物品页点击「订阅」。启动器通常会自动把 `WitchFlow:on` 写入 `mod.txt`；若没有，请手动加一行 `WitchFlow:on` 后重启游戏。
- 本地安装：将 `WitchFlow\script.js` 复制到 `…\魔女黏糊笔记\mod\WitchFlow\script.js`；或解压仓库分发包后使用 `install.cmd`（自动找游戏目录，其他位置用 `-GameDir`）。
- 建议加载顺序：**WitchQoL 在 WitchFlow 之前**。WitchFlow 在 `setTimeout(0)` 时包住当前最外层的 `SinglePlayerGame.saveGlobalData`；WitchQoL 先加载时其原生保存包装器已在里层，WitchFlow 位于最外层，提前回调不会触发 WitchQoL 的提前快照。反过来（WitchFlow 在 WitchQoL 之前）WitchQoL 会成为外层包装，可能把 WitchFlow 的提前成功回调查看成原生保存完成。如加载顺序无法保证，请先只用 `native` 模式或回退旧版。
- 重启游戏，进入战斗。标题栏带 `mod版本` 说明已进入 mod 环境。
- 回退：用 `WitchFlow-v0.2.0-exp.1.zip` 或 `WitchFlow-v0.1.0.zip` 内的脚本覆盖 `mod\WitchFlow\script.js`，或运行卸载脚本。回退前退出游戏，并确认最后一次保存已完成（本版回调提前于落盘）。
- 现有 WitchQoL v0.2.3 的校验缓存会进一步降低真实保存完成后的快照热路径耗时；两者可一起使用，但需按上面的加载顺序。

## 保存策略（默认 `async`）

每个被拦截的 `saveGlobalData(onFin, null/undefined)` 请求：

1. **下一 tick 回调成功**：用 `setTimeout(0)` 给事件脚本投递一次 `true`，不等 zip/AES/磁盘/WitchQoL 快照。`globalData != null` 的显式数据调用**完全不拦截**：同步调用原函数、保留返回值与原生回调语义。
2. **真实保存严格串行**：同一时刻最多一个原生保存 in-flight；期间的请求只记账为 `dirty`，完成后最多追加一次 trailing save。突发用 1200 ms 防抖合并、4000 ms 最长等待封顶、5000 ms 最小启动间隔（回合外约 5 秒窗口内的多次请求合并为一次真实写盘）；检测到场景切换时把尚未落盘的战斗外保存重新起算防抖，让“点地图保存 + 切入场景保存”尽量合并为一次；`flushSave()` 可手动触发一次（仍受串行/回合约束）。
   序列化阶段：`ObjectUtils.jsonSerialize` 的 `format: true`（4 空格缩进）被强制改为紧凑输出（不修改调用方传入的 options），存档更小、序列化和写盘更快；计数见 `getDiagnostics().jsonSerialize`。备份轮次：`life.gcdatabak` 写完后，WitchFlow 用 Node `fs.renameSync` 直接把它改名为 `life.gcdata`（同目录原子替换），并由包装后的 `FileUtils.deleteFile` 确认该 `.bak` 已处理，从而省掉原生的整文件 clone 与 delete 两次 I/O；改名失败时回退原生 clone/delete。统计见 `getDiagnostics().savePath`。
3. **战斗内每回合最多一次真实写盘**：仅在 `GameBattle.state === 2 && playerControlEnabled === true && inTurnStage === 2(或未定义)` 且 `battleRound` 尚未写过的新回合开始/发牌/玩家拿回操作权窗口启动；回合内其余 save 命令只计入 `dirty/suppressedBattle/coalesced`。若回合内发生了未落盘的尾部请求，下一个回合窗口（由 250 ms watcher 检测）或战斗结束后的战斗外 flush 负责写入最新状态。战斗中真实保存失败不会在同一回合重试；留到下一回合/战斗结束/后续请求重试。
4. **战斗外**：房间到达、离开房间进入地图选择、宝箱房间按“走了”等实际存档请求走同一套异步防抖合并；`room` 模式退回“战斗内完全不写、战斗结束统一 flush”，`deal` 模式仅在发牌/控制权检查点有存档命令时写一次（尾部留到战斗结束），`native` 模式完全不改 `saveGlobalData`。
5. **失败处理**：原生同步抛错被捕获并计数（`realFailed/syncErrors`），不崩游戏、不二次回调、不给脚本发假失败；战斗外自动重试一次，再次失败后停止自动重试（`errorHold`），直到新的请求或 `flushSave()` 到达；之后 watcher 不会空转重试。

### 可配置项

```js
window.WitchFlowConfig = {
  speed: 4,                 // 1–8，默认 4
  enabled: true,
  saveMode: 'async',        // 'async'(默认) | 'room' | 'deal' | 'native'
  saveDebounceMs: 1200,     // 突发防抖
  saveDebounceMaxMs: 4000,  // 持续请求下的最长等待
  saveMinIntervalMs: 5000,  // 两次真实保存启动的最小间隔（回合外 5 秒窗口合并）
  saveSceneSettleMs: 2500,  // 场景切换后至少再等多久才启动真实写盘（exp.5）
  saveRetryDelayMs: 1000    // 战斗外失败后的自动重试延迟
};
WitchFlowConfig.asyncSave = false; // 旧 v0.2 开关：等价于 saveMode:'native'；true → 'async'
```

### 运行时接口

```js
WitchFlow.version                    // "0.3.0-exp.4"
WitchFlow.setSaveMode('async'|'room'|'deal'|'native')
WitchFlow.getSaveMode()
WitchFlow.setAsyncSave(false|true)   // false → native；true → async（兼容旧版）
WitchFlow.getAsyncSave()             // 是否拦截保存（saveMode !== 'native'）
WitchFlow.setSaveTiming({ debounceMs, maxDebounceMs, minIntervalMs, retryDelayMs })
WitchFlow.getSaveTiming()
WitchFlow.flushSave('manual')        // 立即尝试一次真实保存（串行+回合限制仍生效）
WitchFlow.setSpeed(4) / getSpeed() / enable() / disable() / isEnabled()
WitchFlow.getDiagnostics()           // 帧缩短 + asyncSave 遥测
WitchFlow.uninstall()                // 恢复 waitFrame 与 saveGlobalData 原函数，清理 timer，投递未决 ack
```

`getDiagnostics().asyncSave` 兼容旧字段并扩展：

- 兼容：`enabled`、`hooked`、`mode`、`requested`、`deferredCalls`、`earlyCallbacks`、`suppressedBattle`、`scheduledOutside`、`coalesced`、`realStarted`、`realCompleted`、`realFailed`、`syncErrors`、`pending`（in-flight 真实保存数，串行下为 0/1）、`queued`（有待写状态为 1）、`dirty`、`maxPending`（串行下最大为 1）、`backgroundMs`、`battleExitsFlushed`、`lastDecision`、`lastReason`。
- 新增：`explicitPassthrough`、`battleRequests`、`outsideRequests`、`scheduledBattle`、`retriesScheduled`、`inFlight`、`errorHold`、`timerArmed`、`lastDurationMs`、`maxDurationMs`、`avgDurationMs`、`battleRealStarted`、`outsideRealStarted`、`lastBattleSavedRound`、`battleRound`、`playerControlReady`、`debounceMs`、`maxDebounceMs`、`minIntervalMs`、`retryDelayMs`、`lastError`、`ackErrors`。

## 与旧版的行为差异 / 风险

- **回调提前于落盘**：事件脚本收到成功时真实保存可能仍在防抖/队列/写入中；若此时游戏崩溃、断电或玩家强杀进程，最新进度可能丢失，但磁盘上上一份完整存档仍在。未做完整崩溃/断电恢复压力测试，不建议在唯一存档无备份时长期开启。
- **战斗内不再每次保存命令都写盘**：每个回合最多 1 次真实写盘（外加战斗结束后的尾部 flush），因此从“结束回合”到下一回合的 3–4 次保存会合并为下一回合窗口的 1 次。若角色在回合中途强退且尚未跨过下一回合/战斗结束，当前回合的尾部改动可能未落盘。`room` 模式风险更高（整场战斗不写），仅作为可选策略。
- **依赖 `GameBattle` 字段**：回合窗口判断使用 `state/playerControlEnabled/inTurnStage/battleRound`（与现有探测/草稿一致）。若实际版本字段缺失或行为不同，代码会退化为“战斗内不写、战斗结束 flush”，不会并发写盘或阻塞事件脚本；实机字段行为仍需主代理在运行中游戏验证。
- **显式 `globalData != null` 调用**仍同步写盘，不受本引擎合并/加速控制（游戏自身行为）。
- **QoL 加载顺序**见上文；若 WitchQoL 在 WitchFlow 之后才包住 `saveGlobalData`，提前 ack 可能触发其提前快照。
- 实机效果：v0.3.0-exp.1 已在本机游戏内实测（10 回合 41 次战斗内存档请求 → 真实写盘 10 次，最大积压 1，保存完成时主线程 jank 约 39–55ms，旧版同位置 381–495ms）；v0.3.0-exp.3 的「UI 事件脚本不加速」「设置菜单倍率入口」「新防抖/场景切换合并」已装入并验证部分（设置菜单 DOM 在游戏原生设置 UI 中显示、档位切换 3×/4× 立即生效并写入 localStorage；主动牌冷却已由用户实机确认修复；地图点击 vs 场景切换的合并仍待复核）。本仓库的 Node 测试与临时目录基准只能证明逻辑与不阻塞，不等于全流程实机验证。

## 验证记录

- Node 单元测试（`tests/witch-flow.test.js` 4 组；`tests/async-save.test.js` 11 组，含新增的 jsonSerialize 紧凑输出/不修改调用方 options/卸载恢复测试）：全部通过。覆盖可控 fake clock/timer/interval 下的默认模式战斗内每回合最多一次写盘（回合过渡/控制权窗口）、回合内多次请求不额外写盘、战斗外突发合并/防抖上限/最小间隔、严格串行与单次 trailing、显式 `globalData` 透传（含 0/''）、QoL 风格外层包装只在真实完成时抓快照、`room/deal/native` 策略、同步抛错与异步失败计数/不二次回调/重试、卸载与切换恢复原函数并清理 timer、重载不双层包装、诊断字段。
- 旧版实测背景（v0.2.0-exp.1，来自主代理）：从“结束回合”到下一回合 3–4 次真实保存（约 3 秒内），旧实现每次后台保存约 900 ms、最多 3 个并发、平均约 900 ms、159 次/约 422 秒；WitchQoL 每次保存完成有 381–495 ms 主线程冻结，关闭 autoBackup 后最大卡顿约 68 ms。v0.3.0-exp.3 以“每回合至多 1 次 + 严格串行 + QoL 缓存”针对这两处瓶颈。
- **v0.3.0-exp.5 实机验证（已做）**：在运行中的游戏（NW.js，游戏 1.14，9 个 Mod 启用）重载后确认 `WitchFlow.version === "0.3.0-exp.4"`、`getSaveTiming()` 返回 `{debounceMs:1200,maxDebounceMs:4000,minIntervalMs:5000,retryDelayMs:1000}`、`getDiagnostics().asyncSave` 的 timing 字段一致且 `hooked:true`；`getDiagnostics().jsonSerialize.compact === true`，启动期间真实序列化调用已被改写（`calls`/`formatDisabled` 均增加），手动调用返回 `{"a":1,"b":[2,3]}`（无换行）且调用方 `options.format` 未被修改。
- **仍未验证**：未做完整剧情/战斗全流程回归、SL 读档、宝箱房/多场战斗与断电/崩溃恢复测试；导入真实 9-Mod 环境后强制触发了 2 次真实保存：`realStarted=2 / realCompleted=2 / realFailed=0`，`getDiagnostics().savePath = {installed:true, cloneCalls:2, renames:2, deleteAcks:2, fallbacks:0}`，`life.gcdata` 正常落盘且 `life.gcdatabak` 不残留；改名失败回退与断电恢复未做压力测试，真实写盘节省幅度未做受控前后基准。

## 包内文件

- `WitchFlow\script.js`：本实验版可安装脚本（与项目 `src\witch-flow.js` 字节一致）。
- `ScriptNameFlag_WitchFlow`：游戏/启动器识别用的空标记文件，必须保留。
- `README.md`：本说明。
- 仓库分发包（不在创意工坊内容内）：`WitchFlow-v0.3.0-exp.5.zip`，以及未改动的 `WitchFlow-v0.1.0.zip`、`WitchFlow-v0.2.0-exp.1.zip` 回退包。

## 战斗加速菜单（v0.3.0-exp.5）

- 默认仍为 **4×**（`speed: 4`），与旧版一致；不再需要手改 `WitchFlowConfig`。
- 游戏原生「设置」界面里、原生「战斗加速」一行的右侧新增 WitchFlow 倍率按钮：**关**（原速）或 **2× / 3× / 4× / 6× / 8×**；选择立即生效，并保存到浏览器本地存储（`localStorage['witchflow.speed']`），下次启动沿用。
- 加速只作用于战斗中的 **公共事件 / 片段事件** 固定帧等待；**UI 事件脚本不再加速**——UI 脚本里的等待与按帧推进的界面补间（如主动技牌的滑出/滑回动画）是配套的，单独缩短等待会导致主动牌使用后 alpha 停在约 0（牌“消失”而不显示冷却）。修复与默认档位无关：无论几倍速，主动牌冷却动画都按原生节奏播放。
- 战斗外的保存防抖窗口加大（1200 ms / 最长 4000 ms / 最小间隔 5000 ms），并在检测到场景切换时把尚未落盘的保存重新起算防抖，让“点地图存档 + 进入场景存档”尽量合并为一次真实写盘。
- 保存 JSON 去掉 4 空格缩进（`ObjectUtils.jsonSerialize` hook，`format:true` → 紧凑）；生活存档备份路径用 `fs.renameSync(life.gcdatabak → life.gcdata)` 替代原生 clone + delete。


## 退出安全（v0.3.0-exp.5）

- `pagehide` / `beforeunload`：若还有未落盘的待写保存（dirty 或防抖计时中），立即绕过回合/最小间隔限制开始一次真实写盘；若此时原生保存在途，`beforeunload` 会返回「正在写入存档…」让 NW.js/Chromium 提示等待。
- `visibilitychange`（页面隐藏/切后台）：调用 `flushSave('visibility-hidden')`，只在不违反回合与最小间隔约束时提前写盘，不额外制造写盘。
- 诊断新增 `exitFlushes`。注意：这仍是尽力而为——NW.js 关闭时异步写盘可能来不及完成，彻底防丢档需要配合正常退出或等 `getDiagnostics().asyncSave.pending === 0`；生活存档的 `.bak→clone→delete` 已改为 `fs.renameSync(life.gcdatabak → life.gcdata)`（失败时自动回退原生 clone/delete），统计见 `getDiagnostics().savePath`。
