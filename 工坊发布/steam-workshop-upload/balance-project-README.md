# WitchBalance v0.3.0

《魔女黏糊笔记》（游戏 1.14）战斗平衡补丁。依据实测机制：护甲≈临时生命；闪避牌是“点数小者成功”的比小机制；中毒是“中毒量 ≥ 生命值即斩杀”的延迟处决。

## v0.3.0 新增 / 调整

- **闪避守护（dodgeGuard，新增）**：我方打出的手牌是闪避牌，且本回合最终点数“小者胜”（我方点数 < 敌方点数）时，该回合敌方对我方施加的负面状态全部被拒绝（addStatus 返回 false）。敌方自身增益（例如敌方给自己叠护甲/蓄力/增伤）不受影响；我方获得的增益也不受影响。
  - 通过 GameCommand.startUICommand 跟踪我方点击的是哪张手牌（卡牌1/2/3），用玩家变量 10（我方最终点数）和 11（敌方最终点数）比较；这两个变量由引擎写入，面板与结算共用。
  - 骰子重掷（道具/主动技/状态 86）之后写入的同样是最终点数，所以守护以重掷后的最终结果为准。
  - 只保护“本回合”：进入下一回合时状态重置；只拦截通过 GameBattleData.addStatus 施加的状态类负面效果，直接扣血类伤害不在此规则内。
  - 负面状态判定：内置负面状态 ID 表 + 状态说明含“【负面】”的兜底；敌方施加减益如束缚/眩晕/混乱之眼/视觉夺取/易伤/中毒/燃烧等会被挡，增益（蓄力/增伤/坚固/结界/回复/集群/复活等）不在表内。
- **混乱之眼（状态 40）、视觉夺取（状态 54）**：持续时间改为 2 回合（原 999；v0.2.0 曾为 1 回合）。对应配置 chaosEyeTurns=2、visualTheftTurns=2。
- 保留 v0.2.0：中毒量封顶为生命上限 50%，层数上限 8/8；纯护甲牌 ×1.6（14 张，混合牌跳过 7 张）；闪避牌基础点数 ≤0 者点数 +2（26 张）；永久束缚转 2 回合第 30 号状态；被吞食 2 回合；集群上限 2；命中下限 35%/DOD 50%；宝箱怪奖励与首回合拦截。

## 骰子 / 重掷机制（本轮源码与数据核实）

- 重掷并不是免费无限次：
  - 状态 86 名为“上回合拼点失败”（运行时会出现在玩家/敌人状态栏），与“拼点失败后下一回合可重掷骰子”的规则对应。
  - 道具“每场战斗有 6 次重掷你的骰子的机会。（点击骰子使用）”（道具模块 1 的 id 11）。
  - 主动技“刚才不算”（卡牌 id 1001，type=5，costSP=1，costCD=1，描述“重掷你的骰子”）；卡牌 1001 属于主动技牌组，不是手牌。
  - 道具“灌铅骰子：重掷骰子时，将点数设置为6”；“弹力弹珠：重掷骰子时，使敌人受到2点物理伤害”；“布丁：重掷骰子时，你回复1点生命”；“陀螺：使用主动技后，重掷你的骰子”。
- 重掷确实会覆盖当前骰子/点数：面板上的“友方骰子下限/上限”等只是范围；实际骰子与最终点数由变量 10（我方最终点数）、11（敌方最终点数）、69（我方原始骰）、68（敌方原始骰）记录。
- 实测点数字段：随便扭扭（闪避，点数+2）我方骰 5 +2 → 最终点数 7；同轮敌方 奶油滑步 骰 2 +2 → 4；纸箱守护 dice1 +1 → 点数2 → 护甲 floor(2×1.6)=3（与此前回放一致）。

## 已核实机制（沿用）

- 护甲：变量 33（友方）/34（敌方），抵消物理与法术伤害，回合结束减半；说明原文“【护甲】可以抵消物理伤害和法术伤害，回合结束时减少一半。”
- 中毒：状态 1 overtime=false，事件脚本驱动。回合结束“中毒量 += 当前层数，层数 -= 1”；游戏说明“【中毒量】当生命值不大于中毒量时，清空中毒量并受到等量真实伤害，战斗结束时清除。” 实测 8 血、中毒量 8 → 回合结束直接死亡并清空。毒性量变量 57 友方 / 58 敌方。
- 闪避牌是比小：点数越小越容易闪避成功（用户实机确认）；因此削弱闪避 = 提高点数修正（+2）。
- 状态时长每回合开始时 forwardStatusTime 递减（第 1 回合不减）。

