# WitchEffects · 第二阶段（只读表现观测原型）

**当前状态：`v0.2.0-probe`，被动诊断原型，未安装进游戏，不是性能优化 Mod。**  

限流原型 `v0.1.0` 已在复核后**撤出 `dist/`、不推荐安装**，只留在 [research/suppression-prototype](research/suppression-prototype/) 作反例档案。当前 `dist/` 只有被动观测器 [WitchEffectsProbe/script.js](dist/WitchEffectsProbe/script.js)。  

完整证据、推导、测试范围与未验证项见 [审计报告](docs/REPORT.md)。

## 1. 复核结论

| 问题 | 结论 |
| --- | --- |
| v0.1 抑制弹字是否保持随机流？ | **否，不能保持。** 原生 `GameUI.load(uiID, true)` 会构造新的弹字 UI；最外层 `UIBase` 构造就调用 `getRandID()`，其中含 `Math.random()`。v0.1 超限时只补了 3 次直接随机（抖动 2 次、动画 id 赋值 1 次），漏掉至少 1 次 UI 构造随机；若还有子组件，漏得更多。 |
| 是否少创建了其它共享状态副作用？ | **是。** 原生 `new GCAnimation()` 使 `ObjectUtils.idCount++`；跳过构造后这个全局计数也不再前进。它不是随机数，但说明“只省显示、不改变引擎状态”的假设不成立。 |
| 读数是否无损？ | **否。** v0.1 对同目标超限的非暴击数值直接不显示。合成样例 5 个普通读数只剩前两个，`+30 / +40 / +50` 消失。映射中 type 3/4 的正数模板也属于数值文字；不能假定只影响伤害观感。 |
| `onFin` 回调是否已证明安全？ | **只在手写正常路径模型内证明。** 每次合成调用同步 `run()` 一次，不等于真实战斗闭包/异常路径已验证；真实游戏没有加载本代码。 |
| 性能收益是否已证明？ | **没有。** 未测帧时间、GPU/CPU、内存或长局退化；评论语料里也没有可引用的“飘字/粒子致卡”直接案例。 |
| 当前可安装的优化是什么？ | **没有推荐的优化构建。** `dist` 仅提供不拦截、不抑制、不改参数的观测探针，用来在隔离副本里先确认原生调用是否发生、发生多少。 |

## 2. 证据定位（只读）

- 公开评论整理 `D:/360/witch-qol/research/reviews_flat.txt` 共 47 条。未找到“战斗飘字/粒子过多导致轻卡或长局变卡”的直接陈述；[27] 是疑似对手不出牌的功能性卡流程，[29] 反而希望角色/怪物更动态且嫌卡牌效果字小，[20] 是数值/牌组设计意见，[26] 对效果中性偏正面。不能编造频次或把别的“卡”当成性能证据。
- 解出的 GameCreator 运行库 `D:/360/witch-qol/research/decoded_chunks.txt`：`showDamage` 93846–93900；`GameUI.load` 60048–60080；`GUI_1042` 89366–89372；`GUI_BASE` 67122–67134；`UIRoot` 66404–66409、67119–67120；`UIBase` 64261–64273；`ObjectUtils.getInstanceID/getRandID` 886–891；`GCAnimation` 62262 起。
- `D:/360/witch-qol/research/startup-research.json`（`startup.json` 的解密映射）中 `ui1042..ui1046` 各为 `UIRoot×2 + UIString×1` 的数字文字模板；`ui1041` 的 `targetLabel` 占位为 `Miss`。这是解包研究数据，不是对真实存档的读取。
- `D:/360/witch-qol/research/decoded_chunks.txt` 是解出的通用运行库；`G/script.js` 是加密动态脚本。上述调用链证明原生代码中**存在**这条构造路径，不等于已在真实卡牌战斗中观测到 `showDamage` 被调用。
- 原生 `ani1014/1015` 是逐帧缓动文字动画，`isParticle:false`、`particleData:null`，所以本项目没有“粒子降载”。`GameFunction.shake` 与 `gcImageShake_kds1` 只有引擎能力证据，未证实本战斗调用，也未改震屏或相机。

