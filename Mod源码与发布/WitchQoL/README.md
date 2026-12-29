# WitchQoL · 时光手札 v0.3.0

《魔女黏糊笔记》的非官方本地体验模组。保留原生画风与原生存取档流程；**不联网，不修改原版脚本、素材或存档内容。**

> **v0.2.3 的首要变化：消除原生保存完成后的同步重校验卡顿。** 备份校验结果按文件系统签名缓存，热路径不再对全部历史备份重复做 SHA-256；手动刷新与恢复前仍强制全量校验。不改动游戏时钟、定时器或存档内容。

> **v0.2.2 起的变化：撤回未获实测支持的加速档位。** 不再提供 1.5× / 2× / 3×，不接管游戏时钟或定时器，不再以“让每回合更快”为卖点。手札是次要的、可关闭的**实验性保护功能**，不是本模组的价值前提。

## 创意工坊发布

- 条目：**WitchQoL — 时光手札：原生存档自动留存 · 真实缩略图 · 一键读档**（Steam 创意工坊 appid 3265880，公开）
- 链接：https://steamcommunity.com/sharedfiles/filedetails/?id=3864989505
- 发布内容：`D:\360\steam-workshop-upload\qol-content`（script.js 135,301 字节 / SHA-256 dcf14654…；ScriptNameFlag_WitchQoL；README.md）。
- 预览图（1280×720，游戏原生 UI 拼贴风，v0.3.0 新制）：`steam-workshop-upload\previews_qol\01_hero.jpg`（主视觉）、`02_features.jpg`（功能一览）、`03_restore.jpg`（读档流程与注意）、`04_usage.jpg`（安装与边界）；生成脚本 `steam-workshop-upload\make_qol_images.py`。
- 上传状态：`steam-workshop-upload\item-state-qol.json`；标题与说明：`qol-title.txt` / `qol-description.txt`。
- 云存档：Steam 云只同步游戏原生 `savedata/*.gcdata`（remotecache.vdf 仅含 life.gcdata / gamedata1.gcdata）；手札快照在游戏目录 `witchqol/backups`，不同步云。

## v0.3.0：缩略图、自定义上限、命名留存、一键读档、删除快照

- **真实截图缩略图**：自动（原生进度 / 槽位）与手动快照在保存时用 `Laya.stage.drawToCanvas(...)` 渲染整个 stage 到离屏画布（游戏 WebGL canvas 直接 `toDataURL` 是空白/黑图，实测不可用），缩到 320 宽 JPEG（质量 0.6）写入 `native-preview.txt`，并沿用 `preview:true` + `previewSha256` 的封存校验；写失败不影响快照本体。黑屏/空白帧（采样最大亮度 < 6）不生成缩略图，回退到游戏原生 `screenshotImg`（槽位）或文字占位。
- **自定义自动页上限**：`autoKeep` 可为 1–100 的任意整数（`sanitizeSettings` 与 `setAutoKeep` 同时放宽；非整数向下取整，越界拒绝）；设置里 5/10/20 预设保留，新增数字输入 + 「应用」立即轮转。两个桶（native-slot / automatic）仍各自独立计数；手动与恢复前快照不参与轮转。
- **自定义命名留存**：`runtime.backupNow(label)`（UI 里「名字（可留空）」输入框 + 「立即留存」）；名字清洗为单行 ≤40 字，写入 `manifest.details.label`；列表/详情显示为「手动留存 · 名字」。留空与旧行为一致。
- **一键读档直达该时刻**：详情里的「立即读档」直接 `confirmRestore(id)`（不再经过确认框）→ 写 `pending-restore.json` → 180ms 后 `location.reload()` → 新启动先做 `pre-restore` 保全再替换文件 → `bootInfo.status === 'restored'` 时设一个 500ms 轮询（独立于 hook ticker，因为安装保存 hook 后原 ticker 会被清掉）等待标题 UI（`GameUI.uiDatas['1']`），找到「继续」按钮（name 含 继续 或子文本归一化后含 继续，向上找 `hasCommand[0]` 的可点击祖先）后调用 `GameCommand.startUICommand(btn, 0, null)` 一次，直接载入该存档时刻；120s 超时或失败会写日志并提示手动点「继续」。只在本次启动确实恢复成功时才自动点。
- **删除快照**：`Core.deleteSnapshot(id, o)`（校验 ID、可删损坏快照、不要求先 inspect；拒绝删除排队恢复的目标 `backupId` 与恢复前保全 `preRestoreId`；删完清缓存）与 `runtime.deleteBackup(id)`（refreshing 列表、消息、日志）。UI：有效快照详情里「删除快照」按钮两次点击确认；损坏条目右上角「删除」同样二次确认。删除只删快照目录，不影响 `savedata` 当前存档；`wq-del-invalid` 点击会 stopPropagation，不改变选中。
- **测试**：新增 `tests/v030.test.js`（Core 标签/删除/挂起保护；runtime 自定义上限/命名/删除/自动继续），并更新旧测试（版本号、autoKeep 7 合法、一键恢复流程）。`node --test tests/core.test.js tests/runtime.test.js tests/native-art.test.js tests/ui.test.js tests/bundle.test.js tests/v021.test.js tests/v030.test.js` → **51/51 通过**。
- **实机验证（2026-12-28，游戏 1.14 / NW.js，本机）**：v0.3.0 构建（安静窗口版 135,301 字节，SHA-256 `dcf14654b8bc1360f1e86ee097b295def49d3f19312daf805ed7c3127ce919a7`；初版 134,546 字节 `91931a475ca96e4d61ea39959433ee50e0c471d4bb765b7ea284a216a45f5f03`）装入 `mod\WitchQoL\script.js` 并重载；手动留存「测试标签」生成 320×180 真实标题画面 JPEG（12,307 字符 data URL，非黑）；手札显示标签、缩略图、命名输入、上限输入（应用 12 → 立即轮转、预设 10 还原）、「立即读档」「删除快照」按钮；用该快照执行一次 confirmRestore → 启动恢复 42ms → 约 4.4s 后自动点标题「继续」，日志出现「恢复完成后自动进入（标题「继续」）」，游戏离开标题直接进入存档时刻。测试触发多次重载曾生成 22 份重复 pre-restore 及 1 份测试手动快照，已用 `deleteBackup` 清理（剩 25 份原有/正常快照）。
- **注意（开发用）**：通过 `D:\360\witch-click\lab\send.py` 发送 `location.reload()` 时，因为 `command.json` 仍在、重载后 WitchClickLab 会再次执行同一命令 → 无限重载循环。发送 reload 后应立刻发送一个无害命令覆盖 `command.json`（或让脚本自身在 `bootInfo.status==='restored'` 时跳过）。游戏内 `confirmRestore` 的 `location.reload()` 不经 lab，不受此影响。

