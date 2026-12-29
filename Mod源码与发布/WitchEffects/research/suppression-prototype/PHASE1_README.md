> **⚠ 已被第二阶段复核取代，禁止安装此限流原型。** 真实恢复代码的数值弹字加载会构造 `UIBase`，其 `getRandID()` 额外消耗 `Math.random()`；v0.1 只补三次直接随机，随机流不守恒，且会丢普通读数。本文仅作第一阶段研究档案；当前结论见 [第二阶段报告](../../docs/REPORT.md)。

# WitchEffects v0.1.0（独立实验原型）

> **一句话**：在不碰战斗结算、牌序、命中流程和任何全局计时器的前提下，对原生`GameBattleAction.showDamage` 的**数值浮动弹字**做可调的时间窗限流；超预算的那一次弹字不创建原生 UI/动画实例。
>
> **当前状态**：可构建、可在 Node 沙箱中自动测试的单文件 UMD 原型。**没有安装进真实游戏，没有真实游戏日志、截图或帧时间数据**。方向来自原生代码里确实存在的逐次实例化开销，而不是已证实的社区卡顿痛点；请不要把它当成“已解决卡顿”。

## 1. 为什么做、做到哪一步

只读查看公开评论整理 [reviews_flat.txt](../witch-qol/research/reviews_flat.txt)（47 条）后，**没有找到“战斗飘字/粒子过多导致掉帧或长局变卡”的直接抱怨**，因此本原型不引用任何投诉频次或收益数字。

在只读解出的 GameCreator 运行库 [decoded_chunks.txt](../witch-qol/research/decoded_chunks.txt) 中，原生 `showDamage`（93846–93900）每显示一个弹字都会：

1. 通过 `GameUI.load(uiID, true)` 取 UI，加入 `GameBattle.battleUI`，并写原生 `damageLabel.text`；
2. `new GCAnimation()`，指定原生动画 1014（普通）或 1015（暴击），`play()`；`play` 会注册 ENTERFRAME（62740–62782）；
3. 最后同步执行 `onFin.run()`；`hitResult`（约 94183–94220）把它作为 `animationCount` 倒计数的一环。

原生资源 `asset/json/animation/data/ani1014.json`（28 帧）与 `ani1015.json`（30 帧）都是逐帧非粒子动画（`isParticle:false`）。因此本原型只处理**数字弹字实例的数量**，不声称做了粒子/震屏降载，也不修改任何资源文件。

## 2. 可调预算

所有模式都只影响 `damageType` 为整数 `0..4` 的数值弹字（原生映射到 UI 1042–1046）。`-1`（UI 1041）、`-2`（不创建 UI）、非整数、越界或非数字类型一律原样交给原生。类型 `5` 即使原生默认会算出 1047，也因未证实是数值弹字而保守放行。

| 模式 | 行为 |
|---|---|
| `native` | 预算关闭；每次调用都原样执行原生函数（仍保留包装层与计数）。 |
| `gentle`（默认） | 滚动窗口 600 ms：同一目标最多 4 次、全局最多 12 次。 |
| `balanced` | 滚动窗口 800 ms：同一目标最多 2 次、全局最多 6 次。 |
| `strict` | 滚动窗口 1200 ms：同一目标最多 1 次、全局最多 3 次。 |

规则：

- “同一目标”按传入 `targetBattler` 的对象身份区分（`WeakMap`，不在目标对象上写属性，也不强引用战斗对象）；非对象退化为 `Map` 键。
- 只统计**获准显示**的普通数值弹字。暴击默认始终保留，且不占预算；所有预设都是 `keepCrit:true`。
- 时间窗是**突发预算**，不是实际内存中的动画数量。真实动画寿命受帧率、暂停、其它 Mod 影响；这些毫秒/次数只是原型起点，没有经过调参或真机测量。
- **被抑制的那一次弹字不会显示，也不会被合并、累计或补显**。这不是“无损合并数字”；普通读数在超预算时会缺失，血条等原生状态不受本 Mod 影响。暴击读数始终保留。

