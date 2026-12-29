# WitchBalance v0.3.2

《魔女黏糊笔记》（游戏 1.14）战斗平衡补丁。**v0.3.1 的目标是降低骰运波动**：回滚 v0.3.0 中会让对局更靠运气的两项闪避改动，保留不依赖骰点的确定性调整。

## v0.3.2 新增：集群每场战斗总获得上限

- 集群（状态 27）每层 = 生命归零时立即回满生命并失去一层，也就是一次复活。此前只限制「同时在身上最多 2 层」，敌人失去一层后再补一层时总复活次数没有上限，战斗可被拖长。
- v0.3.2 新增「每场战斗最多获得 N 层集群」：每个 battler 在一场战斗内通过 `addStatus(27)` 实际获得的集群层数累计封顶；达到上限后再添加直接返回 false（初始层数不计入；每次成功添加按实际增加的层数计）。
- 默认按生命上限分档（`clusterTotalGainCap.mode = 'hp'`）：`MaxHP > 10` → 每场最多获得 5 层；`MaxHP ≤ 10` → 每场最多获得 3 层（阈值与两档次数可改）。
- 也可改为固定上限：`mode: 'fixed'`，所有怪统一用 `fixedGains`（默认 4）；或 `enabled: false` 关闭总获得上限。
- 同时在身上最多 2 层（`clusterMaxStacks`）继续生效；`烧烤` 清除集群不算获得、不退还额度；`巢`（最后一层集群消失后 +30 生命上限并回满）照常触发。
- 计数按 battler 独立；新战斗（新 battler / `GameBattle` 对象变化 / `battleRound` 变小）自动清零；上限在首次获得时按当时 MaxHP 冻结。
- 计数器：`info().counters.clusterGainsBlocked`（总量封顶拦截次数）与 `clusterCapped`（同时层数上限拦截次数）；状态 27 的游戏内说明会追加相应规则。
- 尚不按游戏难度分档；当前提供 hp / fixed 两种模式。

## v0.3.1 调整（相对 v0.3.0）

- **闪避牌 +2 已回滚**：v0.3.0 给 26 张闪避牌点数 +2；由于本作闪避是「点数小者成功」，这实际缩小了闪避成功区间、更吃骰运。v0.3.1 默认 `dodgeCards.pointPenalty: 0`，闪避牌恢复原点数。
- **闪避守护改为默认关闭（保留为可选）**：v0.3.0 默认开启的「闪避成功 → 敌方本回合施加的负面状态全部拒绝」代码仍在，但默认 `dodgeGuard.enabled: false`。它把整回合负面状态是否生效押在一次骰点比较上（赢了全挡、输了全吃），放大运气权重；想要更偏赌博体验时可手动开启。
- 其余确定性改动保持不变（见下）。

## 当前默认生效的改动（v0.3.1）

- **纯护甲牌 ×1.6**：14 张纯护甲牌（纸箱守护 / 被子守护 / 水气球变大魔法 / 大锅守护 / 认知互换 / 法力亲和 / 自我安慰 / 石壁 / 煤精灵 / 蛛网陷阱 / 圆盾 / 闭棺 / 感官屏蔽 / 沉睡）护甲倍率 ×1.6；混合护甲牌 7 张跳过。敌方护甲牌（如蛛网陷阱）同样生效。
- **永久控制改为 2 回合**：永久束缚转为普通束缚 2 回合（状态 30）；被吞食 2 回合；混乱之眼 2 回合；视觉夺取 2 回合。
- **中毒**：层数上限 8/8；中毒量上限 = 生命上限 50%（保留「中毒量 ≥ 生命值即清空并造成等量真实伤害」的延迟处决）。
- **集群上限 2 层**。
- **命中**：DOD 只按 50% 计入命中；最低命中率 35%。
- **宝箱怪**：奖励 金币 30 / 经验 15；第 1 回合拦截其施加的 25 / 32 / 44 控制状态。

## 可选功能（默认关闭）：闪避守护

- 开启方式：`mod/WitchBalance/config.json` 中把 `"dodgeGuard": { "enabled": true }`，重启游戏。
- 行为：我方打出闪避牌，且本回合最终点数更小（点数小者胜）时，该回合敌方通过 `GameBattleData.addStatus` 施加给我方的负面状态全部被拒绝（addStatus 返回 false）；敌方增益（给自己叠护甲/蓄力/增伤）与我方增益不受影响；直接扣血不在范围。
- 判定：通过 `GameCommand.startUICommand` 跟踪点击的手牌是否为闪避牌；用玩家变量 10（我方最终点数）/ 11（敌方最终点数）比较，重掷后的最终点数为准；变量 69/68 记录原始骰子。
- 风险提示：这是靠骰点决定整回合负面状态是否生效的机制，会明显提高运气权重；仅在想要这种体验时开启。

## v0.3.0 的闪避改动（留作记录 / 可手动恢复）

- 恢复「闪避牌 +2」：config.json 设 `dodgeCards.pointPenalty: 2`（会给基础点数 ≤0 的 26 张闪避牌加点；跳过基础正数牌与零倍率牌）。
- 闪避守护与闪避点数调整的钩子/代码仍在，只是默认不生效。

## 骰子 / 重掷机制（源码与数据核实）

