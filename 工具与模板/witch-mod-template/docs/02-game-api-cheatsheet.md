# 02 · 游戏 API / 数据速查（游戏 1.14 实机验证）

> 以 1.14 本机实测为准；换版本先自行探测。标 ★ 的是这次做 Mod 时实际读取/使用过的字段。

## 全局对象

| 对象 | 用途 | 备注 |
|---|---|---|
| `GameData.customModulePresetDatas` | 预设数据 `P[k]` | `P[6]` 含 1001 宝箱怪数据；`P[10]` 状态表；`P[12]` 卡牌表（1.14 约 1.5 万条，大量是敌人/变体） |
| `GameData.newModuleData(mod, id)` | 新建状态/数据实例 | `newModuleData(10, 30)` 得到状态 30 对象 |
| `GameBattle` | 战斗状态 | ★`state`（2=战斗进行中，1=进入，3=结算）、★`battleRound`、★`playerControlEnabled`、★`inTurnStage`、`playerBattlers` / `enemyBattlers` |
| `GameBattleData.addStatus(targetBattler, statusID, fromBattler, force)` | 施加状态 | ★返回 boolean；成功时给 `currentLayer +1`（不超过 `maxlayer`）并把 `currentDuration = totalDuration`；`force=true` 跳过命中/免疫检查 |
| `GameBattleData.getHitResult(actionType, fromBattler, targetBattler, skill)` | 命中判定 | ★`actionType` 0=普攻/1=技能/2=必中；普攻与 `atkMode==1` 的技能走 `HIT - DOD`，其余技能用 `skill.hit` |
| `GameBattleData.removeStatus(battler, id)` 等 | 状态移除 | — |
| `GameCommand.startUICommand(comp, indexType, inputMessage, onCommandExecuteOver)` | 处理 UI 点击 | ★`indexType===0` 且 `comp.name` 匹配 `^卡牌[123]$` 即玩家点手牌；可跟踪“本回合打出了哪张牌” |
| `GameUI.get(22)` | 战斗 UI（GUI_22） | ★`ui.compsIDInfo[组件id]` 取 Laya 节点；三手牌名 `卡牌1/2/3`，`主动1/主动2`，`敌方卡牌`；遮罩节点见 WitchReadability 的 SLOTS 定义 |
| `SinglePlayerGame.saveGlobalData(onFin, globalData)` | 保存入口 | ★`globalData==null` 走普通生活存档；`saveLifeData` 写 `life.gcdatabak` → clone → 删 bak |
| `FileUtils` | 原生文件工具 | ★`nativePath`（游戏目录）、`cloneFile(from,to,cb)`、`deleteFile(path,cb)`、`save(text,path,...)` |
| `ObjectUtils.jsonSerialize(opts, onFin, type, useWorker)` | 序列化 | ★`opts = {isJson:true, format:true, dataObject}`；WitchFlow 把 `format:true` 改为 `false` 可减小存档 |
| `Game` | 游戏根 | ★`Game.player.variable.getVariable(id)` / `setVariable(id, value)`；`Game.currentScene`（标题/加载时可能为 null） |
| `SteamSDK` / `root.require` | NW.js Node 能力 | `require("fs")`、`require("path")` 可用；Mod 顶层可直接用 loader 兼容别名 `fs` |

## 卡牌表 `P[12]` 的常用字段

- `id`、`name`、`intro`（牌面描述）、`icon`
- ★`type`：本次统计 1.14（15101 条含变体）— 1: 1161（物理攻击类），2: 63（法术类），3: 111（护甲类），4: 29（闪避类），5: 49（主动技），6: 7（特殊/诅咒/连击牌）。实际描述以 `intro` / `intro1` 为准。
- ★`dianshu`（点数修正，闪避牌点数越小越容易成功）、`dianshu1`（点数倍率）
- ★`xiaoguo`（效果倍率，如护甲牌「N 倍点数的护甲」）、`xiaoguo1`
- ★`costSP`（法力消耗）、`costCD`（冷却）、`lianji` / `lianji1`（连击：本回合可再出一张牌）、`type1`、`intro1` / `intro2`（关键词说明）
- `maxlayer` 等状态字段在 `P[10]`；卡牌上的 `intro` 改完记得重跑补丁或重启

## 状态表 `P[10]`（已核实）

| id | 名称 | 说明 / 备注 |
|---|---|---|
| 1 | 中毒 | `maxlayer` 999；overtime=false，事件脚本驱动；每回合结束「中毒量 += 层数，层数 -1」；中毒量≥生命值时清空并受等量真实伤害 |
| 25 / 32 / 44 | 宝箱怪第 1 回合控制状态 | WitchBalance 在 `battleRound <= 1` 且来源为 `actor.id === 1001` 时拦截 |
| 27 | 集群 | `maxlayer:999`；生命归零立即回满并失去一层（=一次复活）；如要限制可同时限层数/每场总获得 |
| 30 | 束缚（普通） | `currentLayer` 当回合数用；WitchBalance 把 38 转为 30 并设 2 回合 |
| 33 | 被吞食 | `totalDuration` 999 → 改为 2 |
| 38 | 束缚（原永久） | 原版 `totalDuration` 999 |
| 40 | 混乱之眼 | 999 → 2 |
| 42 | 巢 | 最后一层集群消失后获得 30 生命上限并回满 |
| 46 | 增生菇 | 偶数回合获得一层集群；触发集群后生命上限 -50% 并失去该被动 |
| 54 | 视觉夺取 | 对方看不到自己的两张手牌；千目据此调整出牌；战斗开始给对手牌库加一张【发呆】；999 → 2 |
| 86 | 上回合拼点失败 | 与「拼点失败后下回合可重掷」相关 |

## 玩家变量（★已验证）

| id | 含义 |
|---|---|
| 10 / 11 | 我方 / 敌方最终点数（含加成、减益、重掷后的结果） |
| 69 / 68 | 我方 / 敌方原始骰子值 |
| 33 / 34 | 我方 / 敌方护甲（≈临时生命，抵消物理与法术伤害，回合结束减半） |
| 57 / 58 | 我方 / 敌方中毒量 |

## 机制速记

- 闪避牌是「比小」：最终点数更小的一方闪避成功 → 给闪避牌加点 = 削弱闪避。
- 出牌：每回合从 3 张手牌出 1 张 + 2 个主动技槽（主动1/主动2，按法力/冷却使用）；`lianji` 牌打出后可再出一张。
- 存档：`savedata/life.gcdata`（生活存档）与 `savedata/gamedata1.gcdata`（槽位）；Steam 云只同步 `savedata/*.gcdata`。
- 游戏内提示性文本可从语言表 `asset/orzi/languages/*.json`、`assetList.json` 查；卡牌/状态数据以运行时 `GameData.customModulePresetDatas` 为准。
- 玩家可见文本可能被语言文件替换；不要靠写死中文文案推断内部 id。