## v0.2.3：保存后热路径优化

- **问题实测（主代理在真实游戏内）**：每次原生保存完成后，WitchQoL 的 `captureNative` 会触发 381–495 ms 的主线程冻结。原因是 `inspectSnapshot` 每次都对全部 24 个备份（每份约 450 KB）重新 hash，一次保存完成至少触发 3 次全量 `listBackups`（`createSnapshot` 内 dedupe、pruneAuto，以及运行时 `refreshBackups`）。
- **缓存**：`src/core.js` 以「每次重新读取并哈希的 manifest 摘要 + 每个备份文件的 size/mtime/ctime/birthtime/inode + 备份目录 stat」为签名缓存校验结果。命中时只做 stat 与 manifest 校验，不再读全部数据文件；首次冷启动、`fullVerify`（恢复/入队恢复、手札手动刷新按钮）、以及修改时间在 100 ms 内的“新鲜”文件一律全量重算 SHA-256，避免同一时间戳刻度内的同尺寸覆盖命中旧签名。
- **减少重复工作**：dedupe 只检查最新的有效自动快照，不再遍历全部历史备份；运行时 `captureNative` 用新建结果与 `pruned` 列表增量更新 `state.backups`，不再为刷新列表再做一次全量校验（`refreshBackups(true)` 仍重建并全量校验）。
- **完整性边界**：缓存默认拦截文件大小、mtime、ctime、inode、目录与 manifest 任意变化（包括同尺寸覆盖；篡改或损坏会被重新全量校验并标为无效）。如果攻击者刻意改写数据文件并把大小与全部时间戳精确还原到旧值，热列表可能信任旧签名；因此**恢复入队、启动时恢复、手动刷新（↻）始终绕过缓存做全量 SHA-256**。这是本机备份保护，不是防恶意篡改的密码学承诺。
- **基准（临时目录夹具，不接触真实存档；Node v24.22.3，24 份 × 450 KB 备份，12 次保存，`tools/bench-snapshots.cjs`，结果在 `diagnostics/bench-before-0.2.2.json` / `diagnostics/bench-after-0.2.3.json`）**：

