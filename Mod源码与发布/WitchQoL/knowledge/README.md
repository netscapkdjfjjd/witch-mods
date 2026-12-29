# 项目知识库（SQLite 自动导出）

> 请改种子/数据库后重新导出。这里只放经过分级的内部研究笔记，不包含原始存档、截图、OCR 原文或发布载荷。

## 分级与防污染规则

| 级别 | 含义 | 收录规则 |
|---|---|---|
| A | 已复核事实或已定产品决定 | 直接复验或明确决定；附范围与来源 |
| B | 直接观察（样本/版本受限） | 单次/小样本观察；不外推，升级需复验 |
| C | 外部转述（未独立验证） | 公开报告；不能写成已证实事实 |
| D | 假设或未知（不得当事实引用） | 假设与未知；必须写明验证或排除方法 |
| X | 已废止（只保留历史） | 被新证据取代；默认查询和正文排除 |

- 细粒度状态：`verified` 已验证：实机、自动测试或直接字节检查得到，注明范围；`observed` 已观察：一次或少量直接观察，尚不足以外推；`reported` 外部报告：公开玩家反馈或审计转述，未独立复验；`hypothesis` 假设：有线索但尚未证实；`decision` 决定：产品/架构取舍及理由；`unknown` 未知：待动态验证的问题；`superseded` 已废止：保留历史，不再作为当前行为。
- 分类回答“是什么领域”，等级回答“证据有多硬”，scope 回答“适用于哪个版本/环境”；三者不可互相替代。
- 发布包与游戏目录都不包含本数据库。未经复核的子代报告不得自动升为 A。

## 分级总览

| 级别 | 词条数 |
|---|---:|
| A | 16 |
| B | 21 |
| C | 7 |
| D | 7 |
| X | 2 |

词条合计 53；分类 21；来源记录 100；实测点 10。A 也可包含已定产品决定，不是对客观真理的绝对背书。

## 知识治理

分类、证据分级、范围与防污染规则。

#### [子代报告先当线索，不自动升级为事实](#K-AGENT-ADMISSION) · `K-AGENT-ADMISSION`

**A · decision** · 置信 1.00 · 重要度 5/5 · 标签：准入, 子代, 证据

**适用范围：** 多智能体协作

并行子代的静态/动态报告进入数据库前由主线核对来源和范围；仅为转述的记 C，有线索未证实的记 D。只有主线复验、自动测试或直接读取得到的结果才能记 A/verified。

来源：`用户 m01864`（不要污染）

#### [原始记录与研究库、发布包物理隔离](#K-RAW-BOUNDARY) · `K-RAW-BOUNDARY`

**A · decision** · 置信 1.00 · 重要度 5/5 · 标签：发布卫生, 防污染, 隐私

**适用范围：** 知识库与所有发行物

数据库只存审阅后的原子结论和来源定位，不存原始存档、截图、录屏、OCR 逐帧输出或用户账号。原始材料留在 diagnostics/ 与 research/，绝不进发布 zip、游戏目录或公共仓库。

来源：`用户 m01853、m01864`（写入分类数据库；做好分级不污染）

#### [知识按领域、证据等级、范围三维管理](#K-TIERING) · `K-TIERING`

**A · decision** · 置信 1.00 · 重要度 5/5 · 标签：schema, 分级, 防污染

**适用范围：** 全部项目知识

分类回答属于什么问题；A/B/C/D/X 等级回答证据有多硬；scope 记录版本与实验环境。低等级内容保留标签但不得冒充已证实事实。

A：直接复验或已定决定；B：单次/小样本直接观察，不外推；C：公开报告或未独立复核的转述；D：假设与未知；X：已废止。状态细分为 verified/observed/reported/hypothesis/decision/unknown/superseded。CLI 默认排除 X；v_canonical 视图只含 A。

来源：`knowledge/kb.py`（schema 与默认查询规则）

## 产品方向与边界

以玩家直接感受为目标的取舍，明确不做什么。

#### [节奏功能单开新 Mod，不继续塞入 WitchQoL](#P-NEW-MOD) · `P-NEW-MOD`

**A · decision** · 置信 1.00 · 重要度 5/5 · 标签：兼容框架, 原生UI, 架构, 独立Mod

**适用范围：** 新节奏 Mod 的硬约束

新节奏能力是独立 Mod：可单独安装/卸载，不依赖 WitchQoL 的代码或数据即可工作。加速或删减的选项放进游戏原生 UI 菜单，同时用兼容层避免污染其他 Mod 的钩子。WitchQoL v0.2.2 保持冻结。

来源：`m01848`（你尽量单开一个mod来制作，然后把加速或者说删减给植入游戏原生的UI菜单，或者说做个兼容框架）；`m01794`（批准定向优化）

#### [不发布没有测得收益的倍率卖点](#P-NO-UNMEASURED-SPEED) · `P-NO-UNMEASURED-SPEED`

**A · decision** · 置信 1.00 · 重要度 5/5 · 标签：撤回, 证据门槛, 诚实标注

**适用范围：** 所有节奏档位

若同操作对照没有稳定收益，或跳过提示/改变结果/损害控制，则撤回该档；不得用测试数量、界面完成度或后台文件写入代替体验证据。

来源：`m00873`（功能多不等于体验改善）；`m01791`（只缩短证实安全的等待）

#### [当前主目标是减少每次出牌的等待并保留控制感](#P-UX-FIRST) · `P-UX-FIRST`

**A · decision** · 置信 1.00 · 重要度 5/5 · 标签：优先级, 控制感, 玩家体验

**适用范围：** v0.2.2 之后的产品方向

玩家直接感受到的是点牌后多久有反馈、动画是否拖沓、操作是否被抢或误触。节奏研究只处理这些可感知等待；备份/回滚退居次要实验功能，不再作为主卖点或继续扩张。

