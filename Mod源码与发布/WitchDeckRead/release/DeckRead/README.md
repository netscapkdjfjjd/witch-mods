# WitchDeckRead · 牌意速查（独立只读实验原型）

把原生牌面里已经写出的关键词释义整理成一本可搜索的随身笔记。它是给“字太小、想对照牌面怎么写的”玩家的可读性实验，不增加卡牌、遗物、抽牌、牌位或升级，不修改任何数值，也不读取当前牌组、存档、遗物或战斗状态。

> **定位：冻结为可选实验候选，未在真实游戏中安装或验证。** 原生已有牌组、关键词与卡牌图鉴；本工具与其中一部分重叠，尚未证明独立玩家收益。理由与取舍见 `docs/USEFULNESS.md`，版本依据见 `docs/VERSION-AUDIT.md`。

![离线浏览器预览，不是游戏运行截图](preview.png)

## 交付物

- `mod/DeckRead/script.js`：可直接交给游戏既有 Mod 加载器的单文件 UMD。运行时无外部依赖、无文件/网络访问，不依赖 WitchPace 或 WitchQoL。
- `preview.html`：内嵌同一份脚本和目录的离线预览。双击可在桌面浏览器试读，不需要安装进游戏，也不会连接游戏或修改文件。
- `Install-DeckRead.ps1`、`Uninstall-DeckRead.ps1`、`Rollback-DeckRead.ps1`、`DeckRead.Common.ps1`：在用户主动运行时才工作的离线安装/停用/一步回退工具。它们不是 Mod 运行时的一部分。
- `SHA256SUMS.txt` 核对发布脚本；`INSTALLER-SHA256SUMS.txt` 核对四个 PowerShell 文件。

## 目录内容

目录只包含静态原型，不包含游戏本体或任何授权绕过：

- `core`：目录校验、字面搜索、同词牌面列表、选中项规则。
- `open()/dispose()`：在游戏画面上打开/销毁自己的可关闭速查层；`createNativeUI` 仅在既有设置界面出现时添加一个自己的可点击文字入口。
- 内置数据来自工作区既有静态解包快照：1420 条模块记录中 342 条有非空牌面、325 条能取到图标资源名，31 个词有已启用的原生定义。牌名取图标文件名，17 条仅有“卡牌 #目录号”；不是经实机核实的官方译名列表。
- 搜索只匹配你输入的字。列表里的数字是“含该词的牌面条数”，不是强度、稀有度、出现率或推荐。条目保留原生层数、倍率等文字；不推断升级前后差异。

## 安装（仅在你决定试用时）

要求 Windows PowerShell 5.1。以下命令在解压后的 `DeckRead` 文件夹运行；用 `-DryRun` 先查看意图。默认游戏根为 `D:\steam\steamapps\common\魔女黏糊笔记`，其他安装位置用 `-GameRoot` 指定。**游戏必须已正常退出**；脚本会拒绝路径位于目标根下的运行中进程。

```powershell
# 1. 只预演，不写任何文件，不需要关闭游戏
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\Install-DeckRead.ps1 -DryRun

# 2. 退出游戏后正式安装（本次 PowerShell 进程临时使用 Bypass，不改系统执行策略）
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\Install-DeckRead.ps1

# 其他 Steam 库路径；也可以设置环境变量 WITCHDECKREAD_GAME_ROOT
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\Install-DeckRead.ps1 -GameRoot 'E:\Games\魔女黏糊笔记' -DryRun
```

这是离线手工安装，本分支没有对真实游戏运行上述任何写入命令，也没有修改真实 `mod.txt`。不要把安装脚本复制到游戏目录运行。

安装器只操作这三处：