| 指标 | v0.2.2（旧） | v0.2.3（新） |
|---|---:|---:|
| 冷启动 `listBackups`（首次全量校验） | 75.9 ms | 57.2 ms |
| 热 `listBackups` 平均 / p95 | 65.9 / 95.3 ms | 13.4 / 19.8 ms |
| `createSnapshot('auto', dedupe)` 平均 | 140.4 ms | 29.1 ms |
| 旧热路径（create + refresh list）平均 / p95 | 203.1 / 219.7 ms | 42.2 / 52.2 ms |
| 新运行时实际热路径（create + 增量 state 更新） | — | 约 29.1 ms 平均（p95 31.9 ms） |

  这是本机 Node 环境、临时夹具上的测量，用于说明重复校验已消除；**未在运行中的游戏/NW.js 里重新实测帧冻结**，实机卡顿是否完全消失需由主代理在游戏内验证（预期显著下降，但不可等同于已验收）。

## 为什么撤回加速

在同一局真实战斗中，用原生鼠标点击同一张手牌位置，录屏逐帧并用 OCR 读取手牌栏。只比较“点击出手 → 新回合四张手牌完整出现”的墙钟时间，单位秒；帧间隔约 69–83 ms，读数含约一帧误差。

| 当时档位 | 一次有效记录 | 点击到新手牌完整出现 | 第一条主变化开始的目测区间 |
|---|---|---:|---|
| 原速 1× | `s1-r3` | 约 8.89 s | 约 1.41 s 后 |
| 1.5× | `s15-r7` | 约 10.03 s | 约 1.60–1.68 s 后 |
| 2× | `s2-next` | 约 9.53 s | 约 1.52–1.60 s 后 |
| 3× | `s3-next` | 约 9.52 s（约 8.87 s 首次 OCR 读到新手牌，约 9.52 s 较稳定） | 未观察到可靠提前；3× 记录仅作时序参考，第一条动作边界未单独标注 |

这是单个存档、各档一次的探索性观察，不是同随机种子、同手牌的对照试验，不能外推为所有机器、所有回合的普适性能结论，也不能证明所有加速技术都无效。它只足以否定**本版原先那套档位已经过验证**这个说法：墙钟没有随倍率稳定下降，较高的倍率标签会误导玩家。因此 v0.2.2 删除这些档位及其整套虚拟时钟，不再改变 `Date` / `setTimeout` 等宿主时间；旧配置中的倍率读入后回到 1× 原生节奏并给出无效选项提示。实机记录和诊断脚本不进入发行包。

## v0.2.1 起保留的改动（反馈修复，并非新卖点）

- **入口不默认占住右下操作区。** 默认是贴在右侧中部的小齿轮；点它或 F8 打开手札，Esc 收起。可拖动并记住位置，越界会夹回可见范围；可选完整、小图标、隐藏，隐藏后仍可用 F8。位置写入 `witchqol/settings.json`。
- **确认恢复后自动重载。** 旧版需要退出游戏再启动；v0.2.1 在明确确认后先落盘请求，再自动重载，并把“恢复前保全 → 新启动的原生读取前替换 → 结果记录”连起来。重载失败会保留请求并提示手动退出重启，取消、销毁或请求被替换时不重载。**仍标为实验性，不是已经充分验收的主力功能。**
- **缩略图改为随快照事务保存，并独立保留槽位页。** 原版只有原生槽位保存提供的卡片图会进入快照；进度自动保存不提供该图。新版本在预览写入失败时不虚报 `preview:true`，读取时核对摘要；槽位页不会被频繁的进度自动页挤出保留额。**这不等于截图问题已解决，见下方实测限制。**

### 实机证据与未解决项

- 曾以正式包 v0.2.1 在本机 NW.js / 游戏 v1.14 真实启动：`runtime.log` 记录载入和挂接原生保存回调；手札确实以原生紫色、粉色边框与金色控件渲染；齿轮的拖动位置、隐藏/完整/小图标切换写入设置并重载后仍生效。那次输出包后来因体验方向调整被 v0.2.2 取代，但手札界面与入口修复沿用。
- 真实确认恢复一次：日志从 `已排队恢复快照`、`即将自动重新载入` 到新启动的 `启动前已恢复快照`，恢复了 `gamedata1.gcdata`、`life.gcdata`，并先生成恢复前快照。只证明这条路径能发生；没有完成取消、异常中断和画面内进度逐项验收。
- **v0.3.0 已修复**：v0.2.x 时游戏原生槽位提供的截图在手札里显示为黑/白图（原因未定位）；v0.3.0 改用 `Laya.stage.drawToCanvas(...)` 重新渲染整个 stage 再缩成 320 宽 JPEG 缩略图（直接对游戏 WebGL canvas `toDataURL` 得到的是空白黑图），自动/手动快照都会抓真实画面，写入时带 `previewSha256` 校验；空白过渡帧（采样最大亮度<6）不生成预览，回退到文字占位/游戏原生截图。实机已验证（2026-12-28，手动留存「测试标签」抓到真实标题画面 320×180 非黑）。
- 其他工坊订阅仍没有被本模组改写。其加载异常、作者要求及临时停用测试的描述见开发交接记录，不在安装包内。