用户指出 v0.2.1 把精力过度放在撤销事故上，缺少同操作前后体验证明。v0.2.2 已撤回无收益证据的倍率。新目标必须用同一操作的实机前后对照说话，未测到收益不发布。

来源：`m00873`（纠正产品方向）；`m01791`（批准定向缩短等待）；`m01794`（确认开始执行）

## 玩法与战斗体验

已了解的规则、玩家摩擦与需要测量的操作。

#### [实机确认的一张牌会经历动画、敌方结算与新回合重发](#G-OBSERVED-TURN) · `G-OBSERVED-TURN`

**B · observed** · 置信 0.90 · 重要度 4/5 · 标签：分段, 战斗流程, 操作反馈

**适用范围：** v0.2.1 原速对照，仅 WitchQoL 隔离，单次操作

原速隔离运行中，点出护甲牌后手牌收起、中间出现结算/掷骰演出，敌方行动导致生命变化，随后回合与 MP 更新，最后才重新出现可操作的新手牌。等待并非一次固定延迟，而是连续几段。

具体原速起点、伤害、回合与手牌时间见 V-BASELINE。新 Mod 应针对这些阶段分别找安全公共钩子，而不是粗暴加速全局时钟。

来源：`diagnostics/pacing/runs/s1-r3`；`diagnostics/pacing/detail-baseline.py`

关联：`refines` → `V-BASELINE`

#### [公开新手指南描述的基础骰子战斗规则](#G-CORE-GUIDE) · `G-CORE-GUIDE`

**C · reported** · 置信 0.65 · 重要度 2/5 · 标签：二手, 战斗规则, 骰子

**适用范围：** 游戏1.14，公开评测指南，规则未逐项复验

玩家指南称卡组约九张、以攻击/闪避为主，每回合通常打一张；比较双方骰子颜色与点数决定攻击、格挡、抵消或偷取伤害；部分遗物可点自己骰子改点，升级手牌后有重掷类主动技能。

这是玩家攻略的二手描述，不是我们逐条复验的完整规则；仅用于理解操作语义。避免为加速而修改骰值、伤害、敌方意图、手牌或其他规则状态。

来源：`research/reviews_flat.txt:65`（2025-11-08 的长时玩家入门指南，经社区调研转述）

## 引擎与计时机制

GameCreator H5 / NW.js 中真实驱动等待和动画的原语。

#### [运行栈是 NW.js 0.54.1 承载 GameCreator H5](#E-STACK) · `E-STACK`

**A · verified** · 置信 1.00 · 重要度 3/5 · 标签：GameCreator, NW.js, 运行栈

**适用范围：** 游戏1.14 当前安装

游戏目录的 package 名为 cesghi-Game，原版脚本是体积 9,000,668 字节的打包 H5 工程；NW.js 提供桌面窗口和原生保存/读档 API。

来源：`G/package.json`；`G/script.js`（字节检查；不在此库复制源码）

### 计时器与虚拟时钟

计时 API 的实际覆盖范围和失败教训。

#### [全局 Date/setTimeout 补丁覆盖不了全部帧动画与等待](#E-CLOCK-COVERAGE) · `E-CLOCK-COVERAGE`

**A · verified** · 置信 0.97 · 重要度 5/5 · 标签：ENTERFRAME, setInterval, 虚拟时钟, 覆盖缺口

**适用范围：** v0.2.1 虚拟时钟；v0.2.2 已无此实现

v0.2.1 只改 env.Date/new Date/Date.now 和 setTimeout；没有改 setInterval、performance.now、requestAnimationFrame、固定帧步进、Promise 微任务、I/O、音频或引擎自己的帧序列。GameCreator 的 ENTERFRAME/序列帧动画可不依赖被改计时器。

因此把战斗变快归因于虚拟时钟不成立；v0.2.2 已整段删除时钟。以后新 Mod 不重开全局倍率，不修改 Date 或原生计时器。

来源：`src/runtime.js`（v0.2.1 历史实现，现版已删）；`https://www.gamecreator.com.cn/soft/`（GameCreator 编辑与事件/动画能力）；`https://material.gamecreator.com.cn/`（序列帧与 ENTERFRAME 文档线索）

#### [其他 Mod 自己使用 Date.now 或 setInterval](#E-MOD-TIMERS) · `E-MOD-TIMERS`

**B · observed** · 置信 0.90 · 重要度 4/5 · 标签：Date.now, StartingLoadout, Surrender, setInterval, 兼容

**适用范围：** 工坊脚本当时快照；旧时钟 v0.2.1 影响分析

Surrender 的两次点击间隔用 Date.now 判 >=350ms 防误触；它和 StartingLoadout 都用约100–150ms 的 setInterval 做刷新，StartingLoadout 另有延迟包装。旧全局 Date 加速理论上会缩短防误触窗口，setInterval 又不被加速。

这是静态代码关系，不是声称已观测到实际误触。v0.2.2 删除时钟后此风险归零；新定向方案不得改全局 Date. 需实机验证两个 Mod 同时启用时菜单仍好点、节奏补丁不改变它们的冷却/刷新语义。

来源：`3394892706/script.js`；`3422724150/script.js`；`3800869301/script.js`；`3800887403/script.js`

## Mod 技术与原生界面

加载器、钩子、菜单注入和独立 Mod 的设计知识。

#### [新 Mod 采用合作式窄槽位兼容，失败保守恢复原生](#D-COMPAT-POLICY) · `D-COMPAT-POLICY`

**A · decision** · 置信 0.92 · 重要度 5/5 · 标签：fail-closed, 合作式兼容, 窄槽位, 零补丁关闭

**适用范围：** WitchPace 新独立 Mod 的架构与验收边界

已接受的设计底线：不做全局透明或零冲突承诺；默认关闭时零补丁；只在核对过语义的窄槽位安装；每次真正续跑前再验安全上下文；任何自己的异常锁存、恢复原生调用至多一次并停用，不自动重试；不拆后来者覆盖的包装。

