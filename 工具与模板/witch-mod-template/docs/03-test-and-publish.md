# 03 · 测试、实机验证与发布清单

## 1. 静态与隔离测试（不碰真实游戏/存档）

- 语法：`node --check src/script.js`。
- 纯逻辑测试：把 `script.js` 放进 Node `vm`，用 `sandbox.window = fakeRoot` 提供最小桩对象（`GameData`、`GameBattleData.addStatus`、`GameBattle`、`Game` 等），直接跑 hook 行为与计数。范例：`D:/360/witch-balance/tests/cluster-cap.test.js`（集群每场获得上限、层数上限、血量分档、战斗重置）。
- 用临时目录做文件测试；绝不读写真实 `savedata`。
- 对会被改写的全局函数：测试 wrapper 安装、幂等（重复安装不叠加）、uninstall 还原、异常不冒泡。

## 2. 实机验证（游戏 1.14 / NW.js）

- 安装到 `<游戏>/mod/<名字>/script.js`（或在工坊目录放 `script.js` + `ScriptNameFlag_<名字>`），重启游戏。
- 提示栏/控制台或在游戏内运行表达式查看 `WitchXxx.info()` / `getDiagnostics()`；本机有调试桥 `D:/360/witch-click/lab/send.py`（个人工具，不随 Mod 发布）。
- 必须实测的项目：加载成功、钩子挂上且不重复、核心行为发生、错误计数器为 0、卸载后原函数恢复、重载不双层包装。
- 改动 Mod 文件后重启/刷新游戏；用调试桥发 `location.reload()` 时，先清掉队列里的旧命令，避免无限重放。

## 3. 发布到 Steam 创意工坊（appid 3265880）

内容目录：
```
<ModName>-content/
  script.js                 # 实际脚本（与项目源文件字节一致）
  README.md                 # 面向订阅用户的说明（安装、配置、边界）
  ScriptNameFlag_<ModName>  # 空标记文件：启动器据此自动登记 mod.txt
```

- 标题：一句话（用途 + 关键数字），如 `WitchFlow — 战斗加速与异步保存（性能优化）`。
- 说明：Steam BBCode；`[h2]`、`[list][*]`、`[b]`、`[code]`、`[url=...]`。**实测 `SetItemDescription` 的 UTF-8 字节数超过约 8000 会返回 EResult=8（InvalidParam）**；写完用 `Buffer.byteLength(desc,"utf8")` 检查，超了就精简。
- 预览图：1280×720 JPG（质量 ~92）；第一张为主视觉；4 张左右为宜（主视觉 / 核心功能 / 使用或流程 / 安装边界）。用游戏自带字体（`asset/font/站酷快乐体2016修订版.ttf`、`荆南波波黑-Bold.ttf`）与游戏实机截图，转化最好。
- 上传：本机脚本 `D:/360/steam-workshop-upload/upload_witchflow.py`（新条目 `--state-file item-state-<name>.json --visibility public ...`）与 `update_*_workshop.py`（更新已有条目：`StartItemUpdate` → `SetItemTitle/Description/Content/Visibility/Preview`、`AddItemPreviewFile`、`RemoveItemPreview` 替换旧图 → `SubmitItemUpdate`）；需要本机 Steam 已登录在线。
- 常见错误：EResult 3 = NoConnection（Steam 掉线/需重启 Steam 客户端）；EResult 2/超时 = 网络或上传卡住，重试；EResult 8 = 参数非法（多半说明超字节或预览过大）；「Upload finished for workshop item ... : OK」写进 `D:/steam/logs/workshop_log.txt` 才算成功。
- 发布后：状态文件（`item-state-*.json`）记录 publishedFileId / 预览 / 变更说明；把链接写回项目 README。
- 更新旧条目时若要替换全部旧预览：先 `RemoveItemPreview`（从高到低删），再 `SetItemPreview` + `AddItemPreviewFile`，最后提交；否则旧图会残留。

## 4. 版本与回退

- 文件头注释写清 Mod 版本、适用游戏版本、关键行为；`VERSION` 常量与 README/工坊标题同步。
- 每次发布保留分发包（zip）与上一版脚本备份（`archive/`）；升级改配置默认值时注意老用户旧 config 仍会覆盖新默认值，要在 README/说明里写清楚。
- 根 `script.js` 类补丁（如 WitchLoaderGuard）必须有备份与 `--uninstall`；遇到未知 layout 拒绝写入而不是硬改。
