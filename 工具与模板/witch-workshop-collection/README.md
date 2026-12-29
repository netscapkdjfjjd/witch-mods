# 《魔女黏糊笔记》1.14 新手 Mod 合集

## 只需两步

1. **订阅「通用 Mod 补丁」（WitchLoaderGuard）后，按它的页面说明手动运行一次安装器**（有 Node 用 `install.cjs`，没有 Node 用离线 `patcher.html`），然后重启游戏。
   它修的是游戏自带的 Mod 加载器；**订阅本身不会让它生效**，必须手动运行一次；装好之后不用再管它。
2. **其他的 Mod 全部只要在创意工坊点「订阅」**，然后重启游戏就生效。
   不用改文件，不用手动编辑 mod.txt，不用记加载顺序。

> 工坊条目：WitchLoaderGuard — Mod 加载修复补丁
> https://steamcommunity.com/sharedfiles/filedetails/?id=3864863753
>（它不是普通 Mod：**订阅后仍须按页面说明手动运行一次安装器并重启**。Windows 用 Node 安装器 `install.cjs`；没有 Node 的安卓 / 盖世游戏可用离线网页补丁器 `D:/360/witch-loader-guard/patcher/patcher.html`：选入游戏目录的 script.js，下载补丁版覆盖回去。）
>
> CG Mod（丧木cg / 瑟瑟cg / 部分战败cg及战损替换）需要前置「底·架」，已一并加入合集。

## 点订阅就能用的 Mod 清单

| 名称 | 工坊链接 | 作用 |
|---|---|---|
| WitchQoL — 时光手札 | https://steamcommunity.com/sharedfiles/filedetails/?id=3864989505 | 原生存档自动留页：真实缩略图、命名、一键读旧档 |
| WitchFlow — 战斗加速与异步保存 | https://steamcommunity.com/sharedfiles/filedetails/?id=3864857466 | 战斗等待缩短（默认 4×，设置里可调）、写盘合并、点牌更跟手 |
| WitchReadability — 战斗卡牌悬停放大 | https://steamcommunity.com/sharedfiles/filedetails/?id=3864949200 | 悬停卡牌放大 1.9× 高清；悬停我方牌时显示敌方最终点数 |
| WitchBalance — 战斗平衡补丁（可选） | https://steamcommunity.com/sharedfiles/filedetails/?id=3864964093 | 护甲 ×1.6、控制 2 回合、中毒/集群封顶等确定性调整 |

> 以上四个点「订阅」即可，启动器会自动把它们加入 mod.txt。

## 安装顺序（照做一遍就行）

- 第一次：退出游戏 → 运行一次 WitchLoaderGuard 的安装器 → 重启游戏。
- 然后订阅上面任意想用的 Mod → 重启游戏 → 标题栏出现「mod版本」即已生效。
- 之后想加/减 Mod：继续点订阅/取消订阅就行，不用再动 WitchLoaderGuard。

## 常见问题

- **订阅了没效果？** 先确认游戏完整重启过；如果还不行，看一眼 `mod.txt` 里有没有对应 `名字:on`（装了通用补丁后，它应该会自动登记）。
- **装了 WitchFlow 后存档怪怪的？** 确认 `mod.txt` 里 WitchQoL 排在 WitchFlow 前面；或临时执行 `WitchFlow.setSaveMode('native')` 恢复原生保存。
- **担心存档安全？** 先备份游戏目录下的 `savedata` 与 `witchqol` 文件夹。WitchQoL 的快照只在本地 `witchqol/backups`，不随 Steam 云同步（原生 savedata 仍然走云）。
- **游戏更新后出错？** 先把 Mod 在 `mod.txt` 里改成 `:off` 或删除，验证原版；再等补丁适配。WitchLoaderGuard 遇到未知版本会拒装而不是硬改。
- **想自己写 Mod？** 模板与文档在 `D:/360/witch-mod-template/`。

## 如何做成工坊合集

1. Steam 客户端 → 社区 → 创意工坊 → 找到《魔女黏糊笔记》→「合集」→「创建合集」。
2. 标题填「《魔女黏糊笔记》新手 Mod 合集」，依次添加 WitchLoaderGuard 与上面四个 Mod。
3. 描述里直接粘贴本文件开头「只需两步」到「安装顺序」；发布后把合集链接放到每个 Mod 页面最上方。