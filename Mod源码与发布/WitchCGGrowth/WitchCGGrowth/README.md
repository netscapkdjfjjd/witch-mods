# WitchCGGrowth v0.2.0 — 战败 CG 只收录图鉴，技能点改由首次击败发放；图鉴 CG 查看器支持多插画翻页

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
## v0.2.0 新增：图鉴 CG 查看器多插画翻页（原型）

在游戏里右键/图鉴进入**敌人图鉴**、选中一个已解锁战败 CG 的敌人并点「看看你的 CG」后，底部会出现翻页条：

    ◀ 上一张     2 / 3     下一张 ▶

- 点击「上一张 / 下一张」循环翻页；键盘 ← / → 也可翻页（`illustrationKeys: true`）。
- **第 1 页**永远是敌人原版的 `cg`（玩家字符串 32 指向的图片）；多出来的页来自下面两处，按顺序去重后追加：
  1. `config.json` → `illustrations`：[ 例如 `"2001": ["asset/image/事件/cg/999.png", "mod/WitchCGGrowth/cg/my_art.png"]` ]（键是敌人 actor id；可写游戏 asset 路径或相对游戏根目录的自定义图片路径）。
  2. 自动扫描 `<游戏目录>/mod/WitchCGGrowth/cg/`：文件名以 `<actorId>_` 开头、扩展名为 png/jpg/jpeg/webp 的文件，按文件名排序追加（如 `2001_2.png`、`2001_3.png`）。
- 当前原型在 `mod/WitchCGGrowth/cg/` 里放了三张自制测试插画（`2001_2.png`、`2001_3.png`、`2002_2.png`），用于验证史莱姆 3 页、果冻菇 2 页；不需要时删掉这些文件或改 `illustrationDir` 即可。
- 判定「CG 查看器正在显示」= `GameUI.isOpened(4005) && GameUI.isOpened(2006)`；翻页只改 UI 4005 里 `$32` 大图节点的 `image`，**不改玩家字符串 32、不改游戏数据、不写存档**。
- 切到另一个敌人（玩家字符串 32 变化）会自动回到第 1 页；关闭查看器也会复位。
- 这只是显示层翻页：**「看看你的 CG」按钮是否出现仍由游戏原版条件决定（该敌人的战败 CG 已解锁）**；尚未做「按战败次数逐张解锁」之类的记录。战败结算界面仍显示原版那一张 CG，不受翻页影响。
- 实现备注：翻页条由 Laya 节点画在 `Laya.stage` 最上层；点击判定走 `document` 的捕获阶段 mousedown 监听（游戏自己的 UI 点击路由不会给 Mod 新建的 Laya 节点派发鼠标事件）。

### 新增配置项（v0.2.0）

| 键 | 默认 | 说明 |
| --- | --- | --- |
| `illustrationsEnabled` | true | 多插画翻页总开关 |
| `illustrationAutoScan` | true | 自动扫描 `cg/` 目录 |
| `illustrationDir` | `mod/WitchCGGrowth/cg` | 自定义插画目录（相对游戏根目录） |
| `illustrations` | {} | 按 actor id 显式追加的插画路径列表 |
| `illustrationKeys` | true | CG 查看时用 ←/→ 翻页 |

`WitchCGGrowth.info().illustrations` 可查看：`viewerActive / actorId / pageCount / index / pages / dir`；`stats.illustrationSwitches` 是翻页计数。
