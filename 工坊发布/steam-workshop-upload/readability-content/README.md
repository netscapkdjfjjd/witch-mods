# WitchReadability v0.3.5 0.3.4 — 战斗卡牌悬停整卡放大（左侧不挡点数 · 2× 高清快照）

> **v0.3.5 新增**：悬停我方手牌（卡牌1/2/3）或主动牌（主动1/主动2）时，在敌方卡牌上方显示「敌方最终点数」（加成后的最终点数，战斗变量 11）；若原始骰（变量 68）与最终值不同，再附带原始值与差值。移开/失焦即隐藏。

> 独立、可卸载的战斗卡牌放大 UI 原型。**0.3.4 是 2× 高清快照的修正版**：0.3.3 引入超采样后在实机出现“放大件全黑”，原因是 Laya 的 `drawToCanvas` 不会重置 `RenderState2D.worldClipRect`（仍是屏幕的 1600×900），把 3200×1800 的快照裁掉了大半；0.3.4 在截图期间临时放宽该裁剪矩形并同步还原，同时加了空快照自动回退 1:1 的保护。

![离线交互预览：悬停中间手牌后整卡放大（左侧，不挡点数）](preview/zoom-preview.png)

上图为无头 Edge 运行 [preview/preview.html](preview/preview.html)（带 `?demo=hand2`）的**离线预览**：底图是真实游戏窗口截图（1:1 截图，所以预览里的放大件仍是位图放大效果），整卡放大走的是与发行包相同的模块逻辑，只是 `Laya.stage` 被 mock 为返回该截图。**不是实机截图**；实机由 0.3.4 的超采样渲染提供更清晰的文字。

## 1. 方向与实机反馈

- 玩家评论证据（只读 [reviews_flat.txt](../witch-qol/research/reviews_flat.txt)）：第 89 条写 **“卡牌效果的字特别特别小。”**；第 128 条谈的是诅咒挑战的刻意隐藏，本 Mod 不揭穿，也不解释规则。
- 原生 `ui22` 静态布局：三张常规手牌 207×292；牌名 15px、牌面效果描述 11px、法力消耗 22px；原生已有每牌关键词框（12px）与状态图标提示（18px），本原型不改写这些原生提示。静态设计值不代表实机测量或无障碍认证。
- 2026-12-28 用户纠正：“大字阅读其实不准确，是卡片的大字”，并认可“悬停手牌整卡放大”的方向。0.3.0 改为**悬停时放大整张手牌**，不再渲染文字面板，也不需要 Alt/F8。
- **0.3.0 实机试点发现**：裁剪错位（`drawToCanvas` 按窗口显示比例 0.8333× 渲染，而代码按 1:1 裁剪）；顶部居中 2.15× 放大卡挡住中央 MIN/MAX 骰点与回合区。
- **0.3.1 修正**：按显示尺寸快照并按 `stage.transform` 映射裁剪；放大卡移到**左侧安全区**，默认 **1.9×**，不挡骰点。
- **0.3.2 扩展**：把 `主动1`、`主动2`、`敌方卡牌` 也绑定悬停放大（6 个槽位）；敌方卡牌沿用诅咒/千目双遮罩 fail-closed。
- **0.3.3 尝试清晰化**：用户反馈“放大后有点糊”。改为临时放大 `stage.transform` 后 `drawToCanvas(3200×1800)` 做 2× 超采样。**实机结果：放大件全黑**——因为快照被 `RenderState2D.worldClipRect`（屏幕的 1600×900）裁剪，只输出了左上角 1600×900，其余透明；按 2× 映射裁剪就裁到了透明区域。
- **0.3.4 修复**：在超采样截图期间同时临时把 `RenderState2D.worldClipRect` 设为快照尺寸，`finally` 中与 `stage.transform` 一起立即还原；并增加“裁剪结果全透明则回退 1:1 快照”的保护。实测（在运行中的游戏里直接验证）：2× 快照完整输出 3200×1800，裁剪出的 346×488 卡牌 OCR 能清晰读出“一般攻击魔法 / 造成1.5倍点数的法术伤害”，屏幕画面保持正常。

## 2. 已实现（v0.3.4）

