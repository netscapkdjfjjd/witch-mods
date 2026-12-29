> **更新（2026-12-28）**：本文件为 v0.2.2 时点的交接，已过时。当前版本 v0.2.3（未发布，用户明确暂不发布），正在做 v0.3.0 五项新需求。最新信息见 D:\360\HANDOFF-2026-12-28.md（§5 与 §6）。

# WitchQoL 交接 · 2026-12-27 v0.2.2

## 当前结论（先读这段）

- 项目目录 `D:/360/witch-qol`，不是必须的 git 流程；没有提交或推送。回复用简体中文。原版 `script.js`、素材、订阅工坊文件不由构建改写；游戏运行时不热改模组。真实存档/备份是用户数据，绝不进发行包。
- 用户最初要求修手札入口遮挡、回滚需退出、截图不工作；随后明确纠正优先级：**产品核心是玩家直接感受到的体验，不是备份保险库**。恢复功能降级为次要、可选、明确实验性的保护，不继续堆功能。用户 m00915 同意先对现有倍率做真机验证并撤回没有证据的加速档位；本轮据此交付 v0.2.2。不要再自动回到恢复/事务特性的深挖。
- v0.2.2 最终构建：正式 bundle `release/WitchQoL/script.js` 116420 B，SHA-256 `c3ead17cad9f53ae9e35f7b77bf195b6c10a86052d46683614b857fdfa0761d9`，指纹 `2c8c5bb5c8d2d789`。正式发行 `release/WitchQoL-0.2.2.zip` 41702 B，SHA-256 `c60f849e065212f655ca5e567a9ff487df68b2f87343ea579e3114ff2b43bb63`，包内 `SHA256SUMS.txt` 与实际目录核对7成员/6校验。不要用旧0.2.0/0.2.1包交付；发布目录仅留0.2.2。
- 实机已安装最终包到 `D:/steam/steamapps/common/魔女黏糊笔记/mod/WitchQoL/script.js`，SHA 与最终包一致；该目录只留 script.js，旧诊断 core-v020.bin 已清。原始五条加载顺序已恢复。最后一次真实启动日志 `2026-12-27T10:53:34.288Z`：`WitchQoL 已载入 {"version":"0.2.2","pacing":"native","autoBackup":true,"autoKeep":10,"launcher":"compact"}`，随后挂接原生保存回调成功。UIA 实际打开最终手札：aria-label 含“实验性保护”，有完整/小图标/隐藏、立即留存、自动记页、刷新/关闭，无任何倍率按钮。手札已在启动时打开，随后为保护数据已结束进程；未在最终版再次实际改档或测试自动重载。

## 本轮为什么删掉倍率

- 原 v0.2.1 有 `1×/1.5×/2×/3×`，虚拟钟接管 `Date/new Date/Date.now` 与函数 `setTimeout`，标称战斗动画等待更快。真机战斗逐帧计时显示没有稳定收益：1× 点击→新回合完整手牌约8.89s，1.5×约10.03s，2×约9.53s，3×约9.52s较稳定可读（8.87s首次OCR读到新手牌）。每档一次，手牌/敌人动作不同，仅探索性，不证明所有加速技术无效；足够说明本套档位未经验证，不能继续当卖点。原速1.41s、1.5×1.60–1.68s、2×1.52–1.60s第一条主变化；3×未单独标定。详细方法、有效目录与作废试验在 `diagnostics/pacing/RESULTS.md`，仅诊断。
- `src/runtime.js`: VERSION 0.2.2；删除 createVirtualClock 与所有 clock.install/restore/rate 逻辑；不再改 `Date/setTimeout`。只接受 `setSpeed(1)`，其他 false；消息“保持游戏原生节奏；本版不提供加速档位。”，日志“确认原生节奏”。旧配置倍率无效回退1并警告；真实旧settings保持原样由设置迁移逻辑处理。`SPEEDS=[1]`只作迁移/API枚举，getClock返回null。备份/重载代码未删但冻结为实验辅助，不再加码。
- `src/ui.js` 与 `src/ui-native.css`：移除全部 tempo/倍率 DOM 和 CSS；入口仍可拖/三模式/位置持久；手札标实验性保护。CSS更新后已重跑 `tools/embed-css.cjs` 再 `tools/build.cjs`；最终成品静态确认无 wq-tempo/wq-launch-speed/createVirtualClock/getRate。
- 测试由旧52声称纠正：本轮基线实际51通过1失败（旧bundle断言过时）。删 `tests/clock.test.js`，更新 runtime/ui/v021/bundle 断言到原生节奏；最终 `node --test tests/core.test.js tests/runtime.test.js tests/native-art.test.js tests/ui.test.js tests/bundle.test.js tests/v021.test.js` **44/44通过**（2.7s左右）。Node `C:/Users/Administrator/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/node/bin/node.exe`；Python同根 `dependencies/python/python.exe`。自动测试是替身/临时目录，不等于玩家验收。

## v0.2.1 保留内容与尚未解决

