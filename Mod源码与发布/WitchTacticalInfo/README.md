# WitchTacticalInfo 0.1.0 · 骰点速查

> 可选、低干扰的独立战斗速查原型。先比双方已经亮出的骰点，再看牌的颜色 / 类型。只解释关系，不自动出牌、不算伤害、不改规则。

## 选择的痛点与证据

- 公开长评 **#21**（`D:/360/witch-qol/research/reviews_flat.txt` L64–65）把入门规则写成三段：我＞敌、我＜敌、我＝敌，说明新玩家可能需要随时能翻看的拼点速记。此评论是玩家攻略，**不是官方规则表**。
- 公开评论 **#04**（同文件 L13–14）也自述对攻防牌颜色、同点先攻困惑。不过它与 #21 对平点先后有不同口径；本 Mod 把这点作为明确分歧保留，绝不编造一个官方答案。
- **不把已有功能说成缺失。** 原生战斗画面已经展示双方大骰面点数、卡牌图/名称/描述/颜色和类型、血蓝与骰点范围等（见 `D:/360/witch-qol/diagnostics/pacing/` 的实机历史截图 `43-card-selected.png`、`52-attack-500.png`、`54-after-resolution.png`）。未发现能可靠读取原生自定义骰点与意图的公开字段；原型仅补低干扰的关系速查和自填算术，不冒充实时 HUD，也不声称修复了官方确认的 UI 缺陷。
- **不绕过刻意隐藏的信息。** #32 / #33 描述困难挑战里的盲牌/看不见敌方意图（L97–101）；#42 认为信息隐藏不好受但诅咒不强制（L127–128）。这些是规则内挑战，本速查不读牌组/意图/诅咒，不揭开它们。该选择不是声称困难或数值设计有错。

## 玩家怎么用

1. 进入战斗时，左侧出现小按钮 `? 骰点速查`，默认不展开面板；战斗外不显示。
2. 点按钮打开羊皮纸面板；`×`、再点按钮或按 `Esc`（只在面板打开时）可关闭。普通游戏按键透传，不自动接管。
3. 先看静态三档：我更高、对手更高、点数相同。高/低/同点以原生明黄、粉红与灰褐色区分；同点处有虚线框，专门注明玩家口径分歧并要求以游戏实际结算为准。
4. 仅当自己想核对时，在手动试算中填双方**已经亮出**的整数。例如 `4` 对 `2` → `4 > 2：我更高。看上面第 1 条。` 它不自动带入战斗里的数字、不计算伤害、不预测随机或胜率。
5. 缺少一边、空输入、非整数等不猜，不输出关系。清空按钮、关闭面板或退出战斗会清掉手填数字；不落盘、不跨局复用。

### 文案约束

| 关系 | 显示的建议范围（摘自 #21） |
| --- | --- |
| 我 > 敌 | 同色攻击可单方面攻击。 |
| 我 < 敌 | 闪避可无效对手攻击，留意更低点数的条件；异色攻击仍可抢伤害。 |
| 我 = 敌 | 攻击抵消、闪避无法闪避；并明确标注其他玩家称对方先攻的分歧。 |

另有醒目说明：速查是玩家攻略速记、非官方；不能把攻击牌口诀套到护甲等牌；实际以游戏结算为准。完整文案与纯函数在 [`src/rules.js`](src/rules.js)，界面装配在 [`src/guide.js`](src/guide.js)。

## 设计、原生美术与权限边界

- **罩层隔离**：自建 host + open Shadow DOM（能力缺失时退普通 DOM），自有关闭和键盘处理。未接管或修补游戏界面、未做 monkey-patch、未加 Laya 节点、未引入框架/网络资源。样式在 [`src/guide.css`](src/guide.css)，用 [`tools/sync-style.cjs`](tools/sync-style.cjs) 同步到 [`src/style.js`](src/style.js)。
- **美术相合**：[`src/art.js`](src/art.js) 仅只读安装目录下 `asset/font/荆南波波黑-Bold.ttf` 和 `asset/font/Source_Han_Sans.ttf`，检查普通文件、12 MiB 上限与 TrueType 头；仅在内存编码给自建 Shadow DOM 的 `@font-face`。读取失败/缺失静默回退系统字体。未提取、打包或分发原版图片/字体，未执行脚本内的外部资源。暖羊皮纸、墨线歪圆角、粉/黄强调色皆为自写 CSS。
- **独立性**：五个 UMD 源模块由发布脚本内联装配为一块独立 IIFE（私有 CommonJS 局部，不污染宿主加载器导出）；不依赖、不调用、不读写 WitchPace 或 WitchQoL 的任何全局/文件/钩子。
- **游戏状态只读**：仅 `root.GameBattle.state === 2` 这一项属性访问，判断原生战斗活跃；状态变化隐藏并清除试用值。没读取或设置战斗数值、骰子、手牌、目标、意图、诅咒、血蓝、内部方法等。引擎基线字段 `GameBattle.state = 2` 见 [静态分析副本 `diagnostics/original-static-source.js:71042`](diagnostics/original-static-source.js)；仅原版引擎解码副本，不是对自定义拼点规则的实机确认。
- **无副作用面**：发布代码无可写文件 API、localStorage/sessionStorage、网络、随机数、计时改写、自动输入、伤害公式。只调用自建按钮与输入写入自己的 Shadow DOM；`GameBattle` 即使有 setter/异常 getter 也不写入、不重试。运行时仅原生 `setInterval` 每 200ms 轮询这个只读状态及自建 overlays；浏览器原生 `Esc` 仅在面板打开时消费。
- **卸载**：停用/删掉 `WitchTacticalInfo` 条目和文件夹即可，其他 Mod、配置、存档不受影响。运行时 API `window.WitchTacticalInfo.dispose()`：幂等清除自身 root 命名空间与 boot guard、清定时器与自身监听器、删自建 host；不动游戏对象或其他 Mod 哨兵。关闭面板仅清手动草稿，不会卸载 Mod。