## 配置项（mod/WitchBalance/config.json）

- dodgeCards.pointPenalty / skipPositive / skipZeroMultiplier：闪避牌点数 +2；跳过基础正数牌（污染之路 +2）与零倍率牌（存在消除）
- armorCards.bonusMultiplier / onlyPureArmor：纯护甲牌倍率 1.6 / 只加强纯护甲牌
- dodgeGuard.enabled：闪避骰子胜利时拦截敌方施加给我方的负面状态（默认 true）
- status.bindTurns / swallowTurns / chaosEyeTurns / visualTheftTurns：束缚 2 / 被吞食 2 / 混乱之眼 2 / 视觉夺取 2
- status.clusterMaxStacks：2
- status.poisonLayerCapOnPlayer / poisonLayerCapOnEnemy：8 / 8
- status.poisonAmountCapPercent：50（中毒量上限=生命上限的 50%，0 关闭）
- hit.minHitChance / hit.dodgeStatFactor：35 / 0.5
- mimic.rewardGold / rewardExp / blockFirstTurnDisable：30 / 15 / true

改配置后重启游戏；游戏内可用 window.WitchBalance.reloadConfig() 重读数值配置（已改的卡牌数据需重启才会重新按新参数计算）。

## 运行时查看

    window.WitchBalance.info()
    window.WitchBalance._internal.dodgeState    // 当前回合的闪避守护状态（dodgePlayed / playerPoint / enemyPoint / dodgeWin）

info() 显示版本、钩子（addStatus / getHitResult / poisonVariable / uiCommand）、调整卡牌数量、计数器（poisonCapped / poisonAmountCapped / dodgeDebuffsBlocked / bindsConverted / clusterCapped / statusDurationsTrimmed / mimicsBlocked / errors）与生效配置。

## 创意工坊发布

- 条目：**WitchBalance — 战斗平衡补丁（护甲×1.6 · 闪避守护 · 控制2回合）**
- 链接：https://steamcommunity.com/sharedfiles/filedetails/?id=3864964093 （公开，2026-12-28 发布，v0.3.0）
- 发布内容：`steam-workshop-upload\balance-content`（script.js、config.json、README.md、ScriptNameFlag_WitchBalance）。
- 预览图（1280×720，游戏原生画风）：`steam-workshop-upload\previews_balance\01_hero.jpg`（主视觉，全屏实机画面 + 深色手牌改动卡）、`02_changes.jpg`、`03_dodge_guard.jpg`、`04_usage.jpg`；生成脚本 `steam-workshop-upload\make_balance_images.py`。
- 上传状态：`steam-workshop-upload\item-state-balance.json`；变更说明：v0.3.0 首次发布。

## 安装与回退

当前已安装到游戏 mod/WitchBalance（script.js、config.json、README.md），mod.txt 末尾为 WitchBalance:on。
安装前 mod.txt 已备份为 mod.txt.before-WitchBalance.bak。回退：关闭游戏，删除 mod.txt 中的 WitchBalance:on（或恢复备份），不再加载 mod/WitchBalance 即可。旧版脚本备份：D:\360\witch-balance\archive\script-v0.1.0.js。

## 已知边界

- 闪避守护的“我方”判定为 battler.isEnemy === false；多人队伍时对所有友方目标生效，但点数变量 10/11 来自当前战斗 UI 的双方点数。
- 若同一回合玩家通过额外行动连出多张手牌，以最后点击的那张是否为闪避牌为准（正常规则每回合一张）。
- 被隐藏手牌（千目/视觉夺取的“看不见卡牌”）若引擎把文字清空，则无法从节点文本判断该牌是否为闪避牌，此时守护可能不触发——可在实战遇到时反馈。
- 直接改写目标生命/法力的非状态类负面效果（不经过 addStatus）不在守护范围内。
- 状态 40/54 的 2 回合是基于事件脚本时长的保守值；若实测表明应更长/更短，改 chaosEyeTurns / visualTheftTurns 即可。
- 宝箱怪首回合拦截已通过受控钩子验证，尚未逐场景实战复验。
- 炼金卡出现率、战利品权重、第四章 20 回合限制未包含。
