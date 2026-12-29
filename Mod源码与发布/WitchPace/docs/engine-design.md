# WitchPace 最小节奏引擎设计（静态方案，未实现/未实测）

> 状态：2026-12-27。只读审阅 `src/compat.js`、`src/native-ui.js` 与相关的 Runtime 静态材料后给出的实现契约；没有生产源码、没有运行游戏、没有读取/改写真实存档或工坊。本文的倍率与毫秒数都是由源码推出的目标值，不是加速收益的实测结论。

## 1. 推荐结论（先看）

首版只做两个彼此独立、可单独关闭诊断的旋钮，装在同一个**无原型补丁的实例状态机**里：

| 用户档位 | `GameBattle.settlementWaitTime` | 已拥有的 battle `avatar.fps` | 性质 |
|---|---:|---:|---|
| 原生 `native` | 1000 | 原值（实测读得 20） | 不写任何游戏对象；引擎不挂轮询 |
| 轻快 `light` | 800 | 24 | 参数目标；先作为实验候选 |
| 较强 `strong` | 600 | 30 | 仅在轻快有稳定正收益且无回归后开放验证 |

- **旋钮 A：缩短战斗结算里的纯等待参数。** 只在真实战斗期间把 `GameBattle.settlementWaitTime` 从基数 1000 写成 800/600；源码在 `Avatar` 战斗动作之外的单次结算定时器创建时读取它。它不移动回调体、不改变先后顺序；已经创建的原生定时器不会被改写。
- **旋钮 B：在战斗空闲安全点改实际 battler 的 `avatar.fps`。** 从 20 改成 24/30 后，不只是待机播帧，**后续动作也会用新帧率**，直到回安全点恢复。它可能影响动作完成/命中信号时序，不能称为已被证明的“纯等待”；必须单变量实测。
- **首版不做** 非战斗 `CommandTrigger.waitFrame` 缩放，不碰 `waitTime`，不碰 `Laya.timer/scaleTimer`、`Laya.Tween/TimeLine`、`GCAnimation.fps`、`os.fps`、`runtimeStyle`、`requestAnimationFrame`、`performance.now`、`Date*`、全局 `setTimeout`、webAudio、输入或随机数。
- 生产 UI 只暴露三档；诊断构建可在 `createEngine` 的选项里分别关闭 A/B 做消融，不把消融档加进玩家 UI。**原生是默认且零写入，不是先开再关。**

## 2. 已核对的模块边界（决定怎么接线）

### 2.1 `src/compat.js` 实际提供什么

- UMD 导出 `WitchPaceCompat={version,VERSION,createCompat}`（`:617-633`）；`createCompat(host)` 接收 `onChange(state,kind)`、`onError(info,state)`、`guard(request)`、以及供票据用的宿主 `setTimeout/clearTimeout`（`:32-64,195-202,254-279`）。
- `defineCapability(name,spec)` / `claim(name,{id,priority,install(ctx)})` 是**同一 compat 实例内的独占声明**，只激活最高优先级 claim，同优先级报错（`:95-144`）。它不是跨 Mod 的全局锁。`ctx.installMethod` 只能包装可写的函数值槽；`Avatar.prototype.fps` 是 getter/setter 访问器，不符合也不应为了改值去包装（`:349-357`）。
- `ctx.defer(original,thisArg,args,{delayMs})` 会自己用宿主定时器另排票据，`disable()` 会同步冲刷票据（`:210-220,243-282,466-475`）。这适合把一个尚未提交的调用延后，不是观察或缩放原生 `Callback.delayRun` 的机制；首版禁用。
- `compat.disable()` 期望同步 cleanup；cleanup 抛错会把 compat latch 为失败（`:466-485`）。而节奏引擎在动作中只能**延迟到安全点恢复**，所以不能让 compat 的 cleanup 承担异步恢复，否则会出现“compat 已 disabled，但 avatar 仍是 24/30”。`ctx.guard`/`compat.guard.snapshot` 只调用 `host.guard` 做检查，不会自动在每次属性写入前拦住写入（`:528-570`）。
- 结论：**首版引擎不安装任何 compat method wrapper、不占 defer 票据、不把异步恢复塞进 compat cleanup。** 引擎可作为独立服务由外层 runtime 创建；若外层停用 compat，必须同时调用引擎的 `requestMode('native')`/`shutdown()`。产品调参后 `compat.getState().patches` 应仍无节奏相关钩子。