能力注册表/单调槽位/票证等由独立命名空间实现，完全不依赖 WitchQoL 或 AllAssets。原函数抛错原样传播，不吞异常。是否真的完全兼容，须用原生及实际工坊组合在沙箱和实机验证，静态只能证明机制边界。

来源：`compat-framework m01902`；`主线审阅后采用`

关联：`constrains` → `P-NEW-MOD`

#### [不改原版脚本、资源、exe 或真实存档来换性能](#M-NO-ORIGINAL-EDIT) · `M-NO-ORIGINAL-EDIT`

**A · decision** · 置信 1.00 · 重要度 5/5 · 标签：不改原件, 发布边界, 可卸载

**适用范围：** 新 Mod 与所有交付

所有运行期改动必须处于独立可选 Mod 内，可独立停用和卸载；安装器只投射自己的 mod 文件与 mod.txt 项，不覆盖其他 Mod，不打包任何用户存档。

来源：`既有约束与 m01848`

#### [凡延迟或缩短原生等待，必须使用可取消的一次性票证](#D-WAIT-TICKETS) · `D-WAIT-TICKETS`

**A · decision** · 置信 0.90 · 重要度 4/5 · 标签：会话隔离, 回调协议, 票证, 至多一次

**适用范围：** 未来任何异步节奏适配器

设计规则：未执行的原调用在停用/异常时可立即恢复原生恰好一次；已执行不重放；每张票绑定 enabled/epoch/session，旧战斗或旧局的续体绝不能作用到新局；不能把游戏或第三方回调随意替换成普通函数，若需保留 Callback 鸭子协议必须完整转发。

来源：`compat-framework m01902`

关联：`constrains` → `U-CLICK-PHASES`

### 加载器与热接入

mod.txt 解析、工坊发现、告警与顺序。

#### [原版加载器解析 mod.txt 并自动发现工坊脚本](#M-LOADER) · `M-LOADER`

**A · verified** · 置信 0.98 · 重要度 5/5 · 标签：ScriptNameFlag, mod.txt, 加载顺序, 空行bug

**适用范围：** 游戏1.14 的 WitchStickyNotes-mod-loader.js 静态检查

加载器去 CR 后按 LF 拆行，按名字和 on/off 启用；对每项读取工坊 script.js 或本机 mod/name/script.js 后单独 eval，异常 alert 并可能阻挡后续启动。它只自动登记含 ScriptNameFlag_* 和同级 script.js 的工坊直接子目录，并把缺失项写回 mod.txt。

已知前列空行缺陷：遇空行 splice(i,1) 后 i++，会跳过原下一项，所以安装器输出不含空行。第三方脚本审计未发现写/删 mod.txt；禁用建议改 :off 或留备份，不能只靠删行（加载器可能重新登记）。

来源：`D:/360/witch-sticky-notes-research/WitchStickyNotes-mod-loader.js:25-59`

#### [当前原顺序与依赖方向](#M-ORDER) · `M-ORDER`

**B · observed** · 置信 0.90 · 重要度 5/5 · 标签：依赖, 原生加载, 顺序

**适用范围：** 2026-12-27 当前游戏1.14，测试隔离后可恢复

实际 mod.txt 五行：WitchQoL:on，随后 AllAssets:on、CardInherit:on、Surrender:on、StartingLoadout:on。AllAssets 必须先于 CardInherit；另外两个脚本注释声称应先于 AllAssets，但现状及可运行历史是排在后面，真实依赖仍需动态验证。

来源：`G/mod.txt`；`mods-audit 静态报告 m00287`

### 原生菜单与兼容入口

把选择放进游戏已有界面的接口、生命周期和约束。

#### [现有工坊 Mod 已从游戏原生设置/界面插入控件](#M-NATIVE-UI-EVIDENCE) · `M-NATIVE-UI-EVIDENCE`

**B · observed** · 置信 0.85 · 重要度 4/5 · 标签：GameUI, 原生按钮, 待细化, 设置

**适用范围：** 工坊 Surrender/StartingLoadout 静态快照

Surrender 的公开脚本显示它取得 GameUI.get(6) 的原生设置界面并插入投降按钮，使用原生事件与 Object.defineProperty 风格生命周期；StartingLoadout 也扩展原生界面。这说明原生注入可行，但具体复用接口、刷新销毁与样式一致性仍须核对实际 API。

仅确认已有先例，不把第三方脚本直接复制进新 Mod；不依赖 AllAssets 提供的共享变量。首选只读观察原生菜单实例和公开控件 API，失败要能还原原对象。

来源：`3800869301/script.js`（Surrender v0.3.0）；`3800887403/script.js`（StartingLoadout v0.3.3）；`native-menu`（细化中，结果回报后另立证据词条）

### 保存与恢复钩子

WitchQoL 已学到的原生回调；只作兼容参考，继续冻结。

#### [游戏原生保存回调可被无侵入包装](#M-SAVEHOOK) · `M-SAVEHOOK`

**A · verified** · 置信 0.95 · 重要度 2/5 · 标签：包装, 原生回调, 只读观察

**适用范围：** WitchQoL v0.2.x 兼容背景

WitchQoL 只在 SinglePlayerGame 已具有 saveGame 和 saveGlobalData 时安装包装，先调用观察逻辑再调用原回调并保留 this、参数和返回值。该途径不编辑原版脚本，可捕获原生槽位保存的 indexInfo.screenshotImg。

这是 v0.2.2 已冻结功能的背景知识，不是新节奏 Mod 的依赖。新 Mod 要拦截战斗逻辑应采用对应的可撤销公共入口，不复制保存/回滚功能。

来源：`src/runtime.js`（v0.2.2 冻结版本）

## 工坊兼容与风险

当前订阅内容、依赖、冲突线索与共测结果。

### 工坊订阅清单

已安装脚本、资源包与完整分支的区分。

#### [工坊3394892706 AllAssets 是资源/启动数据基础脚本](#C-ALLASSETS) · `C-ALLASSETS`