- 入口原反馈“右下挡住原生界面”：后改为右侧中部小齿轮，可拖并持久。真实v0.2.1 UIA/移动已验证三模式、拖动记忆；最终v0.2.2实际UIA打开确认外观标签、控件保留且倍率已消失。默认位置逻辑在src/ui.js launcherPosition，compact靠右中。
- 自动重载：确认后写 pending，180ms真实原生定时后核对请求并 `location.reload()`；取消/销毁/替换不重载；抛错回退手动重启；新启动在原生读取前先保全再恢复。仅实验性，不是充分验收；真机v0.2.1看过日志成功恢复一组gamedata/life，不代表所有异常/取消/画面已验收。不要宣传成主力。
- 截图原反馈“不工作”：原问题含自动保留会把带图槽位页挤掉，以及先写preview:true后写文件。现在Core把预览写staging并核对摘要再决定manifest标记，失败保留可恢复快照并warn；普通自动进度与原生槽位独立轮换。**真实v0.2.1新局原生存档确曾提供截图，快照日志/文件显示preview已封存，但手札该页缩略图实际黑色/空白，仍未解决！** 不能声称截图修好，也不能把截图列为主功能。最终v0.2.2未重新进行新局截图显示测试。相关诊断图在diagnostics，绝不打包。

## 其他工坊Mod（审计，不等于已修好）

- 游戏根 `G`，工坊 `D:/steam/steamapps/workshop/content/3265880`，11订阅。内置加载器（参考 `D:/360/witch-sticky-notes-research/WitchStickyNotes-mod-loader.js`）读mod.txt，空白行会跳项；只自动登记有 `ScriptNameFlag_*` 且有 `script.js` 的目录；eval错误alert阻塞。
- 实际4个脚本订阅：`3394892706` AllAssets（资源重定向、覆盖Loader/ClientMain/FileUtils，声明必须先于CardInherit）；`3422724150` CardInherit（45行脚本+加密startup.json，依赖AllAssets共享变量/全局，硬绑工坊路径，搬到mod/会错；应与AllAssets成对）；`3800869301` 投降 Surrender v0.3.0（设置投降按钮，两次点击>=350ms用Date.now，command52失败流程）；`3800887403` StartingLoadout v0.3.3（五连点头像/开局加载，调用SinglePlayerGame.saveGame和GUI_SaveFileManager.saveFile会触发真实保存/快照，setInterval等待）。后两者源码注释声称应在AllAssets前，实际顺序在后，兼容性仅静态未保证。
- 6个资源包 `3393873045`(CG/立绘)、`3394097807`(拟态卡+JSON补丁)、`3395115474`(死卡)、`3395709871`(立绘)、`3395875840`(丧木CG)、`3399367551`(数卡,有重复丧木)都是 `AllFilesIsInFlag_AllAssetsBy_print_0`，由AllAssets发现，无需/不能当普通脚本登记。`3786257388` 是9.15MB两层混淆GameCreator整包改版，无标准ScriptNameFlag未自动加载，不要强行当普通Mod安装。
- 审计只读，子代未运行工坊脚本。真机探索：全启时曾遇继续旧档黑屏、新局进加载提示久等；隔离仅WitchQoL可正常到开头对话/战斗并记录本轮基准。不能确定归因于哪个Mod或状态/前台节流，未做系统验证。最终v0.2.2全五条到标题且日志正常，不等于其他Mod功能已修复；没有改写它们的文件、也未改订阅。用户“其他mod没正常安装”的诉求尚未完整交付，不可报成已全部修好。
- 结束时 `mod.txt` 已恢复原guard 72B：WitchQoL:on / AllAssets:on / CardInherit:on / Surrender:on / StartingLoadout:on。安装器会把WitchQoL第一并去空白行，保其他相对顺序；卸载跳过空白行保其他项。UTF-8 BOM for ps1 preserve via `[IO.File]::WriteAllText(...,New UTF8Encoding($true))` after edits。安装器提示已改右侧中部并动态版本真实打印v0.2.2。

## 社区证据（子代调研已完成；未投票/发帖/登录）

- Steam app3265880《魔女黏糊笔记》by墨元素。采集时页面273条公开评测，219推荐/54不推荐；非随机、非全体玩家普查，不能把数量当需求票数。未发现明确要求备份/回滚功能的评测，不能把保险库包装成社区刚需。
- 直接反复体验候选：①战斗/界面流畅与等待、可调速度：个别长局或特定卡/战斗卡顿、过场黑屏、教程后或结算卡死报告；有人明确希望速度更快。是具体的直接摩擦，但现有证据是少数自述，普遍性未知，且问题可能源于性能/特定bug而非全局速度，下一步应先复现、量输入延迟/掉帧，不恢复倍率钟。②控制/可靠性与不中断：Softlock/黑屏影响大，需复现；Surrender与CardInherit受推荐，说明玩家想降低战斗阻力或保留构筑，但不应本模组越界改规则。③可读性/引导：信息较隐藏、说明/控制不够顺、卡面或签名可见性诉求；证据更分散，宜做小改动后真机前后对比。性能/偏好评论混合，不能把每条都归为可修bug。
- 工坊安装痛点：Surrender说明依赖底·架/AllAssets需调整顺序重启；CardInherit评论含依赖报错/手改脚本、结算多菜单/继承文字等。资源包评论有订阅无效果、加载器/mod.txt为空等作者/玩家回复，未独立验证。用户自己也经历反复安装失败，说明交付/诊断必须比“加载器问题”负责。
- 来源入口：https://store.steampowered.com/app/3265880/ ，评测 https://steamcommunity.com/app/3265880/reviews/ ，工坊 https://steamcommunity.com/app/3265880/workshop/ ；具体帖需按ID `sharedfiles/filedetails/?id=3800869301`、`3422724150`、`3393873045` 等在Steam社区查。以上来自社区子代报告；若写公开结论应链实际URL并注明样本/时点。外部B站评论稀疏、NGA/Tieba403，无足够其他独立原帖。