### 2.2 `src/native-ui.js` 实际提供什么

- 导出 `createNativeUI(options)`、`DEFAULT_LAYOUT`、`DEFAULT_MODES`（`:571-592`）。`DEFAULT_MODES` 只有 `native/light`，默认 label 是“原生/轻量加速”（`:20-23`），**要显示轻快、较强三档必须显式传 `modes`**。
- `options` 可用 `getValue()`、`onChange(value,meta)`、`value`、`modes`、`title`、`pollMs`、`global/getGameAPI` 等；窗口只在原生 `GameUI.get(6)`（`GUI_Setting`）存在时挂载，默认每 100ms 用宿主 `setInterval` reconcile（`:181-229,277-295,481-508`）。这是 UI 自己的真实定时器，只负责覆盖层。
- 点按 `cycle()` 会先乐观绘字再调用 `onChange(next.value,meta)`；回调异常被 `report()` 吸收不会炸游戏（`:312-338`）。控制器冻结为 `{version,start,tick,refresh,dispose,setValue,getState}`；`setValue(value,{notify:true})` 才反向调用 `onChange`，默认不通知（`:522-579`）。`getValue` 仍是权威；`setValue` 只是到权威值改变前的临时覆盖（`:277-289,522-548`）。
- 结论：`UI.onChange` 只把**用户意图**交给 `engine.requestMode(next)`，不直接写 fps/等待常量。`UI.getValue` 返回引擎的 `requestedMode`（玩家选了什么）；是否已生效看 `engine.getState().effectiveMode/applied`，不要用 UI 文本证明已生效。引擎自动回退或失败时调用 `ui.setValue('native')`（不通知）让界面收敛。UI 关闭/卸载不等于停用引擎。

## 3. 为什么只改这几个实例字段，不去包装计时器

这一节只列与边界有关的静态证据；完整原始调查已交，所有运行时收益仍未知。

- 这份 Runtime 同时存在至少三套推进器：① Laya 1.7.17beta 的 `Laya.timer/scaleTimer`，由 Stage/Render 的 rAF 循环驱动；`Laya.Tween` 走 `scaleTimer.frameLoop`，完成回调依赖帧，不是统一听一个 `window.setTimeout`。② GameCreator 的 `os`：`os.add_ENTERFRAME/remove_ENTERFRAME` 把回调放进 `_enterframeMap`，原生 rAF 回调经过自己的真实时钟分频闸门后逐个 `apply(thisPtr,args)`；ClientMain 还把 `os.fps` 从默认 60 设为 62。③ 游戏 `Avatar` 自己 `os.add_ENTERFRAME(this.onRender,this)`，用 `Date.now()` 差值按 `this.fps` 算应播到第几帧。
- Runtime 中 `Callback.delayRun` 另走宿主定时器；结算等待静态位于 `GameBattleAction.calcBattlersStatus`：每个 overtime 状态用 `Callback.New(...).delayRun(GameBattle.settlementWaitTime)`，最后 `onComplete.delayRun(needWait ? GameBattle.settlementWaitTime*2 : GameBattle.settlementWaitTime)`（解码文本 `:93995-94002`），基数定义 `GameBattle.settlementWaitTime=1000`（`:71474`）。因此替换全局 `Date*` 或只替换全局 `setTimeout` 不会统一改变这些路径；它们也不经过同一个可线性缩放的时钟。
- 直接读属性/改实例字段不需要截断原生调用。对于已知的静态等待，`settlementWaitTime` 在下一次创建定时器时被读；对于 Avatar，公开 setter 才是作者设计的传播入口。

## 4. 引擎对外契约与内部状态

建议以后新增独立 `src/engine.js`（本次不创建），UMD 暴露 `WitchPaceEngine.createEngine(options)`。它不依赖 DOM，不写日志到存档；宿主适配器负责提供真实的 `GameBattle`、`GameBattleAction` 构造器引用（它们可能是 eval 词法变量，不能只查 `window`）。