**B · observed** · 置信 0.90 · 重要度 4/5 · 标签：AllAssets, alert, 基础脚本

**适用范围：** 当时工坊快照，静态审计未独立执行所有路径

ScriptNameFlag_AllAssets/script.js 约14.8KB、389行，把 SteamSDK.safeTest 置真并重写 Loader/ClientMain/FileUtils 的部分方法，负责工坊资源重定向、JSON 合并启动数据。必须先于 CardInherit；自身可能弹原生 alert。

来源：`3394892706/script.js`（只读审计）

#### [工坊3422724150 CardInherit 依赖 AllAssets 且绑定工坊路径](#C-CARDINHERIT) · `C-CARDINHERIT`

**B · observed** · 置信 0.90 · 重要度 4/5 · 标签：CardInherit, 不可单独搬移, 硬依赖

**适用范围：** 当时工坊快照，依赖关系来自静态代码

约45行脚本依赖 AllAssets 定义的 print_cnt、JSON_print_0、stack、Apply 等共享变量，加载自己的加密启动数据并再次覆盖 loadStartupJson。与 AllAssets 应成对启停；强制复制到 mod/ 会因路径假设报 undefined.split，并非零改动便携。

来源：`3422724150/script.js`；`3422724150/startup.json`

#### [工坊3786257388是独立完整分支，不当普通节奏 Mod 加载](#C-FULLFORK) · `C-FULLFORK`

**B · observed** · 置信 0.80 · 重要度 4/5 · 标签：不自动加载, 完整分支, 自定义卡牌MOD

**适用范围：** 静态审计；未执行其混淆代码

该订阅约9.15MB、两层混淆 GameCreator 工程，设置 Config.RELEASE_GAME=true，看起来是完整改版而非小脚本，没有 ScriptNameFlag_* 标记，因此原生加载器不会自动启用。不要强行改名安装或覆盖原版来测试节奏功能。

来源：`3786257388/script.js`（只读审计）

#### [工坊3800887403 StartingLoadout 会触发原生保存](#C-STARTLOADOUT) · `C-STARTLOADOUT`

**B · observed** · 置信 0.90 · 重要度 4/5 · 标签：StartingLoadout, saveGame, 兼容风险, 真实写入

**适用范围：** 当时工坊快照；与节奏补丁实际交互待测

公开脚本 v0.3.3、约316行，刷新约150ms；延迟包装 GameCommand/SinglePlayerGame.newGame/loadGame 等，支持快速点头像改初始卡组与初始遗物。它调用 SinglePlayerGame.saveGame(1,…) 和 GUI_SaveFileManager.saveFile(1,false)，因此会产生真实存档写入和 WitchQoL 原生槽位快照。

来源：`3800887403/script.js`（只读审计）

#### [工坊3800869301 Surrender 用原生设置按钮和计时防误触](#C-SURRENDER) · `C-SURRENDER`

**B · observed** · 置信 0.90 · 重要度 4/5 · 标签：Date.now, GameUI, Surrender, 原生注入

**适用范围：** 当时工坊快照；实际功能未逐项回归

公开脚本 v0.3.0：刷新约每100ms，通过 GameUI.get(6) 插入投降按钮；两次点击需间隔至少350ms（Date.now），随后走游戏命令52与战败流程。历史与当前实际顺序均在 AllAssets 之后，尽管注释建议相反。

来源：`3800869301/script.js`；`mods-audit m00287`

#### [“劣质的月亮计划贴图替换”已退订且未由我们删除](#C-PROJECT-MOON) · `C-PROJECT-MOON`

**B · observed** · 置信 0.95 · 重要度 3/5 · 标签：3395709871, 不要误删, 已移除

**适用范围：** 2026-12-27约19:01本地快照；之后订阅可变动

该替换 Mod 的工坊 ID 是3395709871，不是其他贴图包。2026-12-27约19:01核查：工坊内容目录、Steam 的 appworkshop_3265880.acf 均无此 ID，游戏目录也无残留；用户已自行取消订阅，主线未擅删其他内容。

来源：`D:/steam/steamapps/workshop/content/3265880`；`D:/steam/steamapps/workshop/appworkshop_3265880.acf`

#### [其余已订阅资源包不是可执行节奏脚本](#C-RESOURCES) · `C-RESOURCES`

**B · observed** · 置信 0.85 · 重要度 3/5 · 标签：AllFilesIsInFlag, 资源包, 非脚本

**适用范围：** 工坊快照2026-12-27，资源映射来自 AllAssets 只读审计

AllAssets 还识别若干 AllFilesIsInFlag_AllAssetsBy_print_0 资源包，主要提供事件CG、角色/敌人立绘、卡牌图与一组 JSON 数值/命令补丁；它们不是独立加载器入口，不自动执行节奏逻辑。

原清单：3393873045（事件CG与立绘）、3394097807（拟态卡图与10个JSON，唯一以JSON为主的包）、3395115474（死卡图）、3395875840（丧木CG）、3399367551（多张卡图，其中丧木与此前包字节相同的重复项）。3395709871 已由用户退订删除，不在当前清单。

来源：`3394892706/script.js:60-97,375-389`；`mods-audit m00287`

### 组合运行观察

多 Mod 实际运行现象，区分证据与猜测。

#### [Surrender 会在任意战斗阶段直接拆控制器并判死](#C-INTERVENTION-SURRENDER) · `C-INTERVENTION-SURRENDER`

**B · observed** · 置信 0.88 · 重要度 5/5 · 标签：Surrender, battlersActionTask, 投降, 旧回调危险

**适用范围：** Surrender v0.3.0静态快照；未实机逐行复现

静态报告细化：Surrender 包住 GameBattle.init 递增 session、清 busy；确认后发原生命令52并直接设 playerControlEnabled=false、GameBattleController.stop()、SyncTask.clear('battlersActionTask')、逐个 GameBattleData.dead 与 checkBattleIsComplete。任何排队中的节奏延迟或动画续体若在投降后醒来，可能给已结束战斗补回合或误操作下一场。

