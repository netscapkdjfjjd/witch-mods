# witch-loader-guard v3.1（现行）

> 历史 v3 说明保留在下方。**当前版本为 `v31/loader-v31.js` + `v31/install.cjs`，游戏根 `script.js` 已装入 v3.1。**

## v3.1 做了什么

- **整个 loader 收进一个 IIFE，Mod 仍共享同一个函数作用域**：loader 自身变量全部改名为 `__wl_*`；Mod 的顶层 `var` 不再落到 `window`，也不再能覆盖 loader 状态。`fs / modList / codeLS` 仅作为兼容别名保留（在每次 Mod `eval` 前恢复），`CardInherit`、`StartingLoadout` 等读取 `codeLS` 的 Mod 不需要修改。
- **mod.txt 解析修复**：读取后去 UTF-8 BOM、统一处理 `\r\n` / `\r` / `\n`，每行 `trim()`，跳过空行与纯空白行；不再在 `for` 中 `splice`（原实现会跳过紧邻下一项）；按 `|` / `/` / `:` 拆分并 trim 名称与状态。
- **自动追加修复**：发现未记录的工坊 Mod 时使用缓冲文本追加，确保原文件末尾没有换行时先补 `\n`，追加内容为 `<名字>:on\n`（带尾换行）；已存在（on/off）仍不重复追加；扫描顺序与原版一致。
- **跨平台安装器**：`v31/install.cjs`（Node.js ≥ 14，无第三方依赖，Windows / macOS / Linux；Windows 不再需要 PowerShell）。支持 `--check`、`--install`、`--uninstall`、`--dry-run`、`--game <游戏目录>`；自动备份到 `v31/backups/script.before-v31.bak`，写盘使用临时文件 + rename；`--uninstall` 校验后恢复备份。
- **版本识别**：不再要求精确哈希；按 loader 标记与内容结构识别 original / v3 / v3.1，遇到未知布局拒绝修改（可 `--force` 跳过，不建议）。

## v3.1 实测（2026-12-28，游戏 1.14，9 个 Mod）

- 安装 v3.1 后游戏正常启动：`GameUI.uiDatas` 有标题、战斗 UI；WitchFlow 0.3.0-exp.4（savePath/json 钩子均生效）、WitchQoL、WitchBalance（4 个钩子）、WitchReadability 全部加载。
- 实测 `window.fs / modList / codeLS / script / JSON_print_0 / print_cnt / Apply / stack / arrayStartsWith` 均为 `undefined`（loader 与 Mod 的顶层变量不再泄漏到 window）；跨 Mod 共享仍在 IIFE 作用域内工作（CardInherit 的 `codeLS` 与 AllAssets 导出均正常）。
- 冲突测试：临时加入一个顶层声明 `var fs=null, modList=[], codeLS={}, script='clobber', j=-1, codeName='clobber', workshopPath='clobber', directories=[], two=[]` 的 Mod 并排在最前：它自身运行成功，其余 Mod、UI 与全部钩子仍正常加载。
- `mod.txt` 带 BOM、CRLF、行首空行、含空格/Tab 的纯空白行：所有 Mod 正常加载。
- 自动追加：创建临时工坊 Mod 后，loader 向无尾换行的 mod.txt 正确追加了 `\nWitchAutoProbe:on\n`，并加载了该 Mod；同批测试里该假工坊目录使游戏 UI 初始化异常（移除假目录并还原 mod.txt 后恢复正常，疑似游戏本体也扫描工坊目录，与追加逻辑无关）。
- 安装器自测：对 v3 备份副本 `--install` 得到与游戏当前 `script.js` 完全相同的 SHA-256 (`80e570c2…`)，`--check` 返回 0，`--uninstall` 还原为 v3 原始哈希 (`5d8ad87f…`)。

## v3.1 仍不能解决

- **Mod 与 Mod 之间的共享全局与加载顺序依赖**：所有 Mod 仍在同一个 IIFE 作用域里 `eval`；`AllAssets → CardInherit`、`WitchQoL → WitchFlow` 等真实依赖仍靠顺序保证，任意两个 Mod 的同名顶层变量仍会互相覆盖（只是不再污染 window 或破坏 loader）。
- **平台**：`install.cjs` 需要 Node.js 运行时；如果安卓 / 盖世游戏环境既没有 Node 也没有可执行 JS 的途径，仍需用预补丁的 `script.js` 手动替换（或另行做浏览器补丁页），本次未提供 Android 专用安装器。
- 仍是对游戏根 `script.js` 的二进制级替换；游戏更新导致 loader 标记/模板结构改变时，安装器会拒绝改写，需要重新适配。