```text
engine.requestMode(mode) -> boolean     // 'native'|'light'|'strong' 之外返回 false；只改意图，不抛进 UI
engine.tick() -> state                 // 私轮询调用；也允许诊断/单测手动推进
engine.getState() -> 纯数据快照         // 不含 battler/avatar 引用，不写游戏
engine.shutdown() -> state             // 不再提档；若曾生效，保留最小恢复看守直到安全恢复完成
```

`getState()` 至少区分这些字段（名称可随实现微调，语义必须保留）：

| 字段 | 语义 |
|---|---|
| `requestedMode` | UI 的意图，立即改变；可先于实际生效 |
| `effectiveMode` | `null/'native'/'light'/'strong'`；仅当两旋钮都按该档验证通过时才是 light/strong；回退过渡时仍是旧有效档 |
| `interventionActive` | 是否仍拥有任一非默认写入；`requestedMode==='native'` 不保证它为 false，必须等安全恢复 |
| `phase` | `native`（零写入且无定时器）/`waiting`（有意图，等安全空闲）/`applied`/`reverting`（已有写入，等安全点换档或恢复）/`latched`/`disposed` |
| `fps` / `wait` | 各自 `status:none|applied|restored|blocked|conflict|rollback-pending`、`ownedRoots`、`verifiedParts`、`baseline`、`target`，只放数值 |
| `generation` | 每次开/停看守、回退、shutdown 递增；迟到或重复 interval 回调不得动新一代以外的对象 |
| `lastError` | `{code,where,message}` 的纯数据副本；错误文本不包含角色数据 |

**可写所有权只在引擎私有记录里**：`owned.roots=[{battler,avatar,baselineFps,writtenFps,parts:[{avatar,baselineFps,writtenFps}]}]`，`wait={owned,baseline:1000,written}`。不要改 `Array.prototype`、Avatar 原型或给对象加持久标记；若诊断需要对象身份，只记 BIOS 无意义的计数/探针已有 tag。恢复后释放强引用，避免把废弃 battle 对象留在 Mod 全局。

### 4.1 建议轮询

- 用创建时从宿主取得的真实 `setInterval/clearInterval`，间隔建议 50ms；**仅 `requestedMode!=='native'` 或仍有 `interventionActive` 时存在**。启动默认原生时 `timerId===null`、`ticks===0`、零属性写入。不使用 rAF、不挂 `os._enterframeMap`、不包装任何游戏方法。
- 回调只读几个标量，且只在状态改变时比较/写；读失败、宿主没就绪或值不是预期类型时直接不写。页面切后台导致 interval 节流只会延后换档，不会让写发生在错误阶段。
- 可以另加节流的状态回调供 UI `setValue`，但它不能成为恢复唯一依赖。UI 的 100ms 轮询和引擎看守彼此独立。

## 5. 安全点与状态机

### 5.1 战斗空闲守卫（唯一允许提档或换目标帧率的地方）

以下全部为真，且连续 `stableTicks`（建议 2 个 50ms tick）成立：

```text
GameBattle.state === 2                  // 真正进行中的战斗；0/1/3 都不算
&& GameBattle.inTurnStage === 2           // 静态 nextStep :71066-71079 先自增后按旧值分派；玩家控制阶段值为2
&& GameBattle.playerControlEnabled === true
&& GameBattleAction.inAction === false    // 仅严格 false；未知/undefined 不写
&& !(typeof GameDialog !== 'undefined' && GameDialog.isInDialog)  // 若宿主能解析，有对话覆盖时保守不切
```

依据：`nextStep` 在 `:71062-71081` 先清 `playerControlEnabled=false`，玩家阶段才由 `nextPlayerBattlerControl` 置 true（`:71139-71145`）；`GameBattleAction.inAction` 提供动作层忙闲（`:71508,93781`）。`runtime-probe` 的低频状态快照正是 `state/round/turnStage/playerControlEnabled/actionInProgress`（`diagnostics/runtime-probe.js:528-537`）。数值与采样只在样本出现后当优化目标；若实机发现 `inDialog` 不可解析不要因此强行写。