- 重掷并不是免费无限次：状态 86「上回合拼点失败」对应拼点失败后下一回合可重掷；道具「每场战斗有 6 次重掷」（道具模块 1 的 id 11）；主动技「刚才不算」（卡牌 id 1001，type=5，costSP=1，costCD=1，描述「重掷你的骰子」）属于主动技牌组，不是手牌。
- 重掷会覆盖当前骰子/最终点数：变量 10（我方最终点数）、11（敌方最终点数）、69（我方原始骰）、68（敌方原始骰）。
- 闪避牌是比小：点数越小越容易闪避成功；因此给闪避牌加点 = 削弱闪避。
- 护甲是临时生命：变量 33（友方）/34（敌方），抵消物理与法术伤害，回合结束减半。
- 中毒：状态 1，overtime=false，事件脚本驱动；回合结束「中毒量 += 当前层数，层数 -= 1」；层数变量 57/58（友方/敌方）。
- 状态时长每回合开始时 forwardStatusTime 递减（第 1 回合不减）。

## 配置项（mod/WitchBalance/config.json）

- `dodgeCards.pointPenalty`：**0（v0.3.1 默认）**；>0 时给基础点数 ≤0 的闪避牌加点
- `dodgeCards.skipPositive` / `skipZeroMultiplier`：pointPenalty > 0 时的跳过规则（污染之路 +2；存在消除等零倍率牌）
- `armorCards.bonusMultiplier` / `onlyPureArmor`：1.6 / true
- `dodgeGuard.enabled`：**false（v0.3.1 默认）**；true 开启可选守护
- `status.bindTurns` / `swallowTurns` / `chaosEyeTurns` / `visualTheftTurns`：2 / 2 / 2 / 2
- `status.clusterMaxStacks`：2（同时在身上的层数上限）
- `status.clusterTotalGainCap`：`{ enabled: true, mode: 'hp', hpThreshold: 10, highHpGains: 5, lowHpGains: 3, fixedGains: 4 }`（v0.3.2：每场战斗总获得层数上限；`mode: 'hp'` 按生命上限分档，`'fixed'` 统一用 `fixedGains`）
- `status.poisonLayerCapOnPlayer` / `poisonLayerCapOnEnemy`：8 / 8
- `status.poisonAmountCapPercent`：50（0 关闭）
- `hit.minHitChance` / `hit.dodgeStatFactor`：35 / 0.5
- `mimic.rewardGold` / `rewardExp` / `blockFirstTurnDisable`：30 / 15 / true

改配置后重启游戏；`window.WitchBalance.reloadConfig()` 可重读数值配置（已改的卡牌数据需重启才会重新按新参数计算）。**旧版 config.json 若仍是 `pointPenalty: 2` / `dodgeGuard.enabled: true`，v0.3.1 脚本会按配置执行**——请用新版 config.json 覆盖旧配置。

## 运行时查看

    window.WitchBalance.info()
    window.WitchBalance._internal.dodgeState    // 闪避守护状态（关闭时无意义）

info() 显示版本、钩子（addStatus / getHitResult / poisonVariable / uiCommand）、调整卡牌数量、计数器（poisonCapped / poisonAmountCapped / dodgeDebuffsBlocked / bindsConverted / clusterCapped / clusterGainsBlocked / statusDurationsTrimmed / mimicsBlocked / errors）与生效配置。

## 创意工坊发布

- 条目：**WitchBalance — 战斗平衡补丁（护甲×1.6 · 控制2回合 · 降波动）**
- 链接：https://steamcommunity.com/sharedfiles/filedetails/?id=3864964093 （v0.3.2，2026-12-28 傍晚更新公开）
- 发布内容：`steam-workshop-upload\balance-content`（script.js、config.json、README.md、ScriptNameFlag_WitchBalance）。
- 预览图（1280×720，游戏原生 UI 拼贴风，v0.3.1 重做）：`steam-workshop-upload\previews_balance\01_hero.jpg`（主视觉）、`02_changes.jpg`、`03_dodge_guard.jpg`（改为「闪避回滚 + 可选守护」说明）、`04_usage.jpg`；生成脚本 `steam-workshop-upload\make_balance_images.py`。
- 上传状态：`steam-workshop-upload\item-state-balance.json`；描述文件 `balance-description.txt`。

## 安装与回退

当前已安装到游戏 mod/WitchBalance（script.js、config.json、README.md），mod.txt 末尾为 WitchBalance:on。安装前 mod.txt 已备份为 mod.txt.before-WitchBalance.bak。回退：关闭游戏，删除 mod.txt 中的 WitchBalance:on（或恢复备份）即可。旧版脚本备份：archive/script-v0.1.0.js、archive/script-v0.2.0.js、archive/script-v0.3.0.js、archive/script-v0.3.1.js。

## 已知边界

- 闪避守护为可选功能（默认关闭）：多人队伍时对所有友方目标生效，但点数变量 10/11 来自当前战斗 UI 的双方点数。
- 若同一回合玩家通过额外行动连出多张手牌，以最后点击的那张是否为闪避牌为准（正常规则每回合一张）。
- 被隐藏手牌（千目 / 视觉夺取的「看不见卡牌」）若引擎把文字清空，则无法判断该牌是否为闪避牌；该功能默认关闭。
- 直接改写目标生命/法力的非状态类负面效果（不经过 addStatus）不在守护范围。
- 状态 40/54 的 2 回合是基于事件脚本时长的保守值；若实测应更长/更短，改 chaosEyeTurns / visualTheftTurns 即可。
- 宝箱怪首回合拦截已通过受控钩子验证，尚未逐场景实战复验。
- 集群（v0.3.2）：每场战斗总获得上限按首次获得时的 MaxHP 分档并冻结；若 MaxHP 在战斗中因 buff 变化不会重算上限。玩家与敌人同样适用该规则（当前按 MaxHP 分档，不区分阵营）。
- 炼金卡出现率、战利品权重、第四章 20 回合限制未包含。