---

## 历史：v3 说明（已被 v3.1 取代）

修复《魔女黏糊笔记》1.14 自带 mod loader 的变量冲突：`AllAssets` 顶层的 `for (var i in fileLS)` 会覆盖 loader 自己的执行循环游标 `i`，导致排在 `AllAssets` 后面的 `CardInherit`、`Surrender`、`StartingLoadout` 等 mod 根本不执行。

## v3 做了什么

只改 `script.js` 里 URL 编码 loader 的执行循环本身：

- `for(var i=0;i<modList.length;i++){` → `for(var __witchLoaderIndex_9f3c__=0;__witchLoaderIndex_9f3c__<modList.length;__witchLoaderIndex_9f3c__++){`
- 该循环体内的 5 处 `[i]`（含 catch 块的告警文案）同步改名。
- 前面的解析循环、workshop 扫描循环保持原样；直接 `eval(script)` 与共享作用域保持原样。

因此：

- mod 顶层的 `var` / `function` 仍然像原版一样在 loader 作用域中共享，`CardInherit` 依赖的 `Apply / stack / print_cnt / JSON_print_0` 等跨 mod 全局导出完全保留；
- 严格模式语义不变，没有增加函数包装，也不再引用 `arguments`；
- 单个 mod 的 `var i` / `for(var i in ...)` 不再影响 loader 的执行游标。

对当前游戏版本（原始 `script.js` 9,000,668 字节，SHA-256 `9032ebdbe8ec0d7e32649d35cff6e8fe84c146978af92b8adc12c534ec438285`）：

- 只改 6 处 ASCII token，其余字节逐字节保持；
- 大小 9,000,668 → 9,000,860 字节（+192）；
- 修补后 SHA-256：`5d8ad87f3dd5f8860d4d6a32ec1c9316cabfd163fbefda3c8a9c10c7ce5234d0`；
- 安装前备份在 `backups/script.20261228-021825311.9032ebdbe8ec.bak`（原始字节）。

## v3 的边界（不是框架级修复）

v3 只解决“执行循环游标 i 被覆盖”这一个具体碰撞，没有改变 mod 以顶层 `eval` 注入全局作用域的事实：

- 实测 loader 与 mod 的顶层 `var` 都是 `window` 上的全局属性（`window.fs / modList / codeLS / script / print_cnt / Apply / stack / JSON_print_0` 等都存在）。任何已启用 mod 在顶层声明同名变量（`fs`、`modList`、`codeLS`、`script`、`i`、`j`、`codeName`、`two`、`directories`、`workshopPath` 等）仍会覆盖 loader 或其它 mod 的变量；在 loader 执行阶段覆盖 `fs / modList / codeLS / script` 仍可能让加载中断。
- 不解决 mod 之间的同名全局变量覆盖：独立 mod 的加载顺序仍影响“谁最后写入”。
- 跨 mod 的显式依赖仍然存在，且必须靠加载顺序保证：`CardInherit` 顶层直接读 loader 的 `codeLS`，并依赖 `AllAssets` 导出的 `JSON_print_0 / print_cnt / Apply / stack / startupJsons / JSON_print_*`；`StartingLoadout` 也读 `codeLS`。
- `AllAssets` 本身就用顶层 `var/function` 写 window 全局（`JSON_print_0`、`print_cnt`、`Apply`、`stack`、`arrayStartsWith` 等）；不修改 mod 源码或不替换 loader 执行模型，无法既保留这些导出又消除全局碰撞。

- `mod.txt` 解析仍有隐患：解析循环在 `for` 里 `splice` 空行后没有回退 `i`，空行会让紧随其后的那一项被跳过（该行不会完成 `:`/`|`/`/` 拆分，后续执行循环读 `[1]` 也拿不到 `'on'`）；读取时也未处理 UTF-8 BOM 或行首空白。README 里“不要留空行”只是规避，不是修复。自动追加 `<名字>:on` 的逻辑同样保持原样（末尾可能没有换行，追加顺序由 workshop 目录扫描顺序决定）。
- 安装器只有 Windows PowerShell，且把版本/哈希锁死在这份 1.14 原始脚本（9,000,668 字节）及其 v3 补丁状态上；官方一更新 `script.js` 就会拒装，需要重新核对编码布局。安卓 / 盖世游戏无法运行 PowerShell 安装器，只能手动复刻替换或另行分发预补丁 `script.js` / 跨平台补丁脚本。