两连采的作用是排除阶段翻转瞬间；JS run-to-completion 保证 tick 内验证后写入不会被另一游戏回调插到中间。守卫成立表示“当前没有正在进行的战斗动作”，**不表示没有待机动画**：Avatar 待机仍可能自动播。切换 fps 时待机循环仍会按新周期取帧，可能有一次观感上的相位跳变；不得声称零相位变化。

### 5.2 退出/降档安全点

- `GameBattle.state===0` 且该观察跨过了 stop 的同步调用栈（轮询在下一轮才看到，天然如此；最好连续两次确认），才视为战斗已退出。`state===3` 是结算/结束检查阶段，**不在 3 时恢复**，等 0。
- 用户选原生/较强→轻快等降档请求若发生在动作中：只更新 `requestedMode`，旧 `effectiveMode` 及拥有的写入原样保留；到下一次空闲守卫成立或退出安全点才原子换档/恢复。典型延迟是完成当前动作到下一个玩家空闲（可能数秒），不是“点了立即变”。这就是“动作进行中禁切”的代价，UI 应显示的是意图，不要谎称已恢复。
- 不受支持的场景（纯 AI 战、卡死无法回到空闲、切后台不再 tick）：保持旧状态并如实报告 `reverting/rollback-pending`。不为了完成恢复而在动作中写。`shutdown()` 也不得强制同步写；它进入只恢复的看守，成功后才清 references/interval。

### 5.3 迁移表

| 当前 | 事件 | 动作/下一状态 |
|---|---|---|
| native，无所有权 | `requestMode('native')` | no-op；无定时器 |
| native | `requestMode(light/strong)` | 启动看守→waiting；尚未写任何字段 |
| waiting | 空闲守卫连续成立 | 预检全部不满足前零写入；通过则 apply 整档→applied；失败回原生/记录 blocked 或 latched |
| waiting/applied | 只读守卫发现 `state===0` 或尚未 acted | 不写；保持等待；没有所有权时不需要恢复 |
| applied | `requestMode(同档)` | 幂等；继续看守退出 |
| applied | `requestMode(其他非原生)` | 置新意图；当前动作中不写；空闲安全点按事务换档。失败则回退 native，不退回半套 |
| applied | `requestMode('native')` | 置意图 native→reverting；空闲/退出安全点恢复两项；完成才 `interventionActive=false`。若 requested 仍 native，停定时器→native |
| applied，requested 仍轻快/较强 | 安全退出 `state===0` | 自动恢复两项到原生基线→effective=null、waiting；下一场真实战斗第一个空闲再加，避免非战斗期间长期改写 |
| 任意 | 内部异常 | latched；不再提档，尽力回默认；rollback 未完成保持 `interventionActive=true` 并只做受限恢复，见 §6.4 |
| 任意 | `shutdown()` | requested=native、禁止提档；无所有权时清看守→disposed；有则等安全点恢复→disposed |

一旦 applied，**帧率跨整个回合链保持**，不会在每次出牌前/后自动还原，否则只会让待机画面变快，无法测试动作动画是否是瓶颈。它只在下一空闲换档/退档或离战恢复。

## 6. 两项写入与回滚细则

### 6.1 公共预检/提交顺序

1. 只针对引擎自己从 `GameBattle.playerBattlers` 与 `GameBattle.enemyBattlers` 取得的 battler 的 `.avatar`；不遍历 `Game.currentScene.sceneObjects`，不碰 UI 小头像、立绘或非战斗场景对象。去重同一 `avatar`；`isDisposed/isLoading/avatarList` 异常者使整次 fps 预检不通过，不做半套。
2. 新拥有时的规范基线是实际读得的 20（不是盲写常量）：根及其当前所有 parts 必须为正数且同为原生预期 20，记录的是**每对象实际值**。若已被别的 Mod 改成其他值、部件混速、字段被重定义/不可写，报 `blocked/conflict`，不覆盖。退出恢复用保存的 actual baseline，绝不以“应该是20”代替。
3. 新拥有时 `GameBattle.settlementWaitTime` 必须仍为原始 1000；其他值视为外部所有权/已定制，跳过而不把别人的1500缩成1200。两旋钮都要在该档启用时，先过两边预检，任一不满足则零写入。
4. apply 目标档：先写 fps 并立即重新读取所有 roots/current parts 校验，再写 `settlementWaitTime` 并校验。wait 写入/校验失败就把刚改的 fps 回滚到基线。任何失败统一回 native 基线，不保留“旧的 light 看着还行”的半状态。校验/赋值都是同步的，中间不 `await`、不排伪游戏事件。