## 交付与运行

- **发布代码**：[`release/WitchTacticalInfo/script.js`](release/WitchTacticalInfo/script.js) 是唯一需要交给游戏加载器的文件；兼容运行在游戏 Node/Node-WebKit 上下文，带 CommonJS `require`，执行后保留 `window.WitchTacticalInfo` 只读 API。`getState()` 可查看 phase、字体加载状态、只读错误计数；`toggle()`/`close()`/`tick()`/`dispose()` 也可用于宿主侧调试。
- **校验记录**：[`release/build-info.json`](release/build-info.json) 记录版本、源指纹、字节数、SHA-256；`release/` 不包含诊断大文本、预览 HTML、原生字体或截图。可选审阅归档 `release/WitchTacticalInfo-0.1.0.zip` 只含该 Mod 脚本。
- **安装**：仅将这一脚本放到满足游戏 Mod 加载器约定的独立目录/条目。**本子任务未改游戏安装目录、`mod.txt`、真实存档，也未启动/停止/注入/热改游戏。** 加载器兼容性、窗口层级、实机可用性由主线程真实测试确认；详见 [EVIDENCE.md](EVIDENCE.md)。若使用调试 API `dispose()`，宿主需要自己拿掉脚本入口，本 Mod 不删除自己的文件。

## 可复现检查

环境：本机实际 Node 二进制 `C:/Users/Administrator/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/node/bin/node.exe`，运行版本 v24.22.3。

```powershell
$node = 'C:/Users/Administrator/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/node/bin/node.exe'
& $node tools/sync-style.cjs   # 仅改 CSS 后需要；应无 diff
& $node tools/build.cjs        # 输出独立 UMD 与 build-info.json
& $node --test tests/rules.test.cjs tests/guide.test.cjs tests/integration.test.cjs tests/bundle.test.cjs
```

**最终结果：23 通过 / 0 失败**（规则 5、界面控制器 11、运行时整合 4、打包审计 3）。覆盖规则文字和口径、整数解析、隐藏/显示、开合幂等、Esc 范围、手算/清空、退出战斗清除、只读代理、单定时器释放、缺 document/抛错恢复、原生字体真实读取且零写、fallback、VM 实跑 bundle、源代码禁用面审计及哈希同步。自写 fake-DOM 并非浏览器真实性证明。

**非实机视觉 QA**：用本原型实际代码、原生字体只读解码，在历史只读截图上以本机 Edge 无头渲染 [展开诊断图](diagnostics/preview-open.png) 与 [收起诊断图](diagnostics/preview-closed.png)。初版发现遮住左侧玩家骰点；调整到左列（`left: clamp(106px,10vw,156px)`）并重生成，1600 宽画幅中不再挡住双方主骰面、敌方出牌预览或手牌主要区域，三档、手算结果在 1600×987 截图画幅内可见。这些图不是本模组实机截图，不能证明真实游戏同尺寸或可点击。

## 未验证与下一步

- **未真实游戏验证**：主线程尚未加载本 bundle；实际加载器/挂载生命周期、Shadow DOM/字体在 WebKit 与真实屏幕 DPI 的效果、原生鼠标事件是否被遮盖、点击按钮与输入是否顺利、退出战斗时是否立即释放、停用后原 UI 是否完全复原，都必须真实测试。RNG/伤害、数值、难度、动画速度均不在本模组改变范围。
- **没有实时自动判读**：手动试算输入完全来自玩家；不宣称原生不能看牌的诅咒被解决。若后续要加实时关系标识，应先在受控实机核实实际骰点与出牌字段、时机及遮蔽标记，再做窄接口与对抗测试；不得猜混淆字段。
- **规则建议需真实验证**：#04 与 #21 的平点先后/牌色有分歧，本原型只陈列差异并注非官方，不声称对所有牌型、怪物技能与版本均正确。建议先收集少量真实新手试读、主线程实机截图与日志，再决定是否需要原生侧提示或教程说明。

## 产物导航

- [`src/rules.js`](src/rules.js)：纯规则文案/整数解析/关系计算，UMD。
- [`src/art.js`](src/art.js)：原生字体只读解码，零写。
- [`src/guide.css`](src/guide.css)、[`src/style.js`](src/style.js)：自限样式的源/同步产物。
- [`src/guide.js`](src/guide.js)、[`src/main.js`](src/main.js)：Shadow DOM 控制器与宿主装配/释放入口。
- [`tools/build.cjs`](tools/build.cjs)：私有局部合并、语法校验、生成发布和元数据。
- [`tests/`](tests/)：四组自动测试和最小 fake DOM；[`diagnostics/`](diagnostics/)：公开输入解码/预览/诊断脚本。诊断材料仅用于审阅，不是发布依赖；公开评论、游戏源码或原生字体不随发布包再分发。