## 文件、真机测试保护与恢复状态

- 发行源：`src/`、`tools/build.cjs`、`tools/embed-css.cjs`、`tools/package-release.py`、`installer/*.ps1`+两个cmd、根`README.md`。最终打包从canonical bundle重写stage，加入installer/uninstaller/README/入口/SHA256SUMS，校验每字节与zip。README已诚实写撤回理由、测时表、实验/黑图限制与界面上真实位置。不得把diagnostics/research/runtime-sandbox/savedata或真实备份打入发行。
- 本轮真机：原态guard `diagnostics/pacing-guard-20261227-174323` 仅本地：savedata三文件+settings original v2 speed1 autoBackuptrue autoKeep10；`diagnostics/pacing/mod.txt-guard`原始五条72B。启动正常游戏会写自动保存并产生真实native-progress备份、日志和日志轮换，这是正常运行；我们为测速曾新开局，覆盖了live saves后已从guard精确恢复。**最终结束已停掉所有本项目启动的游戏进程（0），再次恢复guard**：gamedata1 SHA761F4B206C1DBC7BB3D092EF26A4962EE5944743294791B724057015D7326FB2；life SHA62DAF79E5C53ED273FFED2D49DB600E02E0EF4DB1513B1E3D55E8FEEF4500320；steam_autocloud.vdf SHABD5A3E51EC8C18E54D87AC50EC6C68FC7D42C42ACB2AD0C95C2ADC0ED8C4C508。原版script.js未编辑，最终只读hash9032EB...；settings已回guard原始v2 91B。
- 必须保留诚实记录：真实测试生成的手动/自动/恢复前 backups、runtime.log、install-backups仍在真实游戏witchqol目录；旧版轮换触及的旧自动快照不可逆，手动保护165500等仍在。诊断guard目录本身含真实备份，是隐私/用户数据，不提交/不外传/不打包。最终game已停，不自动重启；新启动首次会按原生正常自动保存。
- 下一步建议：先把“撤回无证据倍率、截图显示仍坏、恢复仅实验、其他mod未修复”如实交付用户；若继续产品工作，从社区直接摩擦里选一个高频小场景，先复现和采基线再改，不回到扩大手札/备份功能。

## v0.2.3 追加（save-engine 子代，2026-12-28）

- 版本 0.2.3；正式 bundle `release/WitchQoL/script.js` 122383 B，SHA-256 `04580484a5ff122e262635fb02701b9c57627e7bac7010041030874457a25a9e`，指纹 `5527c47650643ea4`；发行 ZIP `release/WitchQoL-0.2.3.zip` 45086 B，SHA-256 `1a9451154d38c5371c7a7a3f69b784f8e72ca79a2ddba765ece2ff2cc50c41b1`。未写入真实游戏目录，未结束/启动任何进程；安装与实机验证由主代理负责。
- `src/core.js`：新增校验缓存（manifest 每次重读并哈希 + 文件 size/mtime/ctime/birthtime/inode + 目录 stat；100 ms 内的新鲜文件与 `fullVerify` 强制全量 SHA-256），导出 `clearInspectCache/getCacheStats`；`queueRestore/applyPendingRestore` 强制全量校验；dedupe 只需找最新有效自动快照；prune 删除缓存项。
- `src/runtime.js`：`captureNative` 用 `createSnapshot` 结果与 `pruned` 增量更新 `state.backups`，不再重复全量 `listBackups`；`refreshBackups(true)` 仍全量重建（UI 的 ↻ 按钮已改为传 `true`）。
- 基准（临时夹具 24×450 KB，Node v24.22.3）：`listBackups` 热平均 65.9→13.4 ms，`createSnapshot` 平均 140.4→29.1 ms，旧热路径（create+refresh）平均 203.1→42.2 ms；运行时实际热路径约 29.1 ms 平均。脚本 `tools/bench-snapshots.cjs`，结果 `diagnostics/bench-before-0.2.2.json`、`diagnostics/bench-after-0.2.3.json`，旧核心基线 `diagnostics/bench-core-0.2.2.js`。**未在运行中的游戏/NW.js 复测帧冻结。**
- 回归测试 49/49 通过（新增缓存命中/篡改/全量校验/剪枝/dedupe 与运行时增量列表同步断言）。缓存已知限制：刻意伪造并还原全部时间戳与大小可绕过热列表；恢复与手动刷新始终全量校验。