### 6.2 `settlementWaitTime`（纯参数，无方法钩子）

- 所有权形状极简：`wait={baseline:1000,written:800|600,owned:true}`。普通位置赋值 `GameBattle.settlementWaitTime=written`，再 `===` 核对；不把 `settlementStep/calcBattlersStatus` 换成 wrapper。
- 生效证据是**之后新建的** `Callback.New(...).delayRun(...)` 请求携带 800/600（有 overtime 时 onComplete 为1600/1200），不是修改瞬间的读值。已经用1000排入浏览器的定时器不做追溯，也不应尝试 clear/re-arm；因此从切档到下一动作，可能出现上一档已排回调。
- 恢复：仅当当前 `GameBattle.settlementWaitTime===written` 时写回保存的 baseline，并核验。若当前是别的数，视为其他写入者接管，放弃该槽所有权且**绝不覆盖**；若内部错误导致回滚不完整，仍优先把 wait 写回默认以免继续产生加快请求，再记录错误。
- 同值歧义：若别的 Mod 恰好也把值设成同一个800，标量无法区分是谁写的。只能靠所有权检查、尽量短的真实战斗作用域和公开说明来限险；不要在原版函数上留标记。

### 6.3 `avatar.fps`（只走作者 setter；精确恢复 parts）

静态事实（`research/decoded_chunks.txt` 物理行）：

- `Avatar` 构造默认 `_fps=12`（`:97927`）；实际战斗根在初始化/复用后读得20，本文不假定所有 Avatar 都20。
- `Avatar.prototype.fps` getter 返回 `_fps`，setter 先 `MathUtils.int(v)`、同值直接 return，再写根 `_fps` 并把 `v` 赋给 `avatarList` 中每个非自身的 part（`:97989-98005`）。正目标24/30不会触发 `v<=0` 的根夹紧差异。
- 实际取帧在 `Avatar.prototype.onRender`：自动播放时 `Date.now()` 得 `timeIntervalMs`，按 `1000/this.fps` 算应到帧；某帧 `wait_type==1`/`2` 时还会分别换算帧等待或真实毫秒等待（`:98627-98654,98767-98775`）。所以中途改帧率会让在播循环按新周期算出一个不同步的帧，也可能改动作内部等待；这是动作中禁切的原因。
- 新部件接入时 `addPart/addPartByAvatar/changePartByAvatar` 会设 `part.fps=this.fps`（`:98378-98390,98409-98431,98474-98504`），故 boost 期间异步加载的新 part 通常继承目标。不要为此 hook 这些方法；恢复时仍以当时实际 `avatarList` 复核。`changePart`（`:98369-98377`）没有显式写 fps，属于未确认边角，闸门和验证要覆盖。
- battler 的 SceneObject 包装另有 `avatarFPS` setter 转写 `this.avatar.fps`（`:57711-57712`），且 `syncAvatarStateToSceneObject` 会把实际 fps 差异回写 `_avatarFPS`（`:57559-57560`）。首版只写真实 `battler.avatar.fps`，不主动改包装影子字段；其他 Mod 可能读它，因而有短暂影子滞后的兼容风险。

具体步骤：

