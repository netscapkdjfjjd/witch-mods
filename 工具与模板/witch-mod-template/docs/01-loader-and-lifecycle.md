# 01 · 加载机制与生命周期（游戏 1.14，NW.js / GameCreator）

## 1. 原版 loader 做了什么

- 游戏根 `script.js` 内含一段百分号编码（`%2F*mod_start*%2F` … `%2F*mod_end*%2F`）的 mod loader；启动时解码并 `eval`。
- 读游戏根目录 `mod.txt`：每行 `名字:on`（也接受 `|`、`/` 作分隔）。**原版**解析对 BOM、空行、首尾空格很脆弱：带空行时 `splice` 后不回退游标，会跳过紧随其后的一项；没有尾换行时自动追加会粘在上一行上。
- 对每个启用的 Mod：优先找**工坊目录**里带 `ScriptNameFlag_<名字>` 且同目录有 `script.js` 的条目（`../../workshop/content/3265880/<id>/script.js`）；找不到才用 `<游戏>/mod/<名字>/script.js`。
- 发现工坊里有带 flag 但 `mod.txt` 没登记的名字时，自动追加 `<名字>:on`。
- 每个 Mod 脚本被 `eval(script)` 执行。**原版**下所有 loader 变量与 Mod 顶层 `var` 都落在同一个作用域/`window` 上。

## 2. 强烈建议先装 WitchLoaderGuard v3.1

`D:/360/witch-loader-guard/v31/`：
- 整个 loader 收进一个 IIFE，内部状态改成 `__wl_*` 私有变量；Mod 顶层变量不再泄漏到 `window`、也无法再覆盖 loader 状态。
- 保留兼容别名 `fs` / `modList` / `codeLS`（每次 Mod eval 前恢复正确值）。CardInherit、StartingLoadout 等读 `codeLS` 的 Mod 不需要改。
- mod.txt 解析：去 BOM、兼容 `\r\n` / `\r` / `\n`、逐行 trim、跳过空行/纯空白行、按 `|` `/` `:` 拆分并 trim。
- 自动追加带缓冲：无尾换行先补 `\n`，追加 `<名字>:on\n`；已存在（on/off）不重复。
- 跨平台安装器 `v31/install.cjs`（Node ≥ 14）：`--check | --install | --uninstall | --dry-run | --game <dir>`；按 loader 标记结构识别 original / v3 / v3.1；安装前备份、临时文件 + rename、可还原。
- **仍然不能**解决：Mod 之间同名顶层变量互相覆盖、跨 Mod 顺序依赖（WitchQoL→WitchFlow、AllAssets→CardInherit 仍在）。

## 3. 生命周期与写 Mod 的时机

- Mod 脚本在游戏引擎启动早期被 eval。`GameData`、`GameBattleData`、`GameBattle`、`SinglePlayerGame` 等全局通常此时**还不存在**或还没初始化完。
- 常见做法：安装一个 `setInterval(..., 250~500ms)` 重试直到需要的全局出现，装好后 `clearInterval`；同时做好幂等（`__xxxLoaded` / `__xxxWrapped` 标记），避免刷新或重载时重复包装。
- 数据补丁（如改卡牌预设、状态预设）在拿到 `GameData.customModulePresetDatas` 后做；热重载不会重跑，需要刷新游戏。
- 保存流程：事件命令「保存」→ `SinglePlayerGame.saveGlobalData(onFin, null)` → `saveLifeData` 写 `savedata/life.gcdatabak` →（原版）clone 成 `life.gcdata` 并删 bak。`globalData != null` 的显式调用通常直接写盘、不经过普通合并。

## 4. 推荐加载顺序（mod.txt）

1. **WitchLoaderGuard**（不是 Mod，是根 `script.js` 的补丁；先装它）
2. **WitchQoL**（必须在 WitchFlow 之前：让 QoL 的保存完成回调位于内层，否则 WitchFlow 的提前 ack 会被 QoL 当成真实保存完成）
3. **WitchFlow**
4. **WitchReadability**（任意位置）
5. **WitchBalance**（任意位置；它也会包装 addStatus / getHitResult）
6. 其他工坊 Mod（AllAssets → CardInherit 依赖顺序保持它们自己的要求；Surrender/StartingLoadout 按作者说明）

## 5. 排查清单

- 没生效：`mod.txt` 名字拼写/大小写？有没有空行（原版 loader）？是否重启游戏？工坊里是否同时有同名目录优先加载？
- 报错或无反应：先看控制台异常；在游戏内用 `WitchXxx.info()` / `getDiagnostics()`；`mod.txt` 里逐个注释掉定位。
- 改了 Mod 文件后：重启游戏（或 `location.reload()`；如果用调试桥发 reload，注意重载后不要重放旧命令）。
- 回退：删 `mod.txt` 里那行 `名字:on`（或恢复 `mod.txt.before-*.bak`），重启；根 `script.js` 回退用 `install.cjs --uninstall`（需备份）。