1. `G/mod/DeckRead/script.js`：自己的单文件脚本。
2. `G/mod/.DeckRead-installer/last-operation/`：自己的原始字节备份和清单，仅用于最后一次修改的一步回退。
3. `G/mod.txt`：只保留其他 Mod 的非空行、保持它们原样与顺序；删除本 Mod 的旧行（包括 `off`），在最前写入唯一 `DeckRead:on`。完整匹配 `DeckRead` 或其 `|`、`/`、`:` 后续内容的条目都视作本 Mod 旧条目；`DeckReadOther` 等不同名字保留。为提高兼容性，输出为无 BOM UTF-8、LF，空格空行会清除；原始字节可从备份精确恢复。

不会改写游戏原始根目录 `script.js`、资源、存档或其他 Mod 的脚本。若已经是目标版本且启用记录规范，重复安装不会重写文件；若当前 `mod.txt` 含非法 UTF-8、目录/载荷无效或目标游戏正在运行，则在修改前拒绝。

原生加载器按目录存在与否读取 `DeckRead:on` 的脚本；安装后需要正常重新启动游戏才由游戏自身加载。原生加载器可能在启动时补写缺失/新的工坊启用行，这是游戏行为；因此若游戏自动改写了 `mod.txt`，哈希守卫会拒绝自动回滚而不覆盖新变化。

## 停用与回退

退出游戏后运行：

```powershell
# 预演 / 正式停用（保留回退备份）
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\Uninstall-DeckRead.ps1 -DryRun
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\Uninstall-DeckRead.ps1

# 仅撤销最近一次写入（安装、停用都可）；先预演
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\Rollback-DeckRead.ps1 -DryRun
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\Rollback-DeckRead.ps1

# 停用并清除自己的备份；此后不能再一步回退
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\Uninstall-DeckRead.ps1 -PurgeBackup
```

- **停用**只去掉本 Mod 在 `mod.txt` 的记录并删除 `mod/DeckRead/script.js`，只在自己目录为空时移除目录。其他 Mod 行保留；若去掉后 `mod.txt` 无任何条目则删除它。清理空行与换行格式属于停用后的规范输出；备份保留原字节。重复停用安全，不写不存在的文件。
- **回退**恢复本工具最近一次写入前的 `mod.txt` 和/或本 Mod 脚本原始字节；写入前不存在的文件会删除。仅保留一步、一份备份。若清单未完成、当前 `mod.txt`/本 Mod 脚本哈希不符合上次写入后的记录（如被手工编辑或游戏改写），拒绝并保留现场，不覆盖任何文件。
- `-PurgeBackup` 仅在停用时删除本工具自己的 `G/mod/.DeckRead-installer/`。它不删除其他 Mod 的备份。清除后 `rollbackAvailable=false`。
- 也可以在游戏退出后手工删除 `G/mod/DeckRead/` 并从 `G/mod.txt` 去掉 `DeckRead:on`；需要恢复旧字节时使用自动回退更可靠。
- `-DryRun` 对安装/停用/回退都只读并打印状态，不创建备份或修改目标；`-DryRun` 不做运行进程检查。

## 离线验证与未验证项

开发目录 `D:/360/witch-deck-tools` 提供 `tests/`（核心、界面、原生 UI 适配、独立产物与安装器回归）和 `docs/`（证据报告、收益评估、版本核对）。自动测试仅使用假 DOM/Laya 和自行创建的临时游戏形状目录，不连接真实游戏：

- 已测：目录内容校验与搜索、HTML 转义、键盘隔离/焦点恢复、入口挂载/移除/重挂、产物独立校验、安装/停用/回退/清除备份、保持其他 Mod 条目、拒绝篡改与非法输入。
- **未测/未证明：** 当前真实游戏内加载与本脚本的入口是否出现/可点击、游戏启动后原生 `mod.txt` 是否改写、真实图鉴的排版与功能、实际显示像素/窗口缩放、覆盖层与原生鼠标键盘的交互、Windows 进程枚举在权限差异下能否识别运行中的游戏、真实玩家收益。适配只依据公开引擎 API 与工作区实机截图/既有适配证据编写。

若入口在某个真实界面不出现或遮挡，先正常退出并按上文回退；不要把浏览器预览的效果当作真实游戏已验证。