1. **采集**：安全空闲时对每个去重根取 `base=fps`，确认根/全部当前 parts均为可读的规范原生值20且不是 disposed/loading；存根、parts 引用和 base。遇到已有 owning 记录时检查实际仍等于自己上次写的 `writtenFps`，而不是重新捕获24当基线。
2. **提档/换档**：只执行 `root.fps=target`，让原 setter 自己传播；然后验证根和每个当前 part 的实际读数均等于 target。若任何一处不符，抛内部 `E_FPS_VERIFY` 并进入回滚，不强行用私有 `_fps` 偷写，不替换 setter。新档目标：light 24、strong 30。
3. **恢复顺序与 setter 早退坑**：先尝试把每个仍由自己拥有的根从 `writtenFps` 写回该根 `baselineFps`，让原 setter 传播。**随后必须逐 parts 核验**；因为 setter 在根已经等于目标值时直接 return（`:97993-97994`）。若根已是20但某个子 part 仍是24，需对那个子 part 单独执行它的公开 `fps=baseline`。不能只核验根就宣称恢复。
4. **外部漂移不抢写**：若根当前既不是自己的 `writtenFps` 也不是其基线，视为游戏新初始化/另一 Mod 接管。不要对它写回基线；仅对仍等于自己 writtenFps 的已拥有 parts 逐只恢复，释放根并记录 `conflict`，回退 native。若根恰等于 writtenFps 但其实是别人写的同值，无法识别，残余风险同 wait。
5. **生命周期**：恢复时跳过 `isDisposed/isLoading` 或不再挂载的对象；旧 parts 被移除但未 dispose 的，仅当仍是自己写过的对象且当前值等于本引擎目标才恢复。恢复成功/放弃所有权后清空引用。新召出的 battler 若在动作中出现且原生20，不在动作中改；到下一空闲才纳入 ownership。战斗退出优先在0后恢复，避免对已回收对象留写入或与缓存复用初始化打架。

### 6.4 错误回退与验证不变量

- 预检失败、等待条件不满足、对象不存在：**零写入**；`waiting` 可继续观察，不 latch、不把可恢复的正常过渡当错误。
- 已开始写入后任一步抛错或验值失败：立即置 `latched=true`、撤销意图为 native、不再升级；尽力按下面的逆序恢复**所有**自己仍拥有的槽：①逐根/逐 part 把 fps 恢复/核实；②把 wait 恢复到 baseline 或确认外部已接管。即使 fps 回滚失败也继续恢复 wait；不因一项失败跳过另一项。
- 回滚成功：`interventionActive=false`、`effectiveMode=null`、保留 `lastError` 供 UI/诊断显示，停定时器（除仍需看守的部分）。不要自动重试加速档。
- 回滚未完全成功：保持 `latched` 且 `rollback-pending`，保留最小恢复看守，只在空闲/退出安全点或用户再次 shutdown 时重试未完成项；每次只核验/回写仍等于自己 written 的值，避免覆盖外部接管。建议每秒最多一次、全部成功即停，不无限总线刷写。宿主已卸载/进程退出则只能诚实报告无法完成，不做危险“强制恢复”。
- 目标必须保持数字类型、有限，等于预期整数；getter 报错/返回异常绝不继续后续写入。失败日志只记错误名、阶段和数量；不要记录角色/存档内容。

## 7. 与原生 UI 的具体接线（伪代码，非已实现代码）

```text
engine = WitchPaceEngine.createEngine({ resolveRuntime: adapter, tickMs: 50, stableTicks: 2 });
ui = WitchPaceNativeUI.createNativeUI({
  title: '出牌节奏',
  modes: [{value:'native',label:'原生'}, {value:'light',label:'轻快'}, {value:'strong',label:'较强'}],
  value: engine.getState().requestedMode,
  getValue: function () { return engine.getState().requestedMode; },
  onChange: function (next) { engine.requestMode(next); }
  // autoStart 默认 true；覆盖层仍只挂原生设置 #6
});
```

- `requestMode` 被 UI 回调调用时不得抛错、不得直接改 fps。UI 点击后的即时显示只是意图；`getState().effectiveMode/interventionActive` 才是审计依据。
- 引擎失败或自动回退时，外层可 `ui.setValue('native')`（**不要** `notify:true`，以免反馈环）；即使不调用，下一次 `getValue` 也会读回 native。正常自动退出/再入战不把 requested 改成 native：玩家选轻快后跨战斗仍是想轻快，只是非战斗没有写入。
- 要彻底卸载：先让 UI `dispose()` 释放覆盖层与它自己的 interval，再 `engine.shutdown()`；引擎若有恢复看守应独立存活到安全恢复完成，不能被 UI 的 disposed 状态一并清掉。