## 3. 玩家如何调整（当前为控制台式 API）

脚本是零依赖 UMD；在游戏全局中加载后会立即尝试安装，并暴露全局 `WitchEffects`（浏览器/Electron 渲染上下文里即 `window.WitchEffects`）。当前原型**没有做游戏内原生风格按钮/面板**，调整需要构建环境允许打开开发者控制台；这是尚未完成的可用性工作。

```js
WitchEffects.getState()
// -> { version, status, installed, active, mode, config, stats, runtimeErrors, directRngDrawsCompensated, ... }

WitchEffects.setMode('native')    // 立刻全量直通，保留包装层
WitchEffects.setMode('balanced')  // 切换会清空已有时间窗
WitchEffects.setMode('strict')
WitchEffects.setMode('gentle')

WitchEffects.resetStats()         // 清零统计并清空时间窗
WitchEffects.getPresets()         // 四种预设的副本

WitchEffects.dispose()            // 推荐卸载：若我们的包装仍是最外层，精确恢复原函数引用
```

`dispose()` 是一次性的：已卸载实例不会再次生效；要重新启用，请重新加载脚本。若之后已有另一个 Mod 包装了它，`dispose()` 不会覆盖对方的包装，而是把我们的层置为不再分类、不再补偿随机数的透明直通（`status: 'disposed-inert-behind-wrapper'`）。

## 4. 安装/卸载草案（均未在真实游戏执行）

本仓库**只写入** `D:/360/witch-effects`；没有改动游戏目录、`mod.txt`、既有 Mod、存档或主线程测试。按现有 `G/mod/<名称>/script.js` 目录约定，未来在**游戏副本**验证时可这样做：

1. 备份 `G/mod.txt`；将整个 [dist/WitchEffects](dist/WitchEffects) 文件夹复制为 `G/mod/WitchEffects`（其中唯一的运行文件是 [script.js](dist/WitchEffects/script.js)）。
2. 在副本的 `G/mod.txt` 添加一行 `WitchEffects:on`（沿用其它行的格式，但本项目没有验证加载器是否接受此名称）。
3. 启动；只有出现预期弹字且 `WitchEffects.getState().status === 'installed'` 才算加载通路待验证，不是当前结论。
4. 回滚：在控制台 `WitchEffects.dispose()` 可立即恢复原生 `showDamage`；完整卸载则移除那一行 `mod.txt` 和 `G/mod/WitchEffects` 文件夹。

不要为了使用本原型去编辑主线程正在使用的游戏目录。不依赖 `WitchPace`、`WitchQoL` 或任何其它 Mod；不读写文件、不写存档、不注册定时器、不注入原生 UI/素材。

## 5. 行为保持与随机数边界（重要）

### 已做到的

- 允许显示：`original.apply(this, arguments)`，保留接收者、五个参数、原返回值路径。
- 超预算：不调用原生；仍执行原生该路径的**三次直接** `Math.random()`：`randomPos()` 的 Y、X 两次（93855–93856），以及 `GCAnimation` 的 `id` setter 中 `this._loadIDRD = Math.random()` 一次（62287–62298；由 `ani.id = isCrit ? 1015 : 1014` 触发）。然后同步、恰好一次执行 `onFin && onFin.run()`，返回 `undefined`。
- 不修改 `GameBattleData.calculationHitResult`、`hitResult`、`actionComplete`、牌序、随机数工具、`GCAnimation.prototype`、Tween、`setTimeout/setInterval` 或任何共享计时器。统计值只读。
- 自己的分类逻辑抛异常时 fail-open 调原生；原生/回调抛出的异常原样传播，不吞掉，也不重试。

### 尚不能保证的

**三次直接抽取相同，不等于整个引擎的全局 `Math.random` 流一定相同。** 被跳过的 `GameUI.load`、`GCAnimation` 资源加载、图层构造/渲染或异步贴图更新若间接调用 `Math.random`，这些附带抽取不会发生。例如解出代码中另有 `UIBitmap.onTextureUpdate` 的随机缓存串（64530–64533）；它是否会在这两种弹字的真实路径中触发，静态阶段没有证明。引擎基类、动态加密部分也可能有未穷尽的随机调用。