来源：`3800869301/script.js`；`compat-framework 静态报告`

#### [StartingLoadout 改写命令作用域、输入覆盖层和新局检查点](#C-INTERVENTION-LOADOUT) · `C-INTERVENTION-LOADOUT`

**B · observed** · 置信 0.88 · 重要度 4/5 · 标签：StartingLoadout, commandScope, command_16, 检查点, 输入覆盖层

**适用范围：** StartingLoadout v0.3.3静态快照；实际临界区待测

静态报告细化：它包装 GameCommand.startUICommand、SinglePlayerGame.newGame/loadGame 与 CommandExecute.command_16，通过 trigger.commandScope 注入 CommandPage 执行填牌；新局后原生 saveGame(1,…) 检查点、发命令74礼物、临时改变量/开关后恢复并 saveFile(1,false)。还自建 Laya 覆盖层处理鼠标键盘并接管头像纹理 image。节奏补丁不得跳过这些页、按 DOM 猜手牌或全局拦截输入。

来源：`3800887403/script.js`；`compat-framework 静态报告`

#### [加载启动链已被 AllAssets 与 CardInherit 成对重写](#C-LOADCHAIN) · `C-LOADCHAIN`

**B · observed** · 置信 0.88 · 重要度 4/5 · 标签：勿接管, 启动链, 资源异步

**适用范围：** 当时工坊脚本静态快照，不保证重载全路径跑过

AllAssets 整体替换 Loader.prototype.load/onLoaded、ClientMain.prototype.loadStartupJson、FileUtils.loadJsonFile 并建立资源/JSON补丁全局；CardInherit 依赖这些全局又再次覆盖 loadStartupJson 并套住当时 FileUtils，用 Callback.delayRun(0,…) 返回缓存数据。新节奏 Mod 不应接管这些方法、启动延迟或纹理/节点 image。

来源：`3394892706/script.js`；`3422724150/script.js`；`compat-framework 静态报告`

#### [全部启用时遇到加载停滞，但根因未证实](#C-RUNTIME-ANOMALY) · `C-RUNTIME-ANOMALY`

**B · observed** · 置信 0.50 · 重要度 4/5 · 标签：不可外推, 停滞, 待定位, 组合测试

**适用范围：** v0.2.1 时期少量实机；非受控复现

一次历史实机中五个脚本全开可正常到原版标题；尝试继续旧档曾黑屏，随后全新开局停在加载提示较久。隔离子集后新局约数秒进入剧情与战斗。不同轮次、交互与缓存状态未控制，因此只能记为组合疑点，不能宣布某个 Mod 已损坏或所有 Mod 正常运行。

来源：`diagnostics/pacing`（历史截图/日志）；`mods-audit m00287`

## 实测证据与渲染

真实游戏观察、定量测量及其适用范围。

### 出牌节奏对照

原速及已撤回倍率的分段计时；原始帧留在 diagnostics。

#### [v0.2.1 原速基线：点牌到完整新回合手牌约8.9秒](#V-BASELINE) · `V-BASELINE`

**B · observed** · 置信 0.78 · 重要度 5/5 · 标签：单样本, 原速, 基线, 点击到新手牌

**适用范围：** v0.2.1 原速、仅 WitchQoL、s1-r3 实际第4→5回合；不是清理后的新 Mod 基线

隔离 WitchQoL、原速1×，在第4回合点击第二张牌（纸箱守护，护甲行动）。从点击后到新回合稳定可读手牌约8.89秒；最早主体动画约1.41秒，约4.52秒见生命35→32，约6.81秒见回合5，约8.89秒新手牌完整。

单次不同手牌/敌方行动样本，时间来自约69ms 帧间隔与 RapidOCR，属于近似时间线不是引擎级毫秒保证。手牌出现前还有一段空窗；不能将整段都叫动画或全部删除。玩家原话：按牌明显延迟、后续动画略慢。

| 实验 | 变体 | 指标 | 数值 | 样本 | 条件 |
|---|---|---|---:|---:|---|
| v021-native-tiers | native-1x | click_to_earliest_main_activity | 1.41 s | 1 | 从点击算起，帧级近似；排除极早悬停抖动 |
| v021-native-tiers | native-1x | click_to_full_hand | 8.89 s | 1 | 第4→5回合，点纸箱守护；最终新手牌完整稳定；±采样间隔 |
| v021-native-tiers | native-1x | click_to_hp_change_observed | 4.52 s | 1 | HP35→32首次读到，非伤害内部结算时刻 |
| v021-native-tiers | native-1x | click_to_round5_observed | 6.808 s | 1 | 回合数字变5首次稳定读到 |

来源：`diagnostics/pacing/runs/s1-r3`；`diagnostics/pacing/RESULTS.md`

#### [1.5×/2×/3× 探索性对照没有显示稳定加速收益](#V-TIERS-EXPLORATORY) · `V-TIERS-EXPLORATORY`

**B · observed** · 置信 0.78 · 重要度 5/5 · 标签：倍率对照, 撤回, 无收益证据, 样本有限

**适用范围：** v0.2.1 旧倍率、仅 WitchQoL、每档1次不同操作；只用于撤回宣称

同口径点牌到新回合手牌完整可读：原速约8.89秒；1.5×约10.03秒、2×约9.53秒、3×约9.52秒。各档一次、手牌与结果不同，是探索性时间线而非严格同操作统计；没有可宣称的体验改善，足以撤回旧版未经验证的倍率宣传。

1.5×首个主体活动约1.60秒，甚至晚于原速约1.41秒；不能据此断言任何可能加速都不存在。一次1.5×录屏被桌面窗口遮挡，作废未计入；诊断只保留汇总和必要证据，不把原始帧放入知识库。v0.2.2 已删除全部倍率。