## 8. 低开销实机对照：三层证据分开收集

### 8.1 变量与顺序

`runtime-probe` 是观察器：原生 rAF/Timer 都保留，重写仅用于记录、100ms 才采一次战斗快照；不逐帧写 RENDER，不造游戏事件。它仍非零开销，且实机有效性尚未由本子代验证。建议每个实验臂用独立 NDJSON 路径（注入前设 `WITCH_PACE_PROBE_OPTIONS={path:'...',waitMs:...}`），按 `sid` 分段；始终同时开相同观察器，避免把有/无探针差异算成收益。

1. **N 基线**：引擎 requested/effective 都 native；先确认 `timerId=null`、ticks0、无属性写。
2. **W-only**：只开 wait 的轻快目标800，fps 保持原生20。验证纯等待参数是否真的进入计时及能缩短多少。
3. **A24-only**：只开 fps24，wait 保持1000。验证动作帧率/周期是否变化以及是否影响完成信号。
4. **L 合并**：800+24。与 N 比用户可见时长；与 W/A 分解贡献。
5. **R 回退**：请求 native，分别在动作中点击（应等安全点）与空闲点击；核验回到20/1000、无新缩短请求、引擎最终零所有权/零定时器。
6. **S 较强**：只有 L 有稳定正收益且 R/回归干净后，才测600+30及回退。不得一开始就把更强档的体感当证据。

顺序可做 N→W→N→A→N→L→N→S→N 的往返，减少缓存/熟练度偏差；同一角色、同一关卡/牌组/动作、同一机器与画质设置。正式产品是否保留 W-only/A-only 不由 UI 暴露，仅诊断创建选项。不要读取或改真实存档来造战；测试由 lead 按既有隔离流程决定。

### 8.2 `runtime-probe` 能直接/间接看到什么

| 目的 | 探针事件/字段 | 判读与限制 |
|---|---|---|
| 等待目标是否进入 Runtime | `delay_request`：`rid/delayMs/battlePhaseAtRequest/scopeAtRequest`；关联 `timer_done.elapsedSinceRequestMs/drift/callbackMs`；邻近 `call/return` 的 `calcBattlersStatus/settlementStep` | 基线结算应见1000（有 overtime 另有2000）；W-only/L 新排请求应见800/1600。必须按战斗阶段和调用上下文筛，不能把所有恰好1000ms的非结算 delayRun 都当收益。`drift` 是调度延迟，不是加速；看实际 elapsed 是否随目标下降且结果完成正常。 |
| Avatar 是否真用新 fps | `avatar_play_request`：`fps/totalFrames/currentFrame/actionId/requestAccepted`；`avatar_action_complete`、`avatar_action_change` 的 `fps/cycleMs/plannedCycleMs` | 原生新开的动作/循环 fps=20；提档后应是24/30。只比较**从新帧率生效后开始并完整结束**的循环，按 `actionId+totalFrames` 分层，排除切换当刻那一个相位异常周期。`cycleMs` 可含事件循环语义，不等同整张牌的耗时；静态理论比例只是 20/24≈0.833、20/30≈0.667，实测不一定线性。 |
| 是否影响别的计时路径（负对照/回归） | `gc_play_start/gc_signal/gc_complete/gc_stop`、`tween_request`、`wait_request/wait_complete`、各 `call/return` span | 预计 GCAnimation、Laya/自定义 Tween 参数、非战斗 CommandTrigger 等待不应因 A/W 改变；若变了说明有耦合或误伤，要停下定位。B 的速度变化可能值得继续上线，但任何信号时序或结算数据异常优先撤。 |
| 整段体感的粗时间线 | `input_*` trusted DOM 事件、`battle_snapshot`、各动作事件、`probe_heartbeat` | snapshot 明确是100ms轮询、不是事件精确时间；只能辅助对齐，不可拿它宣称毫秒级或从单次点击推因果。最终用户价值需外部录屏/可读手牌时间与玩家试玩确认，探针只证明机制真的发生。 |
| 探针自身负担 | `install_diagnostic`、`probe_heartbeat.dropped/queue/emitted`、`avatar_play_request.fps` 等计数；文件只在事件发生时写 | 看掉包/队列异常；短程有信号后应做无探针复测确认方向不反转。不要把该观察器的开销当生产引擎开销，也不要声称它已实测“几乎零成本”。 |