| 方面 | 实现 |
| --- | --- |
| 槽位 | 6 个只读槽位：三张手牌（手牌1/2/3）、两张主动牌（主动1/主动2，右下）、敌方卡牌（右上）。绑定的是 UI22 原生组件实例 ID；主动2 在部分战斗帧位于屏幕外，悬停不到也不会触发。 |
| 触发 | 仅绑定这些卡牌节点的 `mouseover` / `mouseout`。悬停即显，移开即藏；不需要按键。每 100ms 轻量轮询检查界面/遮罩/字段。 |
| 高清整卡放大 | 悬停时计算目标快照密度：`factor = clamp(zoom × 显示比例 / 舞台缩放 × 1.05, 1, 3)`，并受 4096px 边长与约 650 万像素上限约束（1600×900 窗口、zoom 1.9 时约 2.0× → 3192×1796）。临时设置 `stage.transform` 的 a/d/tx/ty × factor、并把 `RenderState2D.worldClipRect` 设为快照尺寸，然后调用 `drawToCanvas(快照宽, 快照高, 0, 0)`，在 `finally` 中立即还原两者；用 card 节点四角 `localToGlobal` 求 stage 坐标包围盒，再经同一（放大后的）变换映射到快照像素并裁剪。超采样失败（异常、返回尺寸被 GPU 截断、裁剪结果全透明）时自动回退到 1:1 显示尺寸快照。 |
| 显示位置 | 副本 fixed 在**左侧安全区**：默认 `left:6vw; top:24vh`，不覆盖顶部「回合」、中央 MIN/MAX 骰点和底部血条/骰子/金币等 HUD；带金色描边与投影；`pointer-events:none`，不抢焦点。原牌保持不动。 |
| 尺寸 | CSS 尺寸 = 裁剪像素宽高 ×（主 canvas 显示宽度 / 快照缩放比）× zoom（默认 1.9），并 clamp 到 30vw / 54vh；zoom 数值限制在 1–4。快照密度提高后 CSS 尺寸不变，但源像素更多、文字更锐利。 |
| 内容真实 | 放大件是当前舞台渲染的像素：不重写文案、不补释义、不重排字体；卡图 / 费用 / 关键词 / 状态都随该时刻牌面原样显示（主动牌的冷却徽章也在截图内）。 |
| 遮罩保护 | 手牌1 诅咒；手牌2/3 与敌方卡牌 诅咒+千目；主动牌无隐藏信息遮罩（冷却徽章只是叠加显示，不阻止放大）。fail-closed：每槽全部预期遮罩必须存在且 `visible===false`，且名称/描述可见、非占位，才截屏显示；否则该槽不显示。 |
| 重截与限频 | 每次重新进入卡牌都重新截；显示期间字段签名（名称/描述/费用/关键词）变化才重截；同签名截屏失败后 1 秒内不重试。 |
| 隐藏 | mouseout、任意 mousedown（之后需重新悬停）、窗口 blur、document.hidden、退出/换绑 GUI_22、字段不再可读、窗口 resize（下一次 tick 重截）。 |
| 隔离 / 容错 | 唯一 host `#witch-readability-layer` 的 open Shadow DOM；启动/事件/刷新均 try/catch，错误记入 `runtimeError` / `captureError`，不向原生事件抛异常；卸载移除 host 与全部监听，可重新安装。 |
| 配置 | 加载前 `window.WitchReadabilityConfig = { zoom: 1.9, left: '6vw', top: '24vh', captureScale: 0, enabled: true }`；zoom 限制 1–4；left/top 可为数字（px）或 CSS 字符串；`captureScale` 为 0（自动，默认）或 1–3 的固定超采样倍率（1 = 关闭超采样，退回 0.3.1 的清晰度）。 |
| 诊断 | `WitchReadability.getDiagnostics()`：version、installed、mode、bound、hovered、zoom、top、left、captureScale（实际使用的快照倍率）、captureError、lastCaptureMs、startupError、runtimeError。`_debug()` 额外给当前签名。 |

不发网络请求、不写存档/游戏文件、不派发鼠标或键盘事件、不改原生节点数值（`stage.transform` 与 `RenderState2D.worldClipRect` 只在同步截图期间临时修改并立即还原）。

## 3. 离线验证结果

