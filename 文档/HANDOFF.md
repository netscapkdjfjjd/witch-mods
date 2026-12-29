# 《魔女黏糊笔记》Mod 项目交接（最终版 · 2026-12-28）

> 给后续接手的人/代理：读这一份即可上手。更详细的过程记录见同目录 `HANDOFF-2026-12-28.md`，更早的调研汇总见 `魔女黏糊笔记Mod项目成果总览.md`（2026-12-27，历史）。
> 游戏：`D:\steam\steamapps\common\魔女黏糊笔记`（Steam appid 3265880，游戏 1.14）；工坊内容：`D:\steam\steamapps\workshop\content\3265880`；工作区：`D:\360`。

---

## 0. 当前线上与本地状态

| 项目 | 线上（Steam 创意工坊） | 本地安装（游戏 `mod\`） | 版本 / 哈希 |
|---|---|---|---|
| **WitchFlow** | 已公开，条目 **3864857466**，2026-12-28 12:47 上传 exp.3 | `mod\WitchFlow\script.js` | **v0.3.0-exp.3**，46,235 B，SHA-256 `5ceb812ce62bfaa57180fb24fae071ce09d5673649e420993996a1bbf6bfb88f` |
| **WitchLoaderGuard v3** | 已公开，条目 **3864863753** | 根 `script.js` 已打补丁 | 根 script.js 9,000,860 B，SHA-256 `5d8ad87f3dd5f8860d4d6a32ec1c9316cabfd163fbefda3c8a9c10c7ce5234d0`；分发 src `ee189d11…` |
| **WitchQoL** | **未发布（用户要求本地验收后再定）** | `mod\WitchQoL\script.js` | **v0.3.0**，135,301 B，SHA-256 `dcf14654b8bc1360f1e86ee097b295def49d3f19312daf805ed7c3127ce919a7`；zip `release/WitchQoL-0.3.0.zip` 50,913 B，`a5b58aa9…` |
| WitchBalance | 另一对话在做 | `mod\WitchBalance\script.js` 15,753 B，`mod.txt` 最后一行 `WitchBalance:on` | **不是本线的产物，不要改/不要覆盖** |
| 工坊第三方 Mod | AllAssets（3394892706，前置）、CardInherit（3422724150）、Surrender（3800869301）、StartingLoadout（3800887403） | 已装（工坊目录加载，不在 mod 目录） | 用 `mod.txt` 顺序控制；`WitchQoL` 必须在 `WitchFlow` 之前 |

`mod.txt` 当前：`WitchQoL:on / WitchFlow:on / WitchClickLab:on / AllAssets:on / CardInherit:on / Surrender:on / StartingLoadout:on / WitchBalance:on`（**WitchClickLab 是仅开发用的 lab 桥，最终收尾时应移除**；WitchBalance 归另一对话）。

**Steam Cloud**：2026-12-28 13:07 已解决（见 §6）。当前 Steam 在运行，云端 `life.gcdata`/`gamedata1.gcdata` 与本地 in sync（ChangeNumber 19，remotecache syncstate=1）。系统代理保持关闭（`ProxyEnable=0`；Steam++ 在跑但代理开启会导致云上传 TLS 失败）。

---

## 1. 环境与常用操作

- Node：`C:\Users\Administrator\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe`
- Python：`C:\Users\Administrator\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe`
- 启动游戏：`Start-Process '<game>\魔女黏糊笔记.exe' -WorkingDirectory '<game>'`；主窗口标题含“mod版本”。
- **重载 Mod**：在游戏里执行 `location.reload()`（经 lab send），等 ~15–25 秒，页面重新 eval 根加载器与 mod（等价重载 Mod）。**只能用页面重载，不能用 `eval(script)` 热改**。
- 实机注入：`python D:\360\witch-click\lab\send.py '@D:\360\witch-click\lab\xxx.js'`。**不要用 PowerShell 内联引号传复杂 JS**（会被吞引号导致 `x is not defined`/SyntaxError）；把 JS 写成文件再 `@文件` 最稳。`lab\gate.log` 是日志，`lab\command.json` 是当前命令。
  - ⚠️ **lab 重载循环陷阱**：发送 `location.reload()` 后，`command.json` 仍保留该命令；页面重载后 WitchClickLab 会再次执行 → 无限重载。发完 reload 后立刻用无害命令覆盖 `command.json`；或让脚本在 `bootInfo.status==='restored'` 时直接 return（恢复类测试用这个套路）。
- 游戏截图：`python D:\360\witch-click\lab\grab_window.py <hwnd> <out.png> 1`（HWND：`(Get-Process -Name '魔女黏糊笔记' | ? MainWindowTitle).MainWindowHandle.ToInt64()`），然后读图。
- Steam UI 自动化：Steam CEF 调试端口 **8080**。
  - `python D:\360\steam-workshop-upload\steam_ui.py '@js文件'` 在主 Steam 窗口执行 JS / 读 `document.body.innerText`（`steam_ui.py` 已支持 `@文件`；`cdp_eval.py` 选 target 不精确，别用）。
  - `python D:\360\steam-workshop-upload\steam_shot.py out.png` 用 CDP `Page.captureScreenshot` 截 Steam 主窗口。
  - Steam 是 SDL_app 自绘窗口，**对话框 DOM 不在主页面里** → 用**真实鼠标点击**：`steam_click.py <窗口内x> <y>`（已 `SetProcessDPIAware`；窗口内坐标 ≈ CDP 截图像素坐标，因为窗口 1281×890 与截图 1:1）。必要时先最小化遮挡的游戏窗口（`ShowWindow(hwnd,6)`）。
  - Steam 启动报 `意外传输错误 0x3000` 时：残留的多开实例导致；`Get-Process steam,steamwebhelper | Stop-Process -Force`，等 5s，再 `Start-Process D:\steam\steam.exe` 一次即可（约 30s 出窗口）。
- 工坊上传：`upload_witchflow.py --item-id <ID> --content <目录> --preview ... --extra-preview ... --title-file ... --description-file ... --visibility public --change-note "..." --state-file ...`。Steam 上传经常 `EResult=2 / Timeout uploading manifest`，**重试通常成功**（见 `steam-workshop-upload\exp*-upload*.log`、`D:\steam\logs\workshop_log.txt`）。
- PowerShell 5 的 `.ps1` 中文要 UTF-8 BOM；`apply_patch` 会丢 BOM，改完要补 `EF BB BF`。
- 所有 shell 内联 Python 引号也易被 PowerShell 吞：需要复杂脚本时**写 .py 文件再运行**。

---

## 2. 加载器修复：WitchLoaderGuard v3（已发布/已安装）

- 根因（游戏 1.14 内置 loader）：直接 `eval(script)` 共享作用域，`AllAssets` 顶层 `for (var i in fileLS)` 覆盖了 loader 执行循环的游标 `i`，外层 `i++` 越界 → AllAssets 之后的 `CardInherit/Surrender/StartingLoadout` 全被静默跳过。
- v3 做法：仅把 loader 执行循环的 `i` 改名 `__witchLoaderIndex_9f3c__`，同步改该循环 5 处 `[i]`（+192 字节，只换 6 处 ASCII token）；eval、共享作用域、解析循环不动（v1 `arguments`、v2 隔离作用域都实机失败过）。
- 安装：订阅只下载；去 `steamapps\workshop\content\3265880\3864863753\` 运行 `install.cmd`（`check.cmd` 只读检查 / `uninstall.cmd` 还原）。会先备份 root script.js；游戏运行中拒绝写；未知布局返回 2 拒绝写。游戏更新覆盖根 script.js 后需重跑。回执在 `D:\360\witch-loader-guard\backups\state-*.json`，引用的备份 `script.20261228-021825311.9032ebdbe8ec.bak` 保留（另两份同 hash 副本已删）。
- 通用性前提：工坊 Mod 必须按规范打包（根 `script.js` + `ScriptNameFlag_<名字>`），loader 才会自动把 `<名字>:on` 加进 mod.txt；已有 `:off` 不会自动启用；`mod.txt` 不能留空行。

---

## 3. WitchFlow（v0.3.0-exp.3，已发布）

源码：`D:\360\witch-flow\src\witch-flow.js`（单文件；`release/WitchFlow/script.js`、`steam-workshop-upload\content\script.js`、安装文件 四处同 hash 5ceb812c…）；测试 `tests/witch-flow.test.js`、`tests/async-save.test.js`（`node --test` 两个文件通过）；zip `WitchFlow-v0.3.0-exp.3.zip` 20,549 B `33831770…`。README/release README/工坊 content README/description.txt 已同步到 exp.3。

**保存引擎（async 默认）**
- 拦截 `saveGlobalData(onFin, null/undefined)`：下一 tick（`setTimeout(0)`）提前回调 `true` 给事件脚本；`globalData != null` 的显式调用完全透传（同步、原返回值）。
- 真实保存严格串行（最多 1 in-flight），失败/重试/errorHold；诊断齐全（见 `getDiagnostics().asyncSave`）。
- **战斗内每回合至多 1 次真实写盘**：仅 `GameBattle.state===2 && playerControlEnabled && inTurnStage===2/undefined` 且该 `battleRound` 未写过的新回合窗口；同回合其它请求只计 suppressedBattle/queued；尾部留到下一回合窗口或战斗结束 flush。`room`/`deal`/`native` 模式保留。
- **战斗外防抖/合并**：`saveDebounceMs=800`、`saveDebounceMaxMs=2600`、`saveMinIntervalMs=1200`；`currentSceneKey()`（`Game.currentScene.id`）变化且有待写 pending 时把 `pendingSince` 归零重排（`armDebounced('scene-change')`），让“点地图保存 + 切入场景保存”尽量合并；诊断 `sceneChanges`。**实机验证待做**。
- 速度：`DEFAULT_SPEED=4`、`speed 1..8`、`localStorage['witchflow.speed']`；可游戏原生**设置界面**（UI 6）「战斗加速」一行右侧的 DOM 按钮选 **关/2×/3×/4×/6×/8×**（`mountFlowUi`/`syncFlowUi` 200ms 轮询，基于 `GameUI.uiDatas['6']` 是否打开与「战斗加速」文字节点的 `localToGlobal` 定位；关掉设置即隐藏）。已实机验证：`wf-settings wf-open`、位置约 (272,421) 223×33、切 3×/4× 立即生效并持久化。
- **waitFrame 加速只作用于 `COMMAND_MAIN_TYPE_CALL_COMMON_EVENT(3)` 与 `FRAGMENT_EVENT(4)`，绝不作用于 `COMMAND_MAIN_TYPE_UI(2)`**（`n>=5` 且战斗中）。原因：主动牌脚本（公共事件 20/31）用 `waitFrame` 与按帧 UI 补间（命令 40013→3013/`gcUICompMoveFrameUpdate`）混排，单独缩 waits 会错位 → 主动牌用完 `_style.alpha≈0` 消失。修复后**用户已实机确认：主动牌冷却显示恢复正常**。
- **退出安全（exp.3）**：`pagehide`/`beforeunload` 如有待写（dirty/timer/seq）则 `startRealSave(eng,'pagehide-flush',true)` 绕过回合与最小间隔立即写；在途时 `beforeunload` 设 `returnValue='正在写入存档…'` 提示等待；`visibilitychange` 隐藏时 `api.flushSave('visibility-hidden')`（遵守约束）；`startRealSave(eng, reason, force)` 的 `force` 不改 `lastBattleSavedRound`；诊断新增 `exitFlushes`。**已安装，待一次实机退出验证**。仍需知悉：异步提前回调意味着极端情况下仍可能丢未落盘进度（尽力而为，不保证断电安全）。
- **未做（已决定不做）**：改存档格式、原生 `.bak→clone→delete` 双写、`FileUtils`/`saveLifeData` 改造（用户 2026-12-28 “那算了吧”）。**未做**：毫秒等待/UI 等待的加速扩展（风险高）。
- **未提交 git**：`witch-flow` 有 git，HEAD 仍是 `2a96604`（v0.2 时期）；status 有 6 个 modified（README×2、script×2、tests×2）+ untracked（v0.3.0-exp.1/exp.3 zip、tools/、tests/async-save-final-run.log）。**未经用户明确要求不要 commit/push**。

---

## 4. WitchQoL（v0.3.0，本地已装，**未发布**）

源码：`D:\360\witch-qol\src\{core.js,runtime.js,ui.js,native-art.js,ui-native.css}`；工具 `tools/build.cjs`（`node tools/build.cjs` → `release/WitchQoL/script.js`，输出 version/fingerprint/sha）、`tools/package-release.py`（zip 打包并校验 7 成员/6 校验和）。测试：`node --test tests/core.test.js tests/runtime.test.js tests/native-art.test.js tests/ui.test.js tests/bundle.test.js tests/v021.test.js tests/v030.test.js` → **51/51 通过**。README 已更新到 v0.3.0（`README hash` 与 release 同步）。

**已有能力（v0.2.x 延续）**：事件驱动快照（只在原生保存成功后 `captureNative`；不轮询）；`autoKeep` 分桶（native-slot / automatic 各一份预算，手动与 pre-restore 不参与）；`requestRestore` 写 `pending-restore.json` → 180ms 后 `location.reload()` → 启动 `Core.applyPendingRestore`（先 `pre-restore` 保全再替换，校验 SHA-256；v1 旧 pending 停用为 `legacy-v0.1-pending*.json`）；缓存校验（INSPECT_CACHE/PREVIEW_CACHE，stat 签名；fullVerify 强制全量）；F8/Esc 手札，可拖动齿轮/完整/隐藏；打包器/安装脚本。

**v0.3.0 新增（均已实现 + 单测 + 实机验证）**
1. **真实缩略图**：`capturePreview()` 用 `Laya.stage.drawToCanvas(w,h,0,0)` → `getCanvas()` → 画到 320 宽离屏 canvas → `toDataURL('image/jpeg',0.6)` → `normalizePreview`（≤700000 字符；直接对 `gcCanvas.toDataURL` 是全黑图，实测不可用）；采样亮度全 <6（空白过渡帧）返回 null。自动快照 `captureNative` 优先 `capturePreview() || previewFromNative(indexInfo)`；手动 `backupNow` 也抓图。存入 `native-preview.txt` + `manifest.details.preview/previewSha256`，失败不阻断快照。实机：「测试标签」手动快照缩略图 320×180 真标题画面（12,307 字符 data URL，非黑）。
2. **自定义自动保留上限 1–100**：`sanitizeSettings`/`setAutoKeep` 放宽（`Math.floor`，越界/非数字拒绝，并提示）；UI 保留 5/10/20（`.wq-keep-num`）+ 数字输入 `.wq-keep-input` + `.wq-keep-apply`（应用立即 `Core.pruneAuto`）；实机 12→自动轮转，点回 10 还原。
3. **命名手动留存**：`backupNow(label)`；`normalizeLabel`（去控制符、压缩空白、≤40）；写 `manifest.details.label`（runtime 传 `meta.details.label`，Core 亦支持 `internal.label`）；UI `.wq-name-input`（占位「名字（可留空）」）+「立即留存」；列表/详情标题显示「手动留存 · 名字」；空名保持原行为与旧消息 `已留存当前原生文件为手动快照`。
4. **一键读档直达**：详情按钮 `.wq-restore` 文案“立即读档”，点击直接 `runtime.confirmRestore(id)`（去掉确认框二次确认步骤）。重载后 `bootInfo.status==='restored'` 时 `armAutoContinue()`：独立的 500ms `autoTimer`（因为安装原生保存 hook 后原 `ticker` 会被清掉，不能靠 ticker）轮询 `findContinueButton()`（`GameUI.uiDatas['1']`，找 name/text 归一化后含“继续”的节点并向上找 `hasCommand[0]` 祖先——实际按钮 name=`继续按钮`、子文本 `·继 续·`，不能按精确文本匹配），找到后 `GameCommand.startUICommand(btn,0,null)` 一次；120s 超时写日志提示手动；`dispose` 清 timer；只在恢复成功的 boot 触发一次。实机：恢复 42ms → 约 4.4s 自动进入，日志 `恢复完成后自动进入（标题「继续」）`，直接进入存档时刻（不再停在标题）。
5. **删除快照**：`Core.deleteSnapshot(id,o)`（ID 校验；不要求 inspect，坏快照可删；若 pending 的 `backupId` 或 `preRestoreId` 命中则 `E_PENDING` 拒绝；删后 `forgetSnapshot` 清缓存）＋ `runtime.deleteBackup(id)`（刷新列表/状态/消息/日志/onChange）。UI：有效快照详情 `.wq-del` 两次点击确认（第一次变“确认删除”）；损坏条目卡片右上 `.wq-del-invalid` 同样二次确认（stopPropagation，不改选中）；`confirmDeleteId` 在选择/刷新/渲染时清理；pending 引用时禁用。实机用 `deleteBackup` 清理了测试产生的 22 份重复 pre-restore + 1 份「测试标签」手动快照（剩 25 份正常）。
6. **恢复后安静窗口**：恢复启动后 15s 内（`restoreQuietUntil = realNow()+15000`；自动点继续成功后再延 8s）`captureNative` 跳过自动记页并记日志 `恢复后安静窗口：跳过自动记页`。原因：游戏点「继续」后自身事件脚本 `Command.customCommand_4006`（经 `startTriggerCommandV2/triggerEvent/requestTriggerEvent`）在 ~0.3s 内发 4 次 saveGlobalData，WitchFlow 合并为 1 次真实写盘，QoL 自动记页会多记 1–2 个 auto 页；安静窗口避免“读档后又多几个存档”。实机验证通过（pre-restore 仍正常生成 1 页）。

**发布状态**：未发工坊。`previews_qol\` 三张图已更新为 v0.3.0 新功能（`01_qol_hero` 用 `qol030-open.png` 新 UI 截图；`03_qol_usage` 更新功能/边界；`02_qol_cache` 保留缓存对比）；发布前可再检查。旧版本 zip 0.2.2/0.2.3 仍在 `release\`（回滚资产）。

**已知注意**：`sanitizeSettings` 版本号仍是 `version:3`（未加新字段）；`normalizePreview` 上限 700000 字符；`previewIntact` 用于 dedupe（latest auto 无预览时带预览的槽位快照不会被吞）；缩略图在“黑屏过渡帧”可能缺失（null → 文字占位/槽位回退），属预期。

---

## 5. 其它工坊 Mod 与游戏知识

工坊已装（工坊目录，不在 mod 目录）：**AllAssets**（3394892706，前置；说明中让手改 `var i→AA_i` 的问题已被 loader-guard v3 解决，不要再改它）、**CardInherit**（3422724150，卡牌局间继承；击败第四层魔神/星环骑士看完剧情后背包里选继承卡并替换初始牌组某张，点空白取消；下次“随便逛逛”新局带它；开局「重置初始牌库」复原）、**Surrender Meow**（3800869301，战斗中开系统设置出现「投降」按钮，点一次变「确认投降」，再点（≥350ms）→ 原生战败结算）、**Witch's Cheat Mode / StartingLoadout**（3800887403，新局准备界面（“随便逛逛”）对角色立绘连点 5 下解锁，再点立绘打开「自选初始卡组」编辑器（点卡槽→卡牌库选→保存这套卡组），开始后弹「开局宝物」选择（每种最多 99 次），存档槽 1 会先存干净存档；「恢复原版」可还原）。**自定义卡牌MOD**（3786257388）不兼容/非规范，用户说无所谓不管。

游戏机制要点：
- **卡牌数据驱动**：模块类型 12 = 卡牌；`GameData.getModuleData(12,id)` / `customModulePresetDatas[12]`；数据在加密的 `asset\json\startup.json`（运行时 `startupJsons` 4080 键，含 `asset/json/ui/data/ui<N>.json` 与 `asset/json/server/ui/sui<N>.json` 等）；卡牌效果是事件命令脚本（`CommandExecute`）；UI 文本/图标在 `asset\image\卡牌\*.png`。引擎硬编码的是结算规则（伤害/命中/冷却/费用/状态等）。
- **UI 命令**：`GameCommand.startUICommand(comp, indexType, input)` 通过 `hasCommand`/`_commondID` 执行页面命令；`hasCommand[0]`=click。节点 `text` 可能是 UIString；文本有时带 `·`/空格（如 `·继 续·`）需归一化匹配。command 16=公共事件（`params[1]` 为 false 则 push 到当前 trigger 的 commandScope，主类型保持 UI），17=waitFrame/waitTime，40013=改 UI 属性（→customCommand_3013，按帧补间经 `gcUICompMoveFrameUpdate`），19=执行脚本，13=变量操作。
- **主动牌**：UI 22 下 `主动1/主动2`（UIBitmap，x≈1568/1790，y≈905/902，部分超 1080 下沿）；条件变量 var37/38 = 冷却、1031/1033/1034 = 显示/冷却数字等；使用脚本 ce20/ce31（先滑下→alpha 0→再 alpha 1 滑回）。
- **原生保存**：`SinglePlayerGame.saveGlobalData` → `saveLifeData`：PC `needBak=true`，`FileUtils.save(lifeDataStr, .bak)` → 成功 `cloneFile(BAK→life)` → `deleteFile(BAK)`（2 写 1 删），每次全量序列化 ~1.7MB JSON + zip/AES；`saveGame(index)` 槽位另外写 `gamedataN.gcdata`。`life.gcdata`/`gamedataN.gcdata` 在 `savedata\`，临时 `.gcdatabak`。**决定：不改格式/流程。**
- 事件自动保存：37 个事件文件含保存命令（33 个含自动保存共 44 条），`ws59` 6 次、`ws42` 3 次等；`ws14024`（新回合）1、`ws14026`（结算）1、`ws14020`（进战斗）等。
- 游戏自带设置（UI 6）原生开关：全屏、显示战败cg、显示详细点数加成、**战斗加速**（var 15006，游戏自己的开关）、关闭装扮、免肝作弊。游戏作者列出的已知无法修的 bug（读档小概率黑屏、数值极小概率不动、选卡文本/图片不对）**未处理**。
- 玩家差评点（玩法/平衡，另一对话负责，**别碰**）：闪避过强/护甲无用/拼点抽象、怪物机制（食人花吞食、尸手永久束缚、集群复活、毒、宝箱怪）、随机性大、4 层内容短、20 层限制、战败 CG 靠社区等。

---

## 6. Steam Cloud 冲突（已解决 2026-12-28 13:07）

- 现象：Steam 库「云状态 无法同步 / Steam 云错误」；`cloud_log.txt`：`savedata/life.gcdata already marked as conflicting`、`Sync conflict`、`Upload failed due to conflicts in build list`。
- 根因：Steam AutoCloud 的 `life.gcdata` 本地/远端冲突（最早 07:44:58 `has local changes but mismatch - creating a conflict`），与游戏无关。
- 修复步骤（已实机执行）：Steam 库点开始游戏 → 弹出**云冲突**对话框（云存档 0:17 vs 本地存档 12:48）→ 选**本地存档** → 继续（“当前在此设备中的文件将会覆盖您在 Steam 云中的存档数据”）。首次上传遇 `HTTP upload ... steamcloud-sgp/hkg.oss-accelerate.aliyuncs.com - failed to issue`（网络）；开着 Steam++ 系统代理时这些域名 TLS 不通（curl 实测 direct 403 OK、proxy 失败）；恢复 `ProxyEnable=0` 后彻底重启 Steam（杀残留并重开一次）→ 启动游戏触发 AutoCloud：`Upload OK life.gcdata` / `Upload OK gamedata1.gcdata` / `Upload complete, result OK` / `File is in sync` / `all sync'd up`，13:07:20 再上传 OK（ChangeNumber 18→19，remotecache syncstate 1）。
- 再遇时：选本地/较新的存档 → 继续即可；「无法同步」多为网络/代理，等网络恢复或重启 Steam 再开游戏。
- Steam 自动化脚本在 `D:\360\steam-workshop-upload\`：`steam_ui.py`（主窗口 CDP eval，`@file` 读 JS）、`steam_shot.py`、`steam_click.py`（窗口内坐标真实点击，DPI aware）、`click_screen.py`、`click_dialog.py`（先 foreground 再相对坐标点）、`find_steam_window.py`、`find_errwin.py`、`enum_children.py`。

---

## 7. 待办 / 未验证 / 清理

**待办（技术线）**
- ⏳ **WitchFlow 实机复核**：① 地图点击 + 切场景合并写盘（看 `WitchFlow.getDiagnostics().asyncSave` 的 `outsideRequests`/`outsideStarted`/`coalesced`/`sceneChanges`）；② exp.3 退出安全（正常退出/重启后看 `exitFlushes` 与 runtime.log / 是否 flush）；③ 战斗加速毫秒等待未扩展（风险高，未做）。
- ✅ 主动牌冷却已由用户实机确认（12-28）。
- ✅ **WitchReadability 0.3.4 实机通过（12-28 15:28 用户确认“目前没有问题”）**：悬停整卡放大（6 槽位：三手牌/主动1/主动2/敌方卡牌）、左侧安全区不挡 MIN/MAX 骰点、2× 超采样清晰、无黑块；已装入 `mod\WitchReadability`（SHA-256 `414fd55542ebbf012c60b55eac9857322698dec2925b84b8c9ce8c587a4c52d3`，37,279 B），回滚用 `D:\360\witch-readability\release\uninstall.cmd`；未发布工坊。
- ⏳ **WitchQoL 0.3.0 发布**：用户未最终验收（之前说先不发布）；若要发需 `upload_witchflow.py` 用 `previews_qol\`（已更新 v0.3.0 图）与说明；工坊目前没有 QoL 条目。
- ⏳ **git**：`witch-flow` 未提交 0.3 变更（等用户明确要求）；`witch-qol` 无 git。
- ⏳ **收尾清理**：`mod.txt` 里的 `WitchClickLab:on` 开发桥（发布/收工前移除；它还在 lab 用）；lab 原始探测文件（约 71 个 probe-*.js、55 个 *.out、45 个 *.png 共 42.7MB、`save-probe2/3-live.json` 各 28MB、`script-v3.candidate.js` 9MB）未归档整理；12:36–12:39 新出现的 `inspect-modules.cjs / find-gamedata.cjs / find-preset.cjs / list-statuses.cjs` 等卡牌数据探测脚本无汇总文档（疑似早先技能/卡牌数据调查未收口）。
- ❌ 已决定不做：存档格式/原生双写优化（用户：“那算了吧”）；玩法/平衡改动（另一对话）。
- ⚠️ 已知游戏 bug 未处理：读档黑屏、数值不动、文本错位。

**早期遗留原型（均未安装、未交付，冻结）**：`witch-pace`（747MB diagnostics；v0.1 未实机验证；release 两处脚本 hash 不一致且无 v0.2.0 zip）、`witch-readability`、`witch-stability`、`witch-tactical-info`、`witch-effects`、`witch-deck-tools`、`witch-mods`（20+ 一次性 inspect/probe 脚本等原始抓取）、`heybox-mod-extensions`（另一项目，git 干净，PR 等外部评审）。`witch-click/HANDOFF.md` 的“按钮响应 Mod”目标从未交付，是否被 WitchFlow 取代待用户确认。

**已清理（2026-12-28）**：`D:\360\%SystemDrive%\`（垃圾目录）、loader-guard/backups 中 2 份重复 9MB 原版副本（保留回执引用的 `script.20261228-021825311…bak`）、`tests\.work` 2 个残留运行目录、`steam-workshop-upload\{_guardtest,_uploadtest,__pycache__,reviews.json,reviews2.json,app-reviews.html,guard-page.html}`；共释放 ~62.6MB。

**保留未动**：`witch-qol\runtime-sandbox`（633MB）、`witch-qol\diagnostics`（555MB 诊断/OCR 依赖）、`witch-pace\diagnostics`（746MB 录屏/ffmpeg）、旧原型目录、含真实玩家存档的诊断目录（`witch-click\diagnostics\guard-real-*`、`witch-pace\diagnostics\player-guard-*` 等，**隐私，绝不发布**）、根 `2026-12-27 21-41-18.mp4`（191MB 玩家录屏）、`steam-compare-3594590-2597460`（无关旧抓取）。

---

## 8. 关键文件速查

- **最终交接**：`D:\360\HANDOFF.md`（本文件）；详细过程 `HANDOFF-2026-12-28.md`；早期总览 `魔女黏糊笔记Mod项目成果总览.md`（历史）。
- WitchFlow：`witch-flow\src\witch-flow.js`、`release\WitchFlow\script.js`、`WitchFlow-v0.3.0-exp.3.zip`、`tests\*.test.js`、`tools\`（exp3/文档脚本）、`README.md`、`release\README.md`。
- WitchQoL：`witch-qol\src\*`、`release\WitchQoL\script.js`、`release\WitchQoL-0.3.0.zip`、`tests\*.test.js`（含 `v030.test.js`）、`tools\`、`README.md`、`HANDOFF.md`（v0.2.2 时点，已加指向本文件的更新语）。
- LoaderGuard：`witch-loader-guard\{install.ps1,src\loader-guard.js,backups\,README.md}`；工坊分发 `steam-workshop-upload\loader-guard-content\`。
- 工坊发布：`steam-workshop-upload\{upload_witchflow.py,item-state.json,item-state-guard.json,content\,loader-guard-content\,previews\,previews_loader\,previews_qol\,title.txt,description.txt,guard-title.txt,guard-description.txt}`。
- 实机调试：`witch-click\lab\{send.py,grab_window.py,gate.log,command.json,result.json,probe-*.js,...}`；源码解码 `witch-click\source-audit\decoded-source-*.js`。
- 游戏目录：`<game>\mod\{WitchQoL,WitchFlow,WitchClickLab,WitchBalance}\`、`<game>\mod.txt`、`<game>\witchqol\{settings.json,runtime.log,backups\}`、`<game>\savedata\{life.gcdata,gamedata1.gcdata}`、`<game>\asset\json\startup.json`（加密 zip）、`<game>\asset\json\server\`。
- 本机安装备份：`D:\360\mod-install-backups\20261228-1109\`（旧 WitchFlow v0.2 / WitchQoL 0.2.2 / mod.txt）、`20261228-witchflow-exp2\`、`20261228-witchqol-023\`。

---

## 9. 经验教训（给接手人）

1. **实测先于假设**：主动牌消失从 `alpha≈1e-47` 与 UI 补间/脚本 wait 错位查出；别把“测试通过”当实机验收。
2. `location.reload()` 经 lab 发送会因 `command.json` 重放造成无限重载——发完 reload 一定要立刻用无害命令覆盖，或脚本里用 boot 状态做幂等守卫。
3. UI 文案节点可能带 `·`/空格、按钮在祖先节点上；匹配要归一化并向上找 `hasCommand[0]`。
4. 截屏：游戏 WebGL `gcCanvas.toDataURL` 全黑，必须走 `Laya.stage.drawToCanvas` 渲染。
5. 异步保存提前 ack 的副作用：读档后游戏自带保存会被 QoL 记成新页（已用安静窗口修）；退出安全已加 best-effort flush。
6. Steam 上传/云同步失败多为网络/超时/代理；`EResult=2` 重试；云冲突需在 Steam 云冲突窗选本地存档并继续（DOM 不在页面里，需真实鼠标点击）。
7. PowerShell 引号会吃内联 JS/Python：一律写文件运行。Steam 窗口 DPI：点击脚本先 `SetProcessDPIAware()`。
8. 玩法/平衡由另一对话（`witch-balance` / WitchBalance）负责，不要改其文件或 mod.txt 的 WitchBalance 行。