所以：**“不改变随机数”目前仅是设计目标与模型级验证结果，不是对真实游戏的保证。** 若实际玩法共享全局 `Math.random` 且这些附带抽取存在，跳过弹字理论上可能使后续随机流偏移。自动化测试只证明在本仓库按原生直接路径建立的镜像中，两次运行同为 36 次直接抽取且下一随机值一致；它不能替代真机插桩。对随机一致性要求严格时，请保持 `native` 或不要启用，直到完成真机验证。

## 6. 自动测试（已运行）

环境：随会话提供的 Node v24.22.3，无第三方依赖。

```powershell
node tools/build.mjs
node tests/run-tests.js
# 18 passed, 0 failed
```

[测试](tests/run-tests.js)覆盖：

- 四个模式、滚动窗口边界、按目标/全局上限、暴击豁免且不占预算、重置/切换清窗、800 条确定性混合流统计不变量。
- 用 `vm` 直接加载**构建产物**（非源码）：自动安装、重复求值幂等、不自套双层、公共 API。
- 12 次合成弹字（含浮点/负数/0/暴击/多目标）对比未改基线：原生 UI 加载/动画由 **12 → 9**，少创建 3 个原生动画；模型直接随机抽取 **36 → 36**、下一随机值一致；每次调用同步回调各恰好一次。只是合成计数，不是性能基准。
- `native` 真直通；`-2/-1/5/0.5/NaN/Infinity/'0'/null` 全部到原生且不占预算；分类时钟故障 fail-open。
- 保留 `this`、参数对象（包括带 `valueOf` 陷阱的 damage 不被强制转换）、原返回值和同步回调。
- 直接 `dispose` 恢复精确原函数引用；卸载后统计冻结；外部包装层在我们之后/之前两种链条都不被覆盖，已卸载层透明；宿主暂不支持时不抛异常并可在之后安装。

测试中的“原生函数”是为验证契约按解出源码手写的**镜像**，不是游戏本体。报告见 [docs/REPORT.md](docs/REPORT.md)。

## 7. 文件与构建

- [src/witch-effects.js](src/witch-effects.js)：全部实现（UMD、约 270 行）。
- [dist/WitchEffects/script.js](dist/WitchEffects/script.js)：交付单文件，由 `tools/build.mjs` 从源码原样复制。
- [dist/SHA256SUMS.txt](dist/SHA256SUMS.txt)：当前产物校验值 `7977c66ee520de447547d18cbe174aa071019c982c3b9b88e2be365ea10e59ec`。
- [tests/run-tests.js](tests/run-tests.js)、[tools/build.mjs](tools/build.mjs)、[package.json](package.json)。
- [research/](research/)：只读取证脚本，不参与运行、不随 Mod 分发。其中部分早期脚本是探索性草稿；[取证与交付报告](docs/REPORT.md)以已复核结论为准。

## 8. 下一阶段（需要真机/玩家证据才值得做）

1. 在游戏副本中只读/只观测确认卡牌战斗是否走到 `GameBattleAction.showDamage`，区分 1014/1015 与其它动画；本原型目前只完成了静态可行性。
2. 插桩对比原生/抑制路径每次调用的全局随机流增量及后续命中、骰子、牌序，确认上节的附带抽取是否存在；在此之前不宣称零玩法影响。
3. 记录真实弹字寿命、每帧创建量、卡顿堆栈或帧时间，决定时间窗/次数，而不是凭拍脑袋数字推广。
4. 若确认有效且安全，再做与原生美术/字体一致的小开关和当前模式提示；本次没有伪造未经截图的游戏内效果。
5. 震屏（`GameFunction.shake` 约 60268–60299）和粒子不在本次交付内。前者递归改相机并消耗随机数、可能影响点击位置，后者未证实与此弹字路径相关；没有足够运行时证据，不贸然拦截。