- **纯逻辑 20/20**：`node --test tests/readability.test.js` — 文本清洗 / 占位 / 遮罩 fail-closed / 每槽字段 / 6 槽位 / 签名 / `cardRect` 四角与旋转包围盒 / `snapshotPlan` 缩放与偏移映射 / `captureSlot` 按 transform 裁剪 / **超采样：临时放大变换、按倍率裁剪、同步还原、异常与尺寸截断回退、无变换 mock 不受影响** / `captureFactor` 像素预算上限 / **`RenderState2D.worldClipRect` 临时放宽为快照尺寸并还原、全透明裁剪回退 1:1** / zoom、left、top、captureScale 归一化 / 原生纹理解码。
- **浏览器交互 46/46**：`tests/browser-smoke.html`（无头 Edge）— 单一 Shadow host、初始隐藏、pointer-events、6 张牌各 2 个可逆监听、无需按键悬停显示、stage 截图参数、裁剪像素尺寸、显示比例、无文案重排、同签名不重截、字段变化重截、mouseout 隐藏、重新进入重截、遮罩拦截与恢复、截屏异常隔离、异常后其他槽可恢复、敌方卡牌悬停与千目/诅咒遮罩拦截、主动牌 1/2 悬停、mousedown 后不幽灵重显、blur 隐藏、禁用/启用、卸载与重装、诊断 mode/zoom/left/top、真实 Laya 缩放变换下的自动密度快照与 transform 裁剪、transform 截图后还原、captureScale:2 的 2× 快照（3200×1800）与 2× 裁剪尺寸（345×487）、**worldClipRect 临时放宽与还原、诊断 captureScale**。
- **自动挂载 10/10**：`tests/auto-smoke.html` — 直接 script 加载自动安装、配置 top、等 GameUI 出现后绑定、悬停显示、裁剪尺寸、zoom 1.8 生效、mouseout、卸载。
- **错误隔离 4/4**：`tests/auto-error-smoke.html` — 配置 getter 抛错时不向页面抛异常、不安装、不插入 host、记录 startupError。
- **安装 / 回滚 5/5**：`node --test tests/installer.test.js`（假游戏根，约 60 秒）— 全新安装、升级形态、共存外科卸载、拒绝路径、cmd 包装。

## 4. 实机记录（2026-12-28）与已知风险

实机环境：游戏窗口 1600×900（stage 1920×1080，`showall` 缩放 0.8333），UI22 战斗中。

**已验证**：
- 0.3.0 安装器真实执行成功；诊断 `installed/bound/runtimeError` 正常；悬停后 `hovered:"hand2"`、`lastCaptureMs:41.8`。
- 0.3.0 的裁剪错位原因：`stage.transform = {a:0.8333,d:0.8333}`，`drawToCanvas(1920,1080)` 内容只占左上 1600×900。0.3.1 起按显示尺寸快照并按 transform 映射；与真实窗口截图做偏移搜索，最佳匹配恰为截图中的手牌矩形（(763,634)）。
- 0.3.0 的挡点数：战斗中央 MIN/MAX 骰点（屏幕约 519–1046, 270–481）、顶部回合（屏幕 704,6 起）被顶部放大卡盖住；0.3.1 移到左侧 6vw/24vh（屏幕 96–425 × 216–678），避开骰点、回合、左侧图标列与底部状态栏。
- 手牌位图节点实测：卡牌1 @690,724、卡牌2 @907,724、卡牌3 @1124,724（stage），207×292；主动1 @1465,759（屏幕 1221–1393, 632–876），敌方卡牌 @1641,162（屏幕 1367–1540, 135–378），主动2 @1687,1179（屏幕外）；三者 `mouseEventEnabledData` 均为 true。
- 0.3.1/0.3.2 已在真实战斗加载（诊断 `bound:true`、`ui22:true`）；用户反馈“放大后有点糊”。
- **0.3.3 实机：放大件全黑**。排查确认：`stage.transform` 修改有效（2× 快照左上 1600×900 与“普通快照左上 800×450 放大 2 倍”像素一致，meanAbsDiff 3.48），但 `RenderState2D.worldClipRect` 仍为 1600×900，导致 3200×1800 快照只输出 1600×900；裁剪出的 345×487 区域全透明。已在运行中的游戏里 `uninstall()` 停用浮层。
- **0.3.4 修复已在运行中的游戏里直接验证**：临时把 `worldClipRect` 设为 3200×1800 后，2× 快照 alpha 覆盖 0–3196 × 0–1796（完整）；裁剪 346×488 的卡牌 OCR 读出“一般攻击魔法”“造成1.5倍点数的法术伤害。”；截完还原后画面亮度与 OCR 正常（战斗画面无变化）。耗时实测（含回读与抽样）：1× ≈39ms、1.5× ≈71ms、2× ≈145ms（冷）/137ms（热）。

**已由用户实机确认（2026-12-28 15:28，“目前没有问题”）**：重启游戏后 0.3.4 加载，战斗中诊断 `bound:true`、`captureScale`≈1.995、`captureError`/`runtimeError` 为空、`lastCaptureMs` 45.3ms；悬停整卡放大清晰、无黑块、无遮挡问题。

**仍待复核（可选）**：
2. **性能**：2× 快照约 140ms 量级，悬停可能有一次可感知的停顿；可设 `captureScale: 1.5` 或 `1` 折中。
3. **主动牌 / 敌方卡牌**：新绑定槽位的实机 hover、裁剪对齐、冷却徽章、敌方遮罩拦截需逐张确认。
4. **多分辨率/黑边**：默认位置用 vw/vh 百分比；非 16:9 时 `stage.transform` 的偏移已纳入映射，未实机验证。
5. **遮罩判定**：仍依赖 `visible===false` 与名称/描述可读，未在实机遇到诅咒/千目遮罩验证。
6. **范围**：只支持 UI22 的 6 张卡牌；其他界面、图鉴、牌组浏览、原生状态提示不改。
7. **安装 / 回滚**：安装器真实执行过一次成功；0.3.1–0.3.4 是直接替换已安装脚本并同步 rollback 状态哈希（未走完整 install.ps1 升级流程）；卸载真实路径尚未执行。