## 3. 当前唯一 `dist` 构建：被动观测探针

产物：[dist/WitchEffectsProbe/script.js](dist/WitchEffectsProbe/script.js)，UMD 单文件、零依赖。**没有复制到 `G/mod`，没有改 `mod.txt`、存档、其他 Mod 或计时器。**

行为边界：

- 只包装 `GameBattleAction.showDamage`；每次调用仍用相同的 `this`、完整参数直接执行原函数，原样返回，原样重抛异常。
- 不创建/抑制 UI，不调用或改写 `onFin`，不调用随机源，不注册计时器/事件，不改 `GCAnimation`、结算、牌序或全局时钟，不写文件/存档/网络。
- 只在内存里累计计数和耗时：调用数、数值类型/暴击/普通分类、带回调参数计数、正常返回/抛出、包装器内观测耗时及 `>1/>5/>16 ms` 的计数。不保存目标对象、参数或历史列表；重载后数据丢失，只读快照，无自动落盘。
- 观测耗时是**包装器自身经过的时间**，不是整帧耗时、CPU 占用、FPS 或卡顿判定；阈值计数只是诊断分桶。探针本身也消耗一次包装调用、时钟读取和记账，不能称零开销。
- 有 `performance.now` 用其时钟，否则回退 `Date.now`；时钟异常只累计 `clockErrors`，绝不替换原返回/异常。不可写或缺失宿主时安全失败，不抛到游戏。

如果日后由维护者在**隔离副本**评估，加载后的控制台接口是：

```js
WitchEffectsProbe.getSnapshot()   // 当前状态、时钟来源和只读统计快照
WitchEffectsProbe.resetStats()    // 仅清空本探针内存统计
WitchEffectsProbe.dispose()       // 若仍在链顶则精确恢复原函数；否则不再记账并透明直通
```

`getSnapshot().status` 可为 `observing`、`unsupported`、`hook-failed`、`disposed-restored`、`disposed-inert`、`disposed-detached` 等。`dispose()` 后本探针退役，不能在同一实例上重新安装。普通玩家无需安装这个诊断件。

## 4. 构建与自动测试

在 `D:/360/witch-effects` 用 Node.js（本次验证 v24.22.3）：

```powershell
node tools/build.mjs
node tests/run-tests.js
cd research/suppression-prototype; node model-tests.js; cd ../..
```

- 当前探针：**12 passed, 0 failed**。覆盖构建产物只含探针、无抑制/随机/计时器/存储等 API 标记；自动安装幂等；精确 `this`/参数/返回值/异常身份；不主动调用 `onFin`；类型与耗时记账；时钟坏/回退；冻结或缺失宿主安全失败；直接卸载精确恢复；外来包装链保留；退役后透明；以及旧限流设计的两项负向审计。
- 历史限流模型：**18 passed, 0 failed**。它只验证旧设计在“每次原生弹字仅补 3 次随机”的手写假设下自洽；第二阶段真实构造链反例已推翻该假设在游戏中的适用性，**18 项通过不是可安装依据**。
- 产物完整性：`dist/SHA256SUMS.txt`；当前 `script.js` SHA-256 `dbd92cda43261101509b7d02df5c87b59ac1fdfb584354b32be621026f4a8b83`（7,759 B）。

## 5. 真机未验证与下一步

- **全部真实游戏结论均未验证**：没有把任何构建装进 `G`，没有启动/停止/注入/热改游戏、发送输入、改真实存档或 `mod.txt`。真实战斗是否调用 `showDamage`、调用量、每弹字实际随机消耗 `N`、原生回调异常行为、其他逻辑对全局随机流/`idCount` 的依赖、实际观感与性能都未知。
- 静态闭环与合成反例足以否决“v0.1 已证明不影响随机流”的说法；它们不证明游戏已经出现存档损坏、数值错乱或实机卡顿。
- 下一步先在维护者控制的隔离副本中用探针确认真实调用量与分布，再决定是否有性能问题值得优化；帧时间需另行可靠采样，不能由本探针的耗时推出。后续任何优化都不得再丢普通读数，也不能靠补几个随机数冒充保持共享状态。