要根治，需要替换 loader 的执行模型：loader 自身状态放进 IIFE 私有化；每个 mod 在独立模块作用域中执行（顶层 `var/function` 不落到 window）；通过显式 bridge 提供 `codeLS`、当前 mod 信息以及受控的跨 mod 导出（并兼容 AllAssets→CardInherit、codeLS 这类现有依赖）；再按依赖关系排序。这属于加载框架重写，不是 token 级补丁能覆盖的范围。**v3 应被理解为最小止血补丁（防止 AllAssets 的 `for(var i...)` 打断后续 mod 加载），不是共享作用域问题的完整修复。**（已尝试过基于 Node `vm` 沙箱的 v4 原型，但在真实 Mod 上 `vm.runInContext` 会导致 NW.js 进程直接退出，原型失败，当前根脚本仍为 v3。）

## v1 / v2 失败记录（已废弃）

- **v1** 把 `eval(script)` 包进 `(function(){eval(script)}).apply(this,arguments)`。真实游戏里根脚本是 classic script 顶层，没有 `arguments` 绑定，启动直接弹 `error:mod:WitchFlow:ReferenceError: arguments is not defined`，黑屏。
- **v2** 改成 `typeof arguments === "undefined" ? [] : arguments` 后能执行 mod，但每个 mod 都被放进独立函数作用域，`AllAssets` 的顶层 `var JSON_print_0 / Apply / stack / print_cnt` 不再对后面的 mod 可见，`CardInherit` 的 `loadStartupJson` 初始化中断，游戏黑屏且 `GameUI.uiDatas` 为空。
- 两次失败都已回滚。根因证明“把整个 mod 包进新作用域”不可行，所以 v3 改为只隔离 loader 自己的游标。

## 用法