| 实验 | 变体 | 指标 | 数值 | 样本 | 条件 |
|---|---|---|---:|---:|---|
| v021-native-tiers | native-1.5x | click_to_earliest_main_activity | 1.602 s | 1 | 约1.602–1.678秒初现主体活动，从点击算起近似值 |
| v021-native-tiers | native-1.5x | click_to_full_hand | 10.03 s | 1 | 旧虚拟时钟1.5×；不同起始手牌，最终手牌完整可读；约81.6ms帧间隔 |
| v021-native-tiers | native-2x | click_to_full_hand | 9.53 s | 1 | 旧虚拟时钟2×，单次不同操作 |
| v021-native-tiers | native-3x | click_to_full_hand | 9.52 s | 1 | 旧虚拟时钟3×，单次不同操作 |

来源：`diagnostics/pacing/runs/s15-r7,s2-next,s3-next`；`diagnostics/pacing/RESULTS.md`；`diagnostics/pacing/detail-baseline.py`

关联：`contradicts` → `E-VIRTUAL-CLOCK`

### 截图与图像质量

原生卡片截图、透明度与渲染观察。

#### [原生卡片截图并非全部全黑：透明通道与阶段差异](#V-THUMB-ALPHA) · `V-THUMB-ALPHA`

**B · observed** · 置信 0.92 · 重要度 3/5 · 标签：alpha, 次要功能, 纠错, 缩略图

**适用范围：** v0.2.1 及更早原生槽位截图观察，非当前新 Mod 功能

早期测试产生的四张不同原生 PNG 经解码统计：两张各有真实半透明彩色内容（RGBA 480×270；一张94.31%透明、平均alpha13.51，另一张83.38%透明、平均alpha40.64）；另两张几乎全不透明但底色近黑，可能抓到无内容的开场/过渡帧。不能笼统说截图全坏。

后续 v0.2.1 一次真实槽位保存的日志确认 preview:true、文件入库，但手札里观察到一个卡片缩略图区域近黑；尚未定位是取帧时机还是界面显示。备份仍只是次要实验功能，现不继续投入调试截图。

来源：`diagnostics/preview-investigation/analyze.py`；`diagnostics/v021-journal-after-new.png`（历史截图仅诊断）

#### [v0.2.1 自动重载恢复曾真实执行，但不是完整验收](#V-RELOAD-V021) · `V-RELOAD-V021`

**B · observed** · 置信 0.90 · 重要度 2/5 · 标签：冻结, 历史实测, 回滚, 实验

**适用范围：** v0.2.1 单次路径；不构成安全保证

一次误选自动快照的实测日志显示：排队后自动重载，启动恢复应用pre-restore并加载v0.2.1；先前手动快照成功保护了原始存档。由于缩略图有黑帧、取消和异常恢复未全面验收，回滚保持实验/次要，不扩大投入。

来源：`G/witchqol/runtime.log`（2026-12-27T09:27:25Z至09:27:26Z历史段）；`HANDOFF.md`

## 玩家社区证据

公开反馈的主题、样本范围与产品含义，不等同于实机验证。

#### [玩家反复提到的直接体验是卡顿、等待与流程可靠性](#N-SMOOTHNESS) · `N-SMOOTHNESS`

**C · reported** · 置信 0.75 · 重要度 5/5 · 标签：卡顿, 响应感, 等待, 软锁报告

**适用范围：** 公开评测与讨论的定性汇总，不是频率排名

公开反馈中可见长局/特定牌或效果略卡、某卡动画约2秒、过场/教程卡住、结算软锁等个人报告；也有玩家希望战斗更快。频率不能由精选评论估计，但这些直接对应响应感、等待和控制感，比备份更有用户声音支撑。

这些是他人报告的故障/感受，未全部由我们复现，不能据此承诺修复某卡或某软锁。新节奏改动必须确认不会增加卡顿、漏动画或制造卡死。

来源：`https://store.steampowered.com/app/3265880/`；`community-research m00684`

关联：`supports` → `P-UX-FIRST`

#### [抽样公开反馈中未见明确要求备份/回滚系统](#N-BACKUP-DEMAND) · `N-BACKUP-DEMAND`

**C · reported** · 置信 0.68 · 重要度 4/5 · 标签：不要过度营销, 备份, 阴性证据

**适用范围：** 本轮公开样本的阴性观察，非全量统计

在收集的273条评测等公开反馈里，没有识别到把存档备份或自动回滚当作主要诉求的用户表述。这只能说明本轮证据不足，不能证明玩家不需要安全保存，也不应把备份重新包装成最迫切需求。

来源：`community-research m00684`

#### [社区认可实用 Mod，但安装与顺序造成明确阻力](#N-MODS) · `N-MODS`

**C · reported** · 置信 0.70 · 重要度 4/5 · 标签：Mod需求, 一键安装, 安装摩擦

**适用范围：** Steam工坊公开评论，外部报告

工坊评论中对投降、卡牌局间继承等有正面使用反馈；同时作者/玩家讨论到启动顺序、依赖异常、手工改脚本、空mod.txt或订阅后无效果等安装困难。反馈支持一键安装、少依赖、原生风格与可诊断错误。

来源：`https://steamcommunity.com/sharedfiles/filedetails/?id=3800869301`；`https://steamcommunity.com/sharedfiles/filedetails/?id=3422724150`；`community-research m00684`

#### [公开评测样本：273条里的219推荐与54不推荐](#N-SAMPLE) · `N-SAMPLE`

**C · reported** · 置信 0.78 · 重要度 4/5 · 标签：Steam, 样本偏差, 社区

**适用范围：** Steam App3265880，社区调研时点；外部报告未由主线逐条复验

子代收集到约273条 Steam 公开评测（219推荐、54不推荐），并检索公开社区讨论；这是非随机、时点快照、愿发言者的样本，不能推成全部玩家比例，也不能保证覆盖所有反馈。

来源：`https://store.steampowered.com/app/3265880/`；`community-research m00684`（273条公开评测与公开讨论汇总）

