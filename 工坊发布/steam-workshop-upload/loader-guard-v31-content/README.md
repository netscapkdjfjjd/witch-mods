# WitchLoaderGuard v3.1 · 通用 Mod 加载修复补丁（魔女黏糊笔记 1.14）

让其他 Mod 装得上、不打架的加载器补丁。**这不是普通 Mod**：订阅只是下载文件，需要运行一次安装器；装好后不需要再管它。

## 修了什么

- 原版 loader 与 Mod 共用顶层作用域：AllAssets 的 `for (var i ...)` 覆盖加载器循环游标，导致排在它后面的 Mod 被静默跳过 → 整个 loader 收进 IIFE，内部状态改为 `__wl_*` 私有。
- 保留兼容别名 `fs / modList / codeLS`，每次 Mod `eval` 前恢复正确值（CardInherit、StartingLoadout 等不需要改）。
- mod.txt：去 BOM、兼容 CRLF/CR/LF、逐行 trim、跳过空行与纯空白行、按 `|` `/` `:` 拆分并 trim。
- 自动追加 `<名字>:on` 时先补尾换行、带尾换行，已有条目（on/off）不重复。

仍然不解决：Mod 与 Mod 之间同名顶层变量互相覆盖、显式加载顺序依赖（WitchQoL 在 WitchFlow 之前；AllAssets 在 CardInherit 之前）。

## 安装（先退出游戏）

### 有 Node（Windows / macOS / Linux，Node ≥ 14，无第三方依赖）

把本目录解压到任意位置，在终端里：

```
node install.cjs --check   --game "<游戏目录>"   # 只读检查 loader 状态
node install.cjs --install --game "<游戏目录>"   # 安装（自动备份）
node install.cjs --uninstall --game "<游戏目录>" # 恢复安装前备份
node install.cjs --dry-run --install --game "<游戏目录>"
```

不传 `--game` 时会自动尝试常见 Steam 安装路径与 `WITCH_GAME_DIR` 环境变量。安装完成后重启游戏。

### 没有 Node（安卓 / 盖世游戏等）

1. 在文件管理器里找到游戏目录，先把原来的 `script.js` 复制备份。
2. 打开同目录的 `patcher.html`（单文件离线网页，可在浏览器打开）。
3. 点「选择 script.js」选中游戏目录里的 `script.js`，再点「生成补丁版」，下载得到的 `script.js`。
4. 用下载的文件覆盖回游戏目录里的 `script.js`，重启游戏。

网页补丁器与 Node 安装器使用相同的结构识别与替换算法；遇到未知 loader 结构会拒绝生成。还原时用步骤 1 的备份覆盖回去即可。

## 支持范围与回退

- 只识别 1.14 的已知 loader 布局（original / v3 / v3.1）；游戏更新或布局未知时拒绝写入。
- 安装前备份在 `install.cjs` 同目录的 `backups/script.before-v31.bak`；`--uninstall` 校验后恢复。
- 本补丁不修改任何 Mod 文件、素材或存档。
- 非官方作品，与游戏作者无关。