Windows PowerShell 5.1：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\install.ps1 -Check
powershell -NoProfile -ExecutionPolicy Bypass -File .\install.ps1 -DryRun
powershell -NoProfile -ExecutionPolicy Bypass -File .\install.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File .\install.ps1 -Uninstall
```

可选参数：`-GameDir <路径>`、`-BackupDir <路径>`、`-SkipRunningCheck`。安装/卸载默认检测游戏目录内是否有进程，运行中会拒绝写入。

- 安装前先备份原始 `script.js` 到 `backups/`，并写 `state-<hash>.json` 回执；写盘为原子替换并校验 SHA-256/状态。
- 卸载优先按回执+校验过的备份逐字节还原；备份缺失或当前哈希变化时只精确反向替换 6 处 v3 标记，不覆盖其余字节。
- 只识别本机该版本的编码布局；遇到未知布局（游戏更新、文件已被改动等）`-Check`/安装/卸载返回 2 并拒绝写入。
- 不修改 `mod.txt`、任何 mod 源码、存档或其他游戏文件；不包含游戏本体或第三方 mod。

## 验证

### 隔离测试

`tests/run-tests.js`（Node）：

```powershell
node tests\run-tests.js
```

当前结果 **5/5 通过**，日志 `tests/results/latest.log`：

1. 真实输入只读检查：原始根脚本分类 `original-vulnerable`，loader 循环计数 `loopOriginal=2, loopGuarded=0, refOriginalTail=5`；AllAssets 确实包含 `for(var i in fileLS)`。
2. 参考源码变换：只改最后 1 个执行循环头 + 5 处 `[i]`，前面的解析循环和其余源码不动；双向变换逐字符可逆。
3. 安装器生命周期：真实根脚本副本上 `-Check`/`-DryRun`/安装/幂等/`-Check`/卸载还原备份/二次安装/上游更新覆盖/备份缺失反向替换/安装后本地追加修改/未知布局拒绝，全部符合预期；输出字节与 `guardEncodedLatin` 计算值逐字节相同。所有操作只在 `tests/.work/` 副本上执行。
4. 真实 loader 参考源 + 真实 AllAssets：模拟原版顺序时只执行 `Prelude`，AllAssets 执行后把 `i` 变成 35 并跳过后面 5 个 mod；v3 下按顺序执行全部 7 个 mod 中除 AllAssets 本身外的 6 个探针，无告警，`JSON_print_0`（4 个 JSON 资产键）、`Apply`、`stack`、`print_cnt` 在后续 mod 可见，跨 mod 的自定义全局变量也照常共享，v3 游标最终停在 7。
5. 通用污染与严格模式：`for(var i in ...)` 在原始 loader 下把游标变成 `NaN` 并跳过后续 mod；v3 下全部执行，严格模式 `this===window`、严格模式 `var` 不泄漏的语义保持不变。

### 实机测试（2026-12-28）

已把 v3 装入真实游戏并重启，游戏当前运行中：

- 标题画面正常渲染，左上角显示 `CardInherit加载成功!`；随后进入战斗，回合与卡牌/敌人/HP/MP 界面正常渲染。
- `mod.txt` 中 7 个 mod 全部执行：
  - `WitchFlow` 0.2.0-exp.1、`WitchQoL` 0.2.2、`WitchClickLab`：全局对象存在，WitchFlow 在战斗中计数增长（等待缩短和异步保存均工作）。
  - `AllAssets`：`SteamSDK.safeTest`、`Loader.prototype.onLoaded` 补丁生效；`JSON_print_0` 10 个键、`AssetsNotIncludeJSON_print_0` 20 个键、`Apply`/`stack`/`print_cnt`/`getAllFilesWithWorkshop` 均在（旧版 v1/v2 会缺失）。
  - `CardInherit`：`ClientMain.prototype.loadStartupJson` 已被替换为使用 `json_path` 的版本，`json_path = ../../workshop/content/3265880/3422724150/startup.json`；`startupJsons` 有 4080 个键；`FileUtils.loadJsonFile` 已补丁。
  - `Surrender` 0.3.0：`window.StickyNotesSurrender` 存在，`refresh` 函数与 `setInterval` 计时器（`timer`）运行中；其“投降”按钮按源码注入游戏设置面板（`GameUI.get(6)`），设置面板打开时才创建。
  - `StartingLoadout` 0.3.3：`window.StickyNotesLoadout` 存在，`applyDeck/refresh/open/catalog/valid/grant/status` 均可调用；实测 `status()` 显示 `portraitReady:true`、`enabled:false`（这是它自身的启用开关状态，非加载失败）、草稿为默认 `[1,1,1,2,2,3,3,4,4]`。
- 过程中未出现 mod 加载错误弹窗，`GameUI.uiDatas` 在战斗中正常增长（`1, 21, 22, 2007, 2018, 2026, 2032, 3003, 3005`），WitchQoL 自动备份持续生成。
- 说明：实机运行时日志有 `CardInherit加载成功!`；本次只验证了标题与进入战斗，未逐张卡牌/每个敌方回合做完整回归。

## 文件

- `install.ps1`：安装/卸载/检查/预览，Windows PowerShell 5.1。
- `src/loader-guard.js`：可读参考实现与 `guardEncodedLatin` / `unguardEncodedLatin` / `classifyEncodedRoot`。
- `tests/run-tests.js`：隔离测试（5 项）。
- `tests/results/latest.log`：最近一次测试日志。
- `tests/live-v3-game.png`：v3 实机标题画面截图。
- `tests/live-v3-battle.png`：v3 实机战斗画面截图。
- `backups/`：原始 `script.js` 备份与安装回执（本地，不上传）。

## 已知限制

- 只修 loader 游标被 mod 顶层 `var i` 覆盖的问题；两个 mod 之间其他命名冲突、各自逻辑错误不在修复范围。
- 仅识别当前游戏版本的编码 loader；游戏更新后若布局变化，安装器会拒绝写入，需要重新核对。
- 本工具只做本地文件补丁与备份，不是官方修复；游戏本体与第三方 mod 不随本工具分发。

## 创意工坊发布（v3.1）

- 条目：WitchLoaderGuard v3.1 — 通用 Mod 加载修复补丁（跨平台安装器 + 离线补丁器），公开。
- 链接：https://steamcommunity.com/sharedfiles/filedetails/?id=3864863753
- 工坊内容：`D:\360\steam-workshop-upload\loader-guard-v31-content`（loader-v31.js、install.cjs、patcher.html、README.md）。
- 预览图沿用旧图（previews_loader 3 张）；状态文件 `item-state-guard.json`。
