# WitchCGGrowth v0.1.0 — 战败 CG 只收录图鉴，技能点改由首次击败发放

《魔女黏糊笔记》1.14 客户端本地 Mod。它把「战败 CG 解锁」和「粉红黏液（技能点）」拆开：
解锁新的战败 CG 只进图鉴，不再给点；改为**每个带战败 CG 的敌人首次被击败时 +1 点**。

## 改了什么

- **拦截战败 +1**：原版战败结算会执行 `世界变量 15014 += 1` 并置 `玩家开关 15039 = 1`（显示「粉红黏液+1」）。
  Mod 在该开关被置 1 时把 15014 回退 1 点，并把 15039 改成 0，于是不显示「粉红黏液+1」。
  判定条件很窄：必须紧跟在一次 `15014 +1` 之后（默认 2500ms 内）且当前值与之相等，才会回退。
- **首次击败奖励**：战斗胜利时读取本场敌方角色（`GameBattle.enemyBattlers`），对尚未记录「已击败」的敌人：
  记录进存档并 `世界变量 15014 += 1`（同步玩家变量 66）。同一个敌人的首次击败只给一次。
- **界面说明**：打开魔女研究界面（UI 3020）时，把悬停在「粉红黏液」标签上弹出的说明（原「每次解锁一张新的战败cg可获取1点粉红粘液…」）替换成新规则。
- **不碰**：粉色成就 +1（事件 ws130）、魔女研究升级/退还（sui3020）、帽子对话的「粉红黏液加/减」、免肝作弊 +20。

## 数值核对（游戏 1.14）

- 粉红黏液 = 世界变量 `15014`，玩家变量 `66` 是研究界面显示用的镜像。
- 魔女研究 14 项升级总花费 30 点（可随时开关并退点）。
- 带战败 CG 的敌人共 34 个（含宝箱怪 1001、紫鸩 1004；不含无 CG 的练习纸人 1005）。
- 每个首次击败 +1 → 最多 34 点，足够点满 14 项（30 点）。

## 配置 `mod/WitchCGGrowth/config.json`

| 键 | 默认 | 说明 |
| --- | --- | --- |
| `enabled` | true | 总开关 |
| `suppressDefeatCGPoints` | true | 拦截战败 CG 给的点 |
| `hideDefeatPlusOne` | true | 不显示「粉红黏液+1」 |
| `firstVictoryPoints` | 1 | 每个敌人首次击败给几点 |
| `firstEncounterPoints` | 0 | 每个敌人首次遭遇给几点（默认 0，只记录） |
| `requireCG` | true | 只统计带战败 CG 的敌人（actor.cg 非空） |
| `excludeActorIds` | [1005] | 不计入的 actor id |
| `defeatPointWindowMs` | 2500 | 战败 +1 与 15039=1 的匹配时间窗 |
| `rewriteStudyHint` | true | 改写魔女研究界面说明 |
| `studyHintText` | 见 config | 新说明文字 |
| `debug` | false | 在控制台输出 [WitchCGGrowth] 日志 |

改完配置后可在控制台执行 `WitchCGGrowth.reloadConfig()` 立即生效（或重启游戏）。

## 安装

> 配置查找顺序：`mod/WitchCGGrowth/config.json`（本地安装或玩家覆盖）→ 工坊内容目录里自带 `ScriptNameFlag_WitchCGGrowth` 的文件夹下 `config.json` → 都没有时在本地写一份默认配置。工坊订阅者可直接改本地覆盖文件（从工坊目录复制一份 `config.json` 到 `mod/WitchCGGrowth/`）。

1. 退出游戏；把 `WitchCGGrowth` 文件夹放进 `<游戏目录>/mod/`（里面是 `script.js` 和 `config.json`）。
2. 在 `<游戏目录>/mod.txt` 加一行 `WitchCGGrowth:on`。
3. 重启游戏，标题栏显示「mod版本」。

可与其他脚本 Mod 共存：本 Mod 只在 `Variable.prototype.setVariable/setSwitch` 与 `GameBattle.init/checkBattleIsComplete` 上包一层，调用原实现。

## 数据文件

首次击败/遭遇记录写在 `<游戏目录>/witchcggrowth/progress.json`（与存档分开，不写游戏存档文件）。
`WitchCGGrowth.resetProgress()` 可清空记录。

## 运行期 API

- `WitchCGGrowth.info()`：版本、钩子、当前 15014/66 值、已击败列表、计数与配置。
- `WitchCGGrowth.reloadConfig()`：重读配置。
- `WitchCGGrowth.resetProgress()`：清空遭遇/击败记录。

## 已知边界

- 记录按敌人 `actor.id` 去重，全局一份（不分存档槽/周目）。
- 战败后如果该敌人之前从未被击败过，此时不会补发点数；首次击败时才算。
- 只处理战败 CG 的加点；「粉色成就」等其它 +1 来源保持原样。
- 依赖运行期对象 `Variable` / `Command.gameWorld.variable` / `GameBattle.enemyBattlers`；游戏更新若改这些内部结构需要适配。
- 游戏运行中无法热加载：安装/更新后需重启游戏。
## 实测记录（2026-12-28，游戏 1.14）

- 真实战败（对骷髅兵 3002，经 Surrender 同款流程 `GameBattleData.dead(playerBattler)` → `GameBattle.checkBattleIsComplete()` 触发）：
  原版执行 `worldVar 15014: 0→1` 后紧接 `playerSwitch 15039 = 1`；Mod 回退到 0、把 15039 改回 0，`stats.defeatPointsBlocked = 1`，战败界面无「粉红黏液+1」文本。
- 真实首胜（对骷髅兵 3002）：`worldVar 15014: 0→1`，玩家变量 66 同步为 1；`progress.defeated = {3002}`；重开游戏后研究界面显示粉红黏液 1，且说明文字已是新文案。
- 说明文字通过悬停「粉红黏液」标签显示（游戏原有交互）；`hintPatched` 计数增加，说明组件已被替换。
- 模拟测试：`tests/sim.js`（Node `vm`，47 项断言）覆盖：战败拦截、重复战败不误扣、成就/退还 +1 不误扣、首胜每个敌人一次、无 CG/排除敌人不给点、首次遭遇选项、重载后记录保留不重复发奖、配置重载、UI 文案替换、重置记录。