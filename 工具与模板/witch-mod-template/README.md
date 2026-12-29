# Witch Mod 模板 · 《魔女黏糊笔记》1.14

给想给《魔女黏糊笔记》写客户端 Mod 的人用的最小模板仓库：一个能跑起来的脚本骨架、一键安装器、以及这次做 5 个 Mod 踩过的坑和可复用 API 速查。

## 目录

- `template/script.js`：最小可运行 Mod（演示：包装 `SinglePlayerGame.saveGlobalData` 并计数；带配置合并、调试日志、诊断、卸载还原）。
- `template/config.json`：默认配置（`mod/WitchTemplate/config.json` 为实际读取位置）。
- `template/ScriptNameFlag_WitchTemplate`：工坊/启动器识别用的空标记文件。
- `tools/install.cjs`：跨平台（Node ≥ 14，无依赖）安装器：复制到 `<游戏>/mod/WitchTemplate/` 并把 `WitchTemplate:on` 追加到 `mod.txt`（容错 BOM / CRLF / 空行 / 无尾换行 / 不重复追加）。
- `docs/01-loader-and-lifecycle.md`：加载机制、生命周期、顺序与排查。
- `docs/02-game-api-cheatsheet.md`：实机验证过的游戏对象 / 字段 / 状态 id / 变量表。
- `docs/03-test-and-publish.md`：隔离测试、实机验证、工坊发布清单。

## 5 分钟跑起来

1. 安装 [WitchLoaderGuard v3.1](D:/360/witch-loader-guard/v31/README.md)（修原版 loader 的共享作用域 / mod.txt 解析问题；官方版也可以先跑模板，但强烈建议装）。
2. `node tools/install.cjs --game "D:/steam/steamapps/common/魔女黏糊笔记"`（或手动把 `template/` 复制到 `mod/WitchTemplate/` 并在 `mod.txt` 加一行 `WitchTemplate:on`）。
3. 重启游戏，在控制台/调试桥执行 `WitchTemplate.info()`，应看到 `installed: true`、`hooks.saveGlobalData: true`；然后去保存一次游戏，`counters.hookCalls` 会增加。
4. 改 `template/script.js` 里标了 `// ... your feature goes here ...` 的位置；把 `MOD_ID`、`VERSION`、`root.WitchTemplate` 换成自己的名字，不要与已有 Mod 重名。

## 写 Mod 的三条铁律

1. **整个脚本包在 IIFE 里，顶层变量加自己前缀**。所有 Mod 在同一个函数作用域里 `eval`；跟别人重名就会互相覆盖（曾经有 Mod 的 `for (var i ...)` 直接把加载器的循环游标 i 覆盖了）。
2. **只包装你不拥有的函数时：保留原函数、加标记防重复包装、提供卸载还原**。任何异常都在自己的 `try/catch` 里吃掉，不要让异常冒到游戏事件脚本。
3. **改文件后重启/刷新游戏才生效**；不要在运行中用 eval 热改 Mod 文件。不碰真实存档、不写坏 `mod.txt`、不在未验证字段上硬编码。

## 发布清单（摘要）

- 工坊内容目录：`script.js` + `README.md` + `ScriptNameFlag_<你的Mod名>`（空文件）。
- 标题一句话说明用途；说明用 Steam BBCode（`[h2] [list] [*] [b] [code]`），**UTF-8 字节数 < 8000**；附英文摘要。
- 预览图 1280×720 JPG；第一张是主视觉。游戏原生字体在 `asset/font/`，原生配色、UI 截图做封面最容易被玩家接受。
- 发布前：`node --check`、隔离 Node 单测、实机加载 + 诊断、备份/回退路径。
- 详细步骤、上传 API 与报错处理见 `docs/03-test-and-publish.md`。

## 参考实现（本仓库之外的本机项目）

- `D:/360/witch-flow/`（异步保存 / 战斗加速；Node 测试齐全）
- `D:/360/witch-balance/`（数据驱动数值调整；`tests/cluster-cap.test.js` 是 vm 桩测试范例）
- `D:/360/witch-readability/`（只读 UI 悬停放大；原生节点 id 与 DOM 浮层范例）
- `D:/360/witch-qol/`（存档快照手札；`src/core.js` 为纯 fs 核心，测试 51/51）
- `D:/360/witch-loader-guard/`（loader 补丁与跨平台安装器）
- `D:/360/steam-workshop-upload/`（个人上传脚本、预览图生成器、工坊状态文件）
