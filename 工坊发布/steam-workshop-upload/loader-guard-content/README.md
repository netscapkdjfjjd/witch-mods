# WitchLoaderGuard v3 — 通用 Mod 加载修复补丁

修复《魔女黏糊笔记》1.14 内置 mod loader 的变量冲突：`AllAssets` 顶层的 `for (var i in fileLS)` 会覆盖 loader 自己的执行循环游标 `i`，导致排在 `AllAssets` 之后的 `CardInherit`、`Surrender`、`StartingLoadout` 等 mod 根本不执行。

> **这不是普通 Mod。** 订阅本项目只是下载补丁文件，游戏不会自动执行它。请按下面步骤退出游戏后手动运行一次安装器；安装成功后，其它按规范打包的工坊 Mod 才会正常自动加载。

## 修了什么

- 只改 `script.js` 中 URL 编码 loader 的**执行循环**：
  - `for(var i=0;i<modList.length;i++){` → `for(var __witchLoaderIndex_9f3c__=0;__witchLoaderIndex_9f3c__<modList.length;__witchLoaderIndex_9f3c__++){`
  - 同步改名该循环内 5 处 `[i]`（含 catch 告警）。
- 前面的解析循环、workshop 扫描循环、直接 `eval(script)` 与共享作用域全部保持原样。
- mod 顶层 `var` / `function` 仍像原版一样在 loader 作用域共享——`CardInherit` 依赖的 `Apply / stack / print_cnt / JSON_print_0` 等跨 mod 全局导出不会丢失；严格模式语义不变。

## 适用版本

- 仅识别本机游戏 1.14 的已知编码布局：
  - 原始根 `script.js`：9,000,668 字节，SHA-256 `9032ebdbe8ec0d7e32649d35cff6e8fe84c146978af92b8adc12c534ec438285`
  - 修补后：9,000,860 字节（+192），SHA-256 `5d8ad87f3dd5f8860d4d6a32ec1c9316cabfd163fbefda3c8a9c10c7ce5234d0`
- 只替换 6 处 ASCII token，其余字节逐字节保持。
- 游戏更新或布局未知时，`-Check` / 安装 / 卸载会返回 2 并拒绝写入。

## 使用方法（先退出游戏）

1. 在创意工坊页面点“订阅”本项目。订阅只用于下载；它不会自动启用。
2. 打开 Steam 库，右键《魔女黏糊笔记》→ 管理 → 浏览本地文件。回到 `steamapps` 目录，再进入：
   `workshop\content\3265880\<本创意工坊条目 ID>\`
3. 可选：先双击 `check.cmd` 查看当前 `script.js` 状态（只读，不写文件）。
4. 确认游戏已退出，双击 **`install.cmd`**。
   - 脚本会自动定位游戏目录：`WITCH_GAME_DIR` 环境变量 → 相对工坊目录路径 → Steam 注册表路径 → 常见路径。
   - 若仍找不到，可用 PowerShell 手动指定：
     `powershell -NoProfile -ExecutionPolicy Bypass -File .\install.ps1 -GameDir "D:\steam\steamapps\common\魔女黏糊笔记"`
   - 安装器会把原始 `script.js` 逐字节备份到 `%USERPROFILE%\WitchLoaderGuard\backups\`，并写入安装回执；原子替换后会再次核对 SHA-256 和 loader 状态。
5. 重启游戏。安装器不会修改 `mod.txt`、任何 mod 源码、存档或其他游戏文件。

## 安装后会发生什么

只要工坊 mod 按本游戏规范包含 `script.js` + `ScriptNameFlag_<名字>`，并且已订阅/下载，内置 loader 启动时会自动把 `<名字>:on` 追加进 `mod.txt` 并执行，**不需要手动改 mod 文件**。

需要注意的边界：

- 如果 `mod.txt` 里已经存在 `<名字>:off`，loader 不会自动覆盖它——需要手动改成 `:on` 或删除该行。
- `mod.txt` 不要留空行（内置解析循环有跳项问题）。
- 模组之间的加载顺序仍由 `mod.txt` 顺序决定；依赖前一个模组全局导出的 mod 请保持合理顺序。同时使用 WitchQoL 与 WitchFlow 时，请让 WitchQoL 排在 WitchFlow 之前。
- 如果游戏更新覆盖了根 `script.js`，补丁可能被覆盖；重新运行 `check.cmd`/`install.cmd` 即可确认。
- 本补丁只修 loader 游标被 mod 顶层 `var i` 覆盖的问题；其他 mod 自身错误或其它命名冲突不在修复范围。

## 卸载 / 回滚

退出游戏后双击 **`uninstall.cmd`**：

- 优先按回执 + 校验过的备份逐字节还原原始 `script.js`；
- 备份缺失或当前文件哈希变化时，只精确反向替换 6 处 v3 标记，不覆盖其余字节；
- 备份与回执保留在 `%USERPROFILE%\WitchLoaderGuard\backups\`。

## 文件

- `install.cmd` / `uninstall.cmd` / `check.cmd`：双击入口（备份目录固定为 `%USERPROFILE%\WitchLoaderGuard\backups`）。
- `install.ps1`：安装/卸载/检查/预览脚本，Windows PowerShell 5.1+，自带游戏目录自动定位。
- `src/loader-guard.js`：可读参考实现（不参与运行）。
- `README.md`：本说明。

## 风险与验证

- 会修改游戏根目录 `script.js`；请确认了解备份与回滚方式后再运行。安装器在游戏运行中会拒绝写入。
- 本机实机验证（2026-12-28，1.14）：安装 v3 后标题正常渲染，战斗画面正常，`mod.txt` 中 7 个 mod 全部执行（WitchFlow、WitchQoL、WitchClickLab、AllAssets、CardInherit、Surrender、StartingLoadout）；`JSON_print_0 / Apply / stack / print_cnt` 等跨 mod 全局导出保留。
- 隔离回归测试 5/5 通过，覆盖原始/修补布局识别、安装/幂等/备份还原/失败回滚/未知布局拒绝、真实 AllAssets 污染场景、通用 `for(var i ...)` 与严格模式语义。
- 非官方修复，与游戏作者无关；不包含游戏本体、存档或第三方 Mod。