## 5. 安装与回滚

[release](release) 是可单独复制的发行目录，不依赖 src / preview / research。当前版本 0.3.4，脚本大小 37,279 字节，SHA-256 以 [release/release-info.json](release/release-info.json) 为准。

- `release/install.cmd` / `release/uninstall.cmd`：Windows 双击入口，经系统自带 Windows PowerShell 5.1 调同目录脚本。
- `release/install.ps1` / `release/uninstall.ps1`：纯 ASCII，支持 `-GameRoot` 或环境变量 `WITCH_READABILITY_GAME_ROOT`，默认指向 `D:/steam/steamapps/common/魔女黏糊笔记`。
- 安装器先核对目标根、`mod.txt`、`mod/`、`asset/image/UI/`、发行脚本哈希；检查目标进程不在运行；备份原 `mod.txt` 原字节到 `mod/WitchReadability/.rollback/`；只移除本 Mod 自己的旧行并在首行插入 `WitchReadability:on`；写脚本后核对哈希。
- 卸载器校验自己的 `script.js` 哈希；若未被其他工具改过，按快照恢复 `mod.txt` 原字节并移除自己管理的目录；期间其他工具改过 `mod.txt` 时逐行只删自己的条目；不碰其他 Mod。`FOREIGN_SCRIPT` 时保留现场不动。
- 升级已安装的旧版：先 `uninstall.cmd` 回滚，再 `install.cmd`（安装器遇到已有 rollback 状态且哈希不同会拒绝，要求先回滚）。
- 回滚备份：`D:/360/mod-install-backups/20261228-witchreadability-030/` 存有 0.3.0–0.3.2 的已装脚本副本。

## 6. 下一步：0.3.4 实机复核

1. 进入战斗后悬停任意手牌：确认放大件显示**清晰的整卡**（不再是黑块或糊图），记录 `captureScale` / `lastCaptureMs`。
2. 观察悬停/移开时屏幕有无缩放闪烁或点击错位（临时修改 `stage.transform` 与 `worldClipRect` 的唯一风险；已同步还原，若出现异常立即回滚并报告）。
3. 按 [docs/实机验收清单.md](docs/实机验收清单.md) 逐张测 6 张牌（三手牌、主动1/2、敌方卡牌）的悬停放大、移开、点击/拖牌不受影响、切换/抽牌无残留、遮罩期间不显示。
4. 若性能不理想，用 `captureScale` 调低再评估。

## 7. 目录与审阅入口

- `src/witch-readability.js`（v0.3.4）：UMD；`SLOTS`（6 槽位）绑定；`readSlot`/`scan`/`viewSignature`；`cardRect`/`snapshotPlan`/`alphaContentBounds`/`captureFactor`/`captureSlot`/`canvasCssScale`；`CSS`/`createZoomLayer`/`normalizeOptions`；`install`（绑定、refresh、render、诊断、卸载）；`decodeTexture`/`createNativeArt` 仅保留给离线工具。
- `release/script.js` 与 `src/witch-readability.js` 字节相同；`release/release-info.json` 记录版本、SHA-256、大小、入口。
- `preview/preview.html` + `preview/preview.js`：离线交互预览（真实战斗截图 + mock Laya stage；热点含三张手牌、主动1、敌方卡牌；主动2 在该帧屏幕外）。
- `tests/`：`readability.test.js`、`browser-smoke.html`、`auto-smoke.html`、`auto-error-smoke.html`、`installer.test.js`。
- `tools/build-preview.cjs`：旧的离线原生美术解码/复制工具；只读游戏文件，不写游戏。
- 本地运行浏览器测试示例（Windows）：`msedge --headless=new --disable-gpu --virtual-time-budget=5000 --dump-dom file:///D:/360/witch-readability/tests/browser-smoke.html`，输出中的 `RESULT n/n OK` 即结果。

历史：0.2.0 的文字气泡原型已被整卡放大替代；0.3.0 的顶部居中 2.15× 整卡放大在 0.3.1 改为左侧安全区 1.9×；0.3.2 扩展到主动牌与敌方卡牌；0.3.3 引入 2× 超采样（因 worldClipRect 裁剪导致放大件全黑）；0.3.4 修复裁剪并加空快照回退。