## 安装、升级与卸载

系统自带 Windows PowerShell 即可。发行 ZIP 只包含模组脚本、安装/卸载脚本、两个双击入口和本说明；不含任何玩家存档、备份、研究或诊断文件。

1. 先正常退出游戏，解压整个发行包。
2. 双击 **`一键安装.cmd`**，看到动态版本号与“已安装”后关闭窗口。默认游戏目录 `D:\steam\steamapps\common\魔女黏糊笔记`；Steam 装在别处时，把游戏文件夹拖到该 CMD 上，或设置环境变量 `WITCHQOL_GAME_ROOT`。
3. 启动游戏。小齿轮在右侧中部，点它或按 F8。日志位于游戏目录 `witchqol/runtime.log`，载入行应包含 `WitchQoL 已载入` 与 `v0.3.0`。
4. 卸载双击 **`一键卸载.cmd`**；默认保留 `witchqol` 数据。只有明确需要清除数据时才使用卸载脚本的 `-PurgeData`，它会移除模组数据目录，请自行决定是否先保留。

安装器不覆盖原版 `script.js`，只写 `mod/WitchQoL/script.js`、必要的 `mod.txt` 和 `witchqol/install-backups`。它会拒绝在游戏仍运行时写入；会把 WitchQoL 排在第一行，去掉空白行以避免内置加载器跳项，保留其他模组的相对顺序；不会替你安装或修改其他模组的脚本、素材和订阅文件。卸载只移除 WitchQoL 条目和目标，其他条目保留。

## 使用手札与边界

- 默认仅在游戏原生保存成功回调之后留存；被动打开界面或外部直接改文件不会触发自动留存。手动“立即留存”复制当前原生存档文件，不调用游戏保存、不解析或改写存档内容。
- 自动页按普通自动页与原生槽位页分别保留，默认各 10 份，可选 5/10/20 或自定义 1–100（v0.3.0）；手动页、恢复前保全页不参与自动轮换。自动/手动快照现在都带真实截图缩略图（空白过渡帧除外，回退文字占位）。
- “确认 · 重新载入并恢复”会立即重载窗口：**当前尚未保存的游戏内操作会失去**。请先让游戏正常保存当前进度。手札在原生读取前复制目标字节，并保全当时文件；目标快照不含的当前文件不会贸然删除。恢复前快照本身也占磁盘空间，需要时可自行整理。
- 本模组不直接控制战斗规则，也不调整等待；取消或关闭手札的自动备页后仍可正常使用游戏。不要与声称加速且修改时间的其他模组混用来推断本模组效果。

## 开发校验与发布

- 自动回归 **51 / 51 通过**（含 v0.3.0 新增 2 组）（临时目录与测试替身）：Core 快照/校验/恢复，v0.2.3 新增校验缓存冷/热命中、同尺寸篡改/清单篡改检出、`fullVerify` 绕过缓存、剪枝清缓存、dedupe 只匹配有效自动快照，以及运行时增量 `state.backups` 与磁盘全量校验一致；运行时的原生回调、事务缩略图与摘要、两桶保留、延迟重载与取消/异常，DOM 替身下的入口拖动/模式/记忆与破图回退，真实打包脚本的 v0.2.3 集成测试。它们只证明列出的行为，不能替代玩家验收，也不证明视觉缩略图正确。
- 本版删除虚拟时钟模块和旧 `tests/clock.test.js`；运行时与打包产物有直接回归，确认不再提供倍率按钮、旧倍率回到原生 1×、`Date` 与 `setTimeout` 未被替换、`getClock()` 为 `null`。
- 构建命令：`node tools/build.cjs`；测试命令：`node --test tests/core.test.js tests/runtime.test.js tests/native-art.test.js tests/ui.test.js tests/bundle.test.js tests/v021.test.js tests/v030.test.js`；基准命令：`node tools/bench-snapshots.cjs src/core.js after-0.2.3`（旧版基线核心副本在 `diagnostics/bench-core-0.2.2.js`）；随后从项目根运行 `tools/package-release.py` 生成只含成品的目录和 ZIP（自带 SHA-256 清单）。此处 Node/Python 为开发工具，玩家安装不需要它们。
- 最终候选包指纹与摘要见发行包内 `SHA256SUMS` 与交付消息；诊断资料、社区意见、测试截图及任何真实备份都不属于发行物。