#### [玩家欣赏可爱美术，也希望信息更易读、界面更有可见性](#N-AESTHETICS) · `N-AESTHETICS`

**C · reported** · 置信 0.68 · 重要度 3/5 · 标签：低侵入, 原生美术, 可读性

**适用范围：** 公开社区定性意见，不代表所有玩家

公开评论称赞Q弹/柔软的画风与角色美术，同时存在希望节点或称号更显眼、设置/手牌信息更易发现的声音；这提示原生界面应保留美术语言，控件标签要直白，避免增加一层遮挡式自绘面板。

来源：`community-research m00684`；`https://store.steampowered.com/app/3265880/`

#### [官方更新记录显示此前已在改善保存提示、刷新与性能](#N-OFFICIAL) · `N-OFFICIAL`

**C · reported** · 置信 0.72 · 重要度 2/5 · 标签：Mod支持, 官方更新, 性能

**适用范围：** Steam官方公告转述，未逐楼复核公告编号与每条措辞

子代查到的官方公告主题：1.06加入保存提示并提醒保存时勿退；1.08/1.11为流畅减少部分刷新/自动保存；1.12降低图片开销；1.14加入Mod支持、1.14.1修复部分Mod不生效；公开Mod API资料更新到2025-01-05。

来源：`https://store.steampowered.com/app/3265880/`；`community-research m00684`

#### [产品假设：小幅可控的减等待可能比更多系统更被感知](#N-INFERENCE) · `N-INFERENCE`

**D · hypothesis** · 置信 0.55 · 重要度 4/5 · 标签：产品方向, 假设, 待实验

**适用范围：** 据公开反馈提出的待检验产品假设

综合反馈推断：优先验证每次出牌的反馈延迟和后续拖沓，而不是继续扩展备份系统。此为核心团队假设，需要真实对照证明收益；现有社区资料不足以确定哪一档速度、哪段删减或具体数值最受欢迎。

来源：`community-research m00684`；`m00873`

## 交付、版本与验证

正式安装物、一键安装、测试策略和历史版本。

### 当前交付状态

截至记录时间的已安装版本和受保护原件；有时效性。

#### [原版核心文件保持未修改](#D-ORIGINAL) · `D-ORIGINAL`

**A · verified** · 置信 0.98 · 重要度 5/5 · 标签：原件只读, 安装边界

**适用范围：** 截至v0.2.2测试结束的原版文件检查

游戏根目录原版 script.js 大小为9,000,668字节，SHA256 9032ebdb…38285；所有研究解包副本放在项目 research/，安装器只写 mod/WitchQoL 与 mod.txt 并备份原项，不修改原版 exe、脚本、资源。

来源：`G/script.js`（字节检查，未改写）

#### [当前安装的是 v0.2.2：已移除全部虚拟时钟和倍率](#D-V022) · `D-V022`

**A · verified** · 置信 0.98 · 重要度 4/5 · 标签：v0.2.2, 当前安装, 撤回旧倍率

**适用范围：** v0.2.2 发布时点本地安装与打包检查

v0.2.2 正式脚本116,420字节，SHA256 c3ead17c…a0761d9；已装入游戏 mod/WitchQoL，原版脚本未被改写。旧倍率设置失效回落原速，界面不再有节拍器控件；保存/恢复保留为次要实验功能。

自动测试44/44通过；zip 41,702字节、SHA256 c60f849e…b63，7成员CRC与SHA256SUMS校验；安装器支持一键安装/卸载并在游戏运行时拒绝写入。曾全开五脚本到标题并以UIA打开最终手札；真实存档最后已恢复保护基线。

| 实验 | 变体 | 指标 | 数值 | 样本 | 条件 |
|---|---|---|---:|---:|---|
| release-v022 | bundle | bytes | 116420 B | 1 | release/WitchQoL/script.js |
| release-v022 | zip | bytes | 41702 B | 1 | release/WitchQoL-0.2.2.zip |

来源：`release/WitchQoL-0.2.2.zip`；`release/WitchQoL/SHA256SUMS`；`G/witchqol/runtime.log`（10:53:34Z loaded v0.2.2 pacing native）；`测试44/44`

#### [实测涉及真实存档时先留外部保护，并在结束后恢复](#D-REAL-DATA-GUARD) · `D-REAL-DATA-GUARD`

**B · observed** · 置信 0.90 · 重要度 4/5 · 标签：保护基线, 真实存档, 非发布物

**适用范围：** 2026-12-27 v0.2.2发布后、晚间新测试开始前；状态有时效

v0.2.2 核查后真实 savedata 已恢复到此轮测试前保护值：gamedata1.gcdata 哈希761f4b…fb2、life.gcdata 62daf7…0320、steam_autocloud.vdf bd5a3e…508，游戏进程0；witchqol/settings.json恢复原语义速度1/自动备份开/保留10。保护副本只在 diagnostics/，绝不打包。

这是有时效的快照。新节奏 Mod 测试前需重新核对游戏进程、mod.txt、原始保存与设置并另留保护；不得把诊断副本发布。旧自动备份在正常运行时曾被裁剪，已保留的手动快照不动。

来源：`diagnostics/pacing-guard-20261227-174323`（保护副本，仅本地）

### 验证方法

自动测试覆盖、OCR/录屏陷阱、发布校验。

#### [测试通过只证明已覆盖路径，不替代真实体验对照](#D-TESTS) · `D-TESTS`

**A · decision** · 置信 1.00 · 重要度 4/5 · 标签：实机对照, 测试不能代替体验, 验证策略

**适用范围：** 后续新 Mod 验证策略

自动测试适合防止设置迁移、钩子卸载、打包哈希与旧档恢复回归；曾出现测试全绿但速度承诺无玩家收益、一次真实缩略图暗帧、其他Mod组合停滞。发布需同时要自动测试、真实游戏证据和诚实限制。

来源：`m00873`；`diagnostics/pacing/RESULTS.md`