另需由引擎自身 `getState().fps.verifiedParts/ownedRoots/wait.written` 核验内部所有 parts 和静态标量——runtime-probe 目前只记录 Avatar 播放事件快照，不逐步记录每个 part 的 fps setter，也不持续记录 `settlementWaitTime`。两套证据合起来：引擎证明“写对且知何时退”，探针证明“后续真实请求/播放确实改变”，外部观测证明“用户确实更快且没坏”。

### 8.3 判读底线

- 先跑小规模多轮探索，再按相同动作/总帧数收集足量对照（建议每个关键动作至少约20个匹配完整周期、每臂记录所有结算样本；若稀有场景不足就标未知，不能靠一次）。报告各臂原始时间、中位数/分布、fps/请求值命中率，不把计划值写成结果。
- 若 W-only 只省参数但端到端无稳定可感收益，A-only/L 无明显改善或分布重叠严重：按“没有验证收益”处理，不开放更强档。若只有其中一项有贡献，就只保留有证据的一项，不因设计里写了两项而硬凑。
- 任何一臂出现血量/伤害/状态跳层或漏触发、死亡/复活异常、多段攻击或 overtime 结算提前/重复、牌序/随机分歧、卡输入/卡回合、结束/继续旧档回归、声音明显错位等，立即回 native；不强称实现无 bug。探针日志不是存档，不提交真实用户数据。

## 9. 重点回归与剩余风险

1. **fps 会改变动作，不只是等待。** 目标只允许在空闲切换，但新 fps 将用于后续动作；`onRender` 的帧周期、`waitRender_waitCount` 与帧驱动的完成/信号都可能改变。若命中判定读帧信号或其它真实延时回调与动画存在竞态，可能出现语义偏差。必须用实际出牌/受击/多段/状态伤害和胜负流程验收，不能仅凭测到一个更短动画就称安全。
2. **修改 fps 的局部瞬间仍有待机相位变化；fps30 在弱机可能提高 CPU/GPU 压力导致帧时间反而上升。** 收益未测；若掉帧更大则撤，不用去继续改 rAF/os.fps 补。
3. **部件、缓存、其它 Mod。** 只改根由 setter 传播；换装/新增部分、`changePart` 未显式写 fps 的边角、缓存 battler 复用、SceneObject 影子 `avatarFPS` 以及第三方重置/同值写入都可能造成漂移。引擎逐 parts 验证、遇外部漂移不抢写；兼容声明不能超过实际测到的组合。
4. **命令层/Audio 不在首版。** `CommandTrigger.waitFrame/waitTime` 是非战斗命令帧轮询，可能影响 UI/对话/GUI；没证据暂不上。Laya/GC 其它动画、音效/语音通道不跟随 `avatar.fps`，可能出现动画变快但语音仍长或音画不同步；不是本引擎修正范围，只做风险验收。
5. **“原生零干预”的严格定义。** 默认 native 的引擎零写入、无看守定时器；UI 模块自己的 100ms reconcile 与诊断探针不算引擎游戏写入。应用过再点 native 必须等安全点，期间 `interventionActive===true`；已排的缩短定时器/已开始的循环不能追溯，只有恢复后的新请求回到原生。不要把 UI 文字、探针存在或切档请求误当已恢复/已生效。

**交付判定：** 先实现并单测状态/回滚（替身对象、无真实游戏），再按上表只做 A、B；必须同时得到“实际目标值命中、真实等待/动画有方向正确的数据、端到端收益稳定、可逆且无行为回归”后才可称验证有效。在那之前保持 native 默认，不用强档，不改 Date/rAF/全局计时。