#### [低质量逐帧 OCR 只用于定位阶段，不当作规则真值](#D-OCR-CAVEAT) · `D-OCR-CAVEAT`

**B · observed** · 置信 0.97 · 重要度 3/5 · 标签：OCR误差, 方法学, 测量边界

**适用范围：** 本轮 RapidOCR 与约69–83ms录屏方法

录屏 JPEG 压缩下 RapidOCR 对个别中文字和数字会读错（例如卡名/数值变体），但稳定布局、卡牌出现与回合变化仍可定位。应交叉看连续帧、人工截图/日志，不能把单帧误读当作掉血、换牌或bug证据。

来源：`diagnostics/pacing/detail-baseline.py`；`diagnostics/pacing/ocr-timeline.py`

## 待验证问题与下一步

尚未证实、不得写成卖点的假设与实验设计。

#### [哪些战斗调用能被窄钩子安全缩短仍未实机证明](#U-ACTUAL-INTERCEPT) · `U-ACTUAL-INTERCEPT`

**D · unknown** · 置信 0.35 · 重要度 5/5 · 标签：不可夸大, 关键未知, 同操作结果对照, 窄钩子

**适用范围：** 新独立Mod能否成立的关键技术门

静态审计确认其他Mod改的是加载、命令、新局与收尾等高风险位置；节奏改动不能包装这些。尚需 runtime-timing 与 battle-timing 报告和动态探针，找出真正仅承载等待、返回契约允许异步化或提前的最小调用点。若找不到有收益且结果一致的槽位，宁可不发布加速，不改走全局计时。

来源：`compat-framework m01902`；`m01791`

#### [点牌后的每一段等待具体由哪个引擎调用产生？](#U-CLICK-PHASES) · `U-CLICK-PHASES`

**D · unknown** · 置信 0.35 · 重要度 5/5 · 标签：关键未知, 分段定位, 安全边界

**适用范围：** 新独立节奏 Mod 首要实验

需要从点牌命中、卡牌选择到打出、手牌收起、主体动画、伤害数字/受击、敌方行动、掷骰、手牌重发逐段定位，并判断哪些是安全可缩短的纯表现等待、哪些承载状态结算或玩家信息。不能用全局倍率代替。

来源：`m01791`；`m01794`；`V-BASELINE`

关联：`motivates` → `G-OBSERVED-TURN`

#### [原生菜单最佳插入点与可撤销生命周期仍待定稿](#U-NATIVE-MENU) · `U-NATIVE-MENU`

**D · unknown** · 置信 0.30 · 重要度 5/5 · 标签：兼容接口, 原生UI, 待验证

**适用范围：** 用户要求的原生 UI 入口

待 native-menu 子代报告与主线复核：游戏真实菜单入口是哪一个（设置面板、暂停、战斗中快捷区或兼容扩展点），原生按钮/滑动条/文案如何创建，切场景/重开如何重建，怎样在没有 WitchQoL 自绘覆盖层时也随时可达且不挡战斗。

来源：`m01848`；`native-menu`（只读分析中）

#### [五脚本全开时的停滞是哪个调用、哪个状态触发？](#U-COMBO-ROOT) · `U-COMBO-ROOT`

**D · unknown** · 置信 0.30 · 重要度 4/5 · 标签：受控复测, 根因未知, 组合异常

**适用范围：** 其他 Mod 实际兼容性

现有证据不足以归罪 Surrender、StartingLoadout、AllAssets 或 WitchQoL 任一。需要受控重复：隔离基线、逐项加入、记录原生控制台/弹窗、相同新局/继续旧档步骤；新节奏 Mod 不能在根因不明时宣称完全兼容。

来源：`C-RUNTIME-ANOMALY`

#### [定向节奏补丁要覆盖哪些战斗动作且不改变结果？](#U-SCENE-COVERAGE) · `U-SCENE-COVERAGE`

**D · unknown** · 置信 0.30 · 重要度 4/5 · 标签：同操作对照, 安全覆盖, 防误触

**适用范围：** 新 Mod 安全测试矩阵

待测试：不同颜色攻击/防御/治疗/主动技能、多段伤害、敌方行动与意图、骰子重掷、胜利/失败/投降、被其他Mod包装的命令，以及连续快速点击/按住/手柄或键盘。必须同牌同骰同状态对照行动结果与可操作性，确认没有跳过提示或吞输入。

来源：`m01791`；`battle-timing`（分析中）

#### [社区证据外推有限，缺连续、结构化的玩家反馈](#U-EXT-COMMUNITY) · `U-EXT-COMMUNITY`

**D · unknown** · 置信 0.40 · 重要度 3/5 · 标签：不要当统计, 待续, 样本局限

**适用范围：** 社区证据的局限

公开 Steam 评论为时点样本，外部平台检索有稀疏/访问受限；尚不能给出各痛点精确发生率或证明新方案受欢迎。后续应把每条反馈保留为可追溯线索，先用实机前后对照证明价值，再收集同场景复测反馈。

来源：`community-research m00684`

## X 已废止归档（默认不参与查询）

> 仅保留来龙去脉；不能把旧版本的数值或卖点当现行能力。

- `D-V021` **v0.2.1 及更早倍率产品已废止，仅保留教训**：v0.2.1 增加拖动/收纳齿轮、确认后自动重载、缩略图随快照同写和槽位分类保留；这些安全功能只是实验性辅助。其速度档没有证实收益，v0.2.2 已把时钟和节拍控件删除；旧档不再作为推荐下载。（历史版本，不能当现行能力）
- `E-VIRTUAL-CLOCK` **v0.2.1 虚拟时钟的实现范围与结果（已废止）**：旧版按倍率重算 Date 和 setTimeout；曾实机加载，但同操作对照无一致收益，且不能代表完整游戏时间，v0.2.2 已删除，任何旧倍率均不再提供。（仅 v0.2.0/v0.2.1；v0.2.2 起废止）
