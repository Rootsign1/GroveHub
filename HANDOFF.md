# 森间（GroveHub）项目交接说明

## 目标与分支

- **目标、输入和预期交付物**：
  - 将个人习惯森林 **「森屿 · GroveDay」**、科学健身记录 **「燃林 · GroveFit」** 与离线纸书阅读器 **「栖页 · GroveRead」** 整合为同一套温润森系美学下的零成本、零构建、零广告三合一跨端 PWA **「森间 · GroveHub」**，适配桌面宽屏、iPad 横屏与 iPhone 单手使用，支持统一 GitHub 私有云同步与离线可用双模实时种树联动。
  - **核心架构与产品落地**（详见 [work/design/design_plan.md](work/design/design_plan.md)、[2026-12-28 工作日志](work/notes/worklog_2026-12-28.md)、[2026-12-27 工作日志](work/notes/worklog_2026-12-27.md) 与 [2026-12-26 工作日志](work/notes/worklog_2026-12-26.md)）：
    1. **统一外壳与同源保活调度（`window.GroveHub`）**：桌面/iPad（`≥768px`）顶部 54px 分段胶囊导航，iPhone（`<768px`）底部磨砂导航栏 + 完整 `safe-area-inset-*` 适配；三大子应用以同源保活 `iframe` 运行零状态丢失；栖页进入正文阅读自动触发 `body.hub-immersive` 隐藏外层导航；内置「今日总览」实时聚合与「统一云同步中心」。
    2. **森屿（`apps/groveday/`，`window.Grove`）**：完整迁入 2.5D 无尽习惯森林（IndexedDB `GroveDayDB` v1 + `localStorage` 回退）、专注计时、祈愿木牌时光漫步、纪念明信片与私有 Gist 同步；新增 `hub-bridge.js` 向 `GroveHub` 暴露 `getTodaySummary`、`previewEntry`、`upsertExternalEntry`、`applySharedSyncConfig`、`triggerCloudSync`、`onTabVisible`，嵌入外壳时跳过重复 SW 注册。
    3. **燃林（`apps/grovefit/`，`window.GroveFit`）**：零示例数据纯净启动，默认基准档案 **`80 kg / 180 cm`**（`weightConfirmed: true`）；内置 **86 个中文标准健身动作**（覆盖胸/背/腿臀/肩/手臂/核心/有氧 HIIT/拉伸恢复 8 大类）与自定义动作 CRUD；透明 **ACSM METs 科学热量模型**（`kcal/min = MET × 3.5 × weightKg / 200`，区分持续有氧与力量有效做功 + 组间维持代谢 `restMet`，支持总消耗/净活动消耗双口径切换与每组固定消耗覆盖）；支持「上次记录」参数回显、月度热力图（点击补录）、近 14 天 SVG 消耗趋势图与近 30 天肌群分布；自动判定运动树种（有氧→苍松 `cardio` / 力量→橡树 `strength` / 混合→红枫 `mixed`）。
    4. **栖页（`apps/groveread/`，`window.GroveRead`）**：零依赖纯 JS ZIP/RFC 1951 Inflate/EPUB 2&3（含 XSS 清洗）/GB18030 TXT/Markdown 解析器、SHA-256 跨设备一致 `bookId`、5 主题与 iPad 双栏对开纸书、4 色划线批注、**书页自由手绘涂画笔记**（`reader-draw.js` + `reader-draw.css`：HiDPI 画布、钢笔/荧光笔/整笔橡皮擦、6 色森系色盘含明暗自适应森墨与自定义取色、RDP 压缩、50 步撤销重做、Apple Pencil 防掌误触与双指翻页/滚动、像素精确 + 语义段落双层重排锚定、可折叠浮动笔盒、抽屉「划线笔记」内 `划线批注 | 手绘涂画` 双胶囊分章管理与跳转、`GroveReadDB` v2 `sketches` + `deletedSketches` 墓碑与 E2EE 私有 Gist 同步）、Markdown 笔记导出（含 `## 手绘涂画` 分章汇总）、20 分钟活跃计时与私有 GitHub 仓库书库（单本 `≤20 MB`，双节点强校验 `private === true`）；统一跳过子应用 `./sw.js` 注册。
    5. **双模严格手动确认种树**：燃林与栖页在森间内通过 `window.parent.GroveHub` 实现**离线可用实时种树**并即时刷新 2.5D 森林与今日总览（燃林幂等维护 `【燃林】` 摘要段落且无损保留森屿手写笔记）；独立访问子应用时无缝回退至协议级私有 Gist（`groveday-forest-sync.json` / `groveday-e2ee-v1`）手动预览写入，绝不后台静默改写。
    6. **统一云同步中心与全站唯一 PWA 缓存**：`grovehub_sync_config_v1` 仅存浏览器 `localStorage`，一次配置即可分发并串行同步 3 份独立 Secret Gist（`groveday-forest-sync.json`、`grovefit-workout-sync.json`、`groveread-library-sync.json`，支持可选 PBKDF2 120,000 + AES-256-GCM 端到端加密）；根目录唯一 `sw.js`（`grovehub-cache-v5`，HTML 3s 超时网络优先 + 静态子资源 SWR）统一缓存全站 **58** 条相对路径静态项并自动清理旧缓存，显式放行一切跨源请求（不拦截 `https://api.github.com`）。
- **当前可编辑源、已验收交付物和验证证据的相对路径**：
  - 根目录 PWA 与工作台入口：`index.html`、`manifest.json`、`sw.js`（`grovehub-cache-v6`，58 条静态项）、`.gitignore`、`AGENTS.md`、`README.md`、`HANDOFF.md`
  - 外壳样式与总线脚本：`src/css/hub.css`、`src/js/hub-bus.js`、`src/js/hub-app.js`
  - 统一品牌图标：`assets/icons/{icon.svg,apple-touch-icon.png,icon-512.png}`
  - Windows 零依赖本地启动脚本：`src/scripts/start-local.ps1`、`src/scripts/start-local.bat`
  - 森屿子应用：`apps/groveday/{index.html,src/css/style.css,src/js/*.js,assets/icons/*}`（10 个模块化脚本，含 `hub-bridge.js`；含归档历史文档）
  - 燃林子应用：`apps/grovefit/{index.html,src/css/fit.css,src/js/*.js}`（9 个模块化脚本）
  - 栖页子应用：`apps/groveread/{index.html,src/css/{style,reader,reader-draw}.css,src/js/*.js,assets/icons/*}`（16 个模块化脚本，含 `reader-draw.js` 与 `hub-bridge.js`）
  - 架构设计蓝图与工作日志：`work/design/design_plan.md`、[work/notes/worklog_2026-12-28.md](work/notes/worklog_2026-12-28.md)、[work/notes/worklog_2026-12-27.md](work/notes/worklog_2026-12-27.md)、[work/notes/worklog_2026-12-26.md](work/notes/worklog_2026-12-26.md)
  - 独立验收报告：[results/verification_summary.md](results/verification_summary.md)
- **仓库、分支与上线状态**：
  - 本地 Git 仓库位于项目根目录（`.git`，主分支 `main`）；远端 `origin` 为统一公开仓库 `https://github.com/Rootsign1/GroveHub.git`（GitHub Pages 线上地址：`https://rootsign1.github.io/GroveHub/`），原独立阅读器远端仓库 `https://github.com/Rootsign1/GroveRead.git` 保持原样未改动。
  - **已上线版本与当前状态**：前序基线（`f9549da` / `c28d88b`）、栖页手绘涂画（`85c1c9c` `v3`）、iPhone 云同步热修复（`7fb7261` `v4`）、iOS 防蓝选与四模式重排（`5b1b2e5` `v5`）及 **2026-12-28 追加的 `v6` 精准重排与强制无脏缓存升级（`sw.js` `install` `cache: 'reload'` 升至 `grovehub-cache-v6`、`hub-app.js` `updateViaCache: 'none'` + 自动刷新提示、同步中心 `· v6` 标识、`reader-draw.js` 跨页拆段 `strictEdge` 防串页与交错折行圈选逐行圆角折行框）** 均已获用户授权提交并推送上线 `origin/main`（GitHub Pages）。
  - **目录整合与后续管理约定**：原独立森屿目录已完整合并至 `apps/groveday/` 并清理归档；**后续所有新个人应用与子模块统一归置在本项目目录（`apps/<subapp>/`）集中管理**，保持统一森系外壳、单 Service Worker 与统一云同步基础设施。
- **同步状态与本机独有材料**：
  - 目录内置 `.gitignore` 严格排除 `BOOK/`、`book/`、`books/`、`*.epub`、`*.pdf`、`*.mobi`、`*.azw3`、`*.txt`、`*.local.json`、`.env*`、`secrets/`，本机个人电子书（位于本地 `BOOK/` 目录）与个人同步凭据均保持未追踪状态，绝不进入代码仓库。

## 执行与协作记录

- **2026-12-28 栖页 iOS 防蓝选与跨端重排锚定升级（`v5`，多角色并行 + Round 4 独立 QA 闭环）**：
  - `draw-engine`：升级 `apps/groveread/src/css/reader-draw.css` 与 `apps/groveread/src/js/reader-draw.js`，根除 iOS Safari 涂画全页蓝选，并实现选区与列宽感知四模式重排锚定（`underline`/`highlight`/`enclosure`/`freehand` + 历史旧笔迹限幅钳制 + 弧长加密探针与软换行邻字校正）。
  - `pwa-docs`：将 `sw.js` 递增至 `grovehub-cache-v5`（58 条静态项），并在 Round 4 全绿后更新全套项目文档、[work/notes/worklog_2026-12-28.md](work/notes/worklog_2026-12-28.md) 与工作台 `HANDBOOK.md` / `PROJECTS.md`。
  - `verifier`（独立只读 QA）：执行 Desktop `1280×800` 双栏 → iPhone `390×844` 单栏真同步重排与 iOS 防蓝选端到端验证；首轮精准捕获整行直线下划线因 RDP 简点 + 软换行末字吸附丢后半句缺陷，交由 `draw-engine` 修复后复验 **38 / 38 PASS**（静态/PWA v5/隐私 15/15 + Chrome CDP E2E 23/23 + 4 张对比截图目视通过）并更新 `results/verification_summary.md`。
- **2026-12-27 栖页「书页手绘涂画」与 iPhone 云同步热修复闭环**：
  - `draw-storage`：实现 `apps/groveread/src/js/{models,storage,sync-gist}.js`（森系 6 色调色板与涂画默认设置、IndexedDB `GroveReadDB` v2 非破坏升级 `sketches` 表与 `by_bookId` 索引、CRUD 与 `deletedSketches` 墓碑合并、向后兼容 `schemaVersion: 1` 的 Gist 双向同步、备份 `replace`/`merge` 及 Markdown `## 手绘涂画` 分章摘要）。
  - `draw-engine`：全新实现 `apps/groveread/src/js/reader-draw.js` 与 `apps/groveread/src/css/reader-draw.css`（单视口 HiDPI 画布、钢笔/离屏合成荧光笔/整笔橡皮擦、明暗自适应 `ink` 与自定义取色、RDP 抽稀、50 步 Undo/Redo、Apple Pencil 防掌误触与双指翻页/滚动、像素精确 + 语义重排双层锚定、可折叠笔盒及 390px 紧凑确认态修复）。
  - `reader-integration`：完成 `apps/groveread/{index.html,src/css/reader.css,src/js/reader-view.js,src/js/app.js}` 集成（顶栏 `#r-draw-btn`、9 项回调契约、阅读交互隔离与 `Ctrl+Z` 滑块/取色器焦点放行、抽屉 `划线批注 | 手绘涂画` 双胶囊分章管理、远端同步热刷新及跳过子应用 `./sw.js` 消除独立访问 404）。
  - `pwa-docs`：升级 `sw.js` 至 `grovehub-cache-v4`（58 条静态项，HTML 3s 超时网络优先 + 静态子资源 SWR），并在独立 QA 通过后收口更新 `work/design/design_plan.md`、`README.md`、`AGENTS.md`、`HANDOFF.md`、[work/notes/worklog_2026-12-27.md](work/notes/worklog_2026-12-27.md) 与工作台索引/手册。
  - `verifier`（独立只读 QA）：执行静态/PWA/隐私审计与真实无头 Chrome 三视口端到端测试；涂画迭代首轮精准拦截 3 项缺陷、二轮全量 **91 / 91** 全绿；iPhone 真机云同步热修复 Round 3 专项回归 **28 / 28**（静态/PWA v4/隐私 15/15 + Chrome E2E 13/13）全绿并更新 `results/verification_summary.md`。
- **2026-12-26 三合一基线交付（历史摘要）**：由 `migrate-apps`、`hub-shell`、`fit-core`、`fit-sync`、`fit-ui`、`pwa-infra-docs` 与独立 `verifier` 并行落地三合一外壳、森屿/栖页迁移、燃林从 0 到 1 研发及二轮 **106 / 106** 全绿验收，并推送提交 `f9549da` 上线 GitHub Pages。

## 本轮改动

- **2026-12-28 栖页 iOS Safari 防蓝选与四模式跨端重排锚定升级（`grovehub-cache-v5`，已验收并获授权发布上线）**：
  - **iOS Safari 防全页蓝选（`reader-draw.css` + `reader-draw.js`）**：对画布及 `.reader-draw-active` 正文树强制 `-webkit-touch-callout: none` / `-webkit-user-select: none` / `user-select: none` 与 `-webkit-tap-highlight-color: transparent`；在画布上单独绑定 `{ passive: false }` `touchstart`/`touchmove`/`gesturestart`/`gesturechange`、`selectstart`/`contextmenu`/`dragstart` 拦截与 `clearBrowserSelection()`（不阻断 `#r-draw-dock` 交互）。
  - **选区与列宽感知四模式跨端重排锚定（`reader-draw.js`）**：新增 `getColumnBoundsAtX`、`getBlockColumnRect`（列簇归类防双栏跨缝合框）与 `extractCoveredTextSpan`（弧长加密探针 + 软换行邻字校正）；按 `highlight` / `underline`（`Range.getClientRects()` 折行 `multiSegments`）、`enclosure`（词句并集列限幅映射）、`freehand`（`blockEdge` + 列宽/视口等比缩放与水平钳制）及无 `kind` 旧笔迹统一适配桌面双栏 ↔ 手机 390px 单栏，同步支持多段笔迹橡皮擦与跳转脉冲。
  - **PWA 缓存与文档**：`sw.js` 升级至 **`grovehub-cache-v5`**（58 条静态项与 HTML 3s 超时网络优先 / 静态 SWR / 跨源跳过均保持完整）；同步更新 `AGENTS.md`、`README.md`、`HANDOFF.md`、`work/design/design_plan.md`、新建 [work/notes/worklog_2026-12-28.md](work/notes/worklog_2026-12-28.md) 与工作台知识库。
- **2026-12-27 iPhone 真机云同步与慢网防卡死热修复（已验收并获授权发布上线）**：
  - **并发同步竞态汇合（三模块 `apps/{groveread,grovefit,groveday}/src/js/sync-gist.js`）**：引入 `_inflightPromise` 与 `_inflightCredKey` 汇合机制，`hub`/`manual` 调用等待在途 `startup` 同步（凭据变化或 `pendingResync` 时自动补跑一次），彻底消除并发撞车返回 `null` 误报「栖页 同步失败」，并确保错误分支均写入非空中文 `lastError`。
  - **IndexedDB 防死锁/挂起（三模块 `apps/{groveread,grovefit,groveday}/src/js/storage.js`）**：为 `indexedDB.open()` 补齐 `onblocked`、`db.onversionchange` 自动关闭及 `5000ms` 超时保护（超时自动降级 `localStorage` 并关闭晚到孤儿连接），避免 iOS WebKit 恢复或升库阻塞 iframe 初始化。
  - **外壳卡死 iframe 自愈与桥接规范化（`src/js/hub-app.js`、`src/js/hub-bus.js`、`apps/{groveread,groveday}/src/js/hub-bridge.js`、`apps/{groveread,grovefit}/src/js/app.js`）**：`mountFrame` 支持 `{ forceReload: true }`（经 `about:blank` 复位重载），`ensureAppReady` 等待上限升至 `20000ms` 并在半程与超时重试时自动 `forceReload` 自愈；`groveread` Hub 模式下延迟 1500ms 自动同步；`grovefit` 增加 `whenReady()` 与 `try/catch/finally` 兜底 `registerWithHub()`；三端 `triggerCloudSync` 统一规范化返回。
  - **PWA 移动端加载提速（`sw.js` → `grovehub-cache-v4`，58 条静态项）**：HTML/导航升级为 **3000ms 超时网络优先 + 缓存回退**（冷缓存不放弃网络），`.js/.css/.svg/.png/.json` 升级为当前缓存 **Stale-While-Revalidate**，严格保持跨源与非 GET 放行；同步更新文档与工作台手册。
- **2026-12-27 栖页「书页手绘涂画笔记」功能迭代（已验收并获授权发布上线）**：
  - **数据与云同步层**：升级 `apps/groveread/src/js/models.js`（新增 `DRAW_COLOR_ORDER`、`DRAW_COLORS`、`DRAW_DEFAULTS` 与涂画默认配置）、`storage.js`（`GroveReadDB` 非破坏升至 v2 新增 `sketches` 表、全套 CRUD/批量与墓碑删除、无冲突 Gist 合并、备份往返及 Markdown `## 手绘涂画` 汇总）、`sync-gist.js`（`didLibraryChange` 纳入 `sketches`）。
  - **画布引擎与样式**：新增 `apps/groveread/src/js/reader-draw.js`（`window.GroveRead.ReaderDraw`）与 `apps/groveread/src/css/reader-draw.css`（HiDPI 画布、钢笔/荧光笔/整笔橡皮擦、自适应森墨与自定义色盘、RDP 压缩、50 步撤销重做、Apple Pencil 防误触与双指手势、双层重排锚定、可折叠笔盒及 `#r-draw-hidden-pill`）。
  - **阅读器集成与修复**：更新 `apps/groveread/index.html`、`reader.css`、`reader-view.js` 与 `app.js`（顶栏涂画入口、沉浸交互屏蔽与快捷键前置委派、抽屉 `划线批注 | 手绘涂画` 子切换与跨章跳转、远端涂画热刷新、清理独立模式冗余 `./sw.js` 注册）。
  - **PWA 缓存与文档**：升级 `sw.js` 至 `grovehub-cache-v3`（新增 `reader-draw.css` / `reader-draw.js`，共 58 条静态项）；同步更新设计规格、README、AGENTS、HANDOFF、工作台知识库及 [work/notes/worklog_2026-12-27.md](work/notes/worklog_2026-12-27.md)。
- **2026-12-26 三合一整合基线（已推送 `f9549da`）**：统一外壳、`apps/groveday/` 与 `apps/groveread/` 迁入、燃林 86 动作 ACSM METs 研发（`80 kg / 180 cm`）、Windows CP936 本地启动脚本修复与 GitHub Pages 上线（详见 [work/notes/worklog_2026-12-26.md](work/notes/worklog_2026-12-26.md)）。

## 验证证据与未验证事项

- **已验证事项（2026-12-27 栖页书页手绘涂画专项验收，详见 [results/verification_summary.md](results/verification_summary.md) 与 [work/notes/worklog_2026-12-27.md](work/notes/worklog_2026-12-27.md)）**：
  - **静态、PWA 与隐私审计（15 / 15 PASS）**：全站 **38 / 38** 个 JS 文件 `node --check` 通过；`sw.js`（`grovehub-cache-v3`）**58** 条 `ASSETS` 与磁盘 **57** 个运行时文件 100% 双向匹配（0 缺失、0 多余、跳过跨源请求）；`manifest.json` 合法；CSS `:where(...)` / 花括号配平（`reader-draw.css` 89/89、`reader.css` 288/288）/ `e.target instanceof Node` 守卫 / `white-space: nowrap; flex-shrink: 0` 全部达标；全仓 71 文件扫描 0 外部 CDN、0 前导 `/`、0 本机绝对路径、0 Token 泄露，`BOOK/` 未触碰且仓库零临时脚本。
  - **真实无头 Chrome CDP 三视口 E2E 与双轮回归（76 / 76 PASS，总计 91 / 91 PASS）**：
    - `1280×800` 桌面端、`1024×768` iPad 横屏、`390×844` iPhone 竖屏（森间外壳 + 独立栖页）全程 **0 控制台报错、0 未捕获异常、0 HTTP 404/5xx、0 横向溢出**，14 张全窗截图人工目视全部通过。
    - 实测闭环覆盖：涂画模式开关与底栏互斥、钢笔/荧光笔（`multiply` 离屏合成）/整笔橡皮擦与墓碑写入、6 色森系配色与自定义取色、`night`/`dusk` 暗色自适应暖象牙笔迹、50 步按钮与键盘 `Ctrl+Z`/`Ctrl+Shift+Z`（含焦点停留在粗细滑块/取色器场景）、2 步清空确认与撤销还原、笔盒折叠与 `#r-draw-hidden-pill` 显隐、翻页零串页、整页刷新持久化、字号 `18px→24px` 与 `paginated↔scroll` 重排锚定、抽屉「划线笔记 → 手绘涂画」分章汇总/跳转/删章/清书、真实 Web Crypto E2EE 私有 Gist 双设备无冲突合并与墓碑同步、备份往返及 Markdown `## 手绘涂画` 导出。
    - 首轮独立 QA 检出的 3 项缺陷（聚焦 `range`/`color` 拦截 `Ctrl+Z`、独立栖页 `/apps/groveread/sw.js` 404、390px 清空确认态裁剪与 `pointerdown` 点击漂移）已全部闭环修复并在二轮回归 100% 复验通过。
  - **Round 3 iPhone 云同步与慢网热修复独立回归（28 / 28 PASS）**：静态/PWA v4/隐私 **15 / 15 PASS**（`sw.js` `grovehub-cache-v4` 58/58 匹配、HTML 3s 网络优先 + 静态 SWR、38/38 JS `node --check`、72 文件 0 隐私命中）；真实无头 Chrome CDP（`390×844` iPhone + `1280×800` Desktop）**13 / 13 PASS**（复现并发 `syncNow('startup')` 竞态下 `3/3` 模块全部 `已同步`、零「栖页 同步失败」、卡死 `frame-grovefit` 半程与重试 `forceReload` 自愈、手绘 E2EE 同步合并与墓碑回归、0 控制台错/0 404/0 横向溢出，并目视复核 390px 三模块已同步截图）。
  - **Round 4 跨端重排锚定与 iOS 防蓝选独立验收（38 / 38 PASS，2026-12-28）**：静态/PWA v5/隐私 **15 / 15 PASS**（`sw.js` `grovehub-cache-v5` 58/58 匹配、38/38 JS `node --check`、`reader-draw.css` 89/89 花括号、72 文件 0 隐私命中）；真实无头 Chrome CDP 桌面 `1280×800` 双栏 → iPhone `390×844` 单栏同步重排与 iOS 防蓝选 **23 / 23 PASS**（精准修复首轮检出的整行直线下划线折行截断问题；实测 27 字长句下划线与 16 字荧光笔均准确折为 2 行紧贴原词、两处圈选紧包同词不飞边、480px 旧宽笔迹钳制在 `[0, 390]` 内、段后 3 笔手写“OK”成组贴合段下不压字、多段橡皮擦一划整删且撤销还原；390px 画布 `touchstart`/`touchmove`/`selectstart`/`contextmenu`/`dragstart` 均 `defaultPrevented` 且空选区，笔盒全响应，退出恢复正文选区；0 控制台错/0 404/0 横向溢出；4 张桌面/手机对比截图目视全过）。
- **历史基线验收与线上实测（2026-12-26）**：三合一基线静态审计 0 问题、真实 Chrome 三视口 **106 / 106** 全绿；提交 `f9549da` 上线 `https://rootsign1.github.io/GroveHub/` 后，用户已在真实手机端确认森屿、燃林、栖页三大模块云同步与私有电子书库均实时同步正常。
- **未验证事项与边界说明**：
  1. **iPhone / iPad 真机 `grovehub-cache-v5` 涂画手感与跨端复测**：待本次本地 `v5` 改动获批准推送上线后，在真实 iPhone Safari 实测涂画零蓝选、桌面双栏与 iPhone 单栏同步贴合度以及 iPad Apple Pencil 防掌误触。
  2. **真机飞行模式离线冷启动**：待用户在 iPhone / iPad 主屏安装或刷新至 `grovehub-cache-v5` 后开启飞行模式抽检断网冷启动与离线涂画恢复。
  3. **Windows 沙盒外双击 `start-local.bat` 复测**：编码修复已在 `cmd.exe` 与 PowerShell 5.1 通过解析，普通桌面环境双击监听 `8766` 待本机顺手确认。

## 可复用的修正（沉淀经验）

1. **多应用合一保活外壳与单安全区规则**：使用同源保活 `iframe` 承载子应用时，子应用需在检测到 `window.parent.GroveHub` 时添加 `body.in-hub` 样式类关闭自身顶部安全区留白与重复独立云同步按钮，并统一跳过各自子应用 Service Worker 注册（包括独立打开场景），由根目录唯一 `sw.js` 统一管理缓存，避免双重安全区留白、SW 作用域冲突与独立访问 404。
2. **日历热力图空位占位格禁设 `aspect-ratio`**：月度日历 CSS Grid 中前置空位 `.hm-pad` 若使用 `aspect-ratio: 1 / 0.85` 而日期格 `.hm-cell` 用 `min-height: 44px`，宽屏下首行会被空位格撑高至 103px；应统一对 `.hm-pad` 与 `.hm-cell` 使用一致的 `min-height`（桌面 `44px`、窄屏 `38px`）保证全月等高。
3. **SVG 趋势图目标参考线标注防碰撞避让**：柱状图右侧放置目标文字容易与最右列（如「今日」）柱顶数值重叠；应将目标标注封装为左置半透明背景 pill 徽章，并与所有柱顶数值包围盒做碰撞检测避让（同时预留充足顶部内边距）。
4. **390px 窄屏多控件浮动底栏宽预算**：在 `390×844` 移动端下，包含 5 个以上按钮/下拉框的浮动底栏（如森屿 `.stage-bottom-dock`、栖页 `#r-draw-dock`）需在 `@media (max-width: 480px)` / `@media (max-width: 520px)` 下显式收紧内外边距、字号与按钮宽度，确保总宽严格落入可视安全区内零裁剪。
5. **非文本 `<input type="range"|"color">` 聚焦不阻断全局撤销/重做**：全局 `keydown` 监听不可笼统用 `tag === 'INPUT'` 屏蔽所有快捷键，否则用户调节画笔粗细滑块或取色器后 `Ctrl/Cmd+Z` 会失效；应先将撤销/重做委派给内部带 `isTextEntryTarget()` 守卫（仅拦 `text`/`search`/`email`/`password`/`url`/`tel`/`number`/`textarea`/`contentEditable`）的处理器，再拦截焦点控件内的方向键/空格翻页。
6. **390px 窄屏内联 2 步确认按钮宽度预算与 `pointerdown` 点击漂移**：移动端窄工具栏内 2 步确认按钮首击展开过长文本会挤出右侧「完成」按钮；同时若文档级 `pointerdown` 在点击同栏相邻按钮时先一步复位收缩确认按钮，会导致相邻按钮位置偏移、`click` 落空。应在 `≤520px` 隐藏冗余图标并切换紧凑确认文案（如 `确认?`）严控行宽，且文档 `pointerdown` 豁免工具栏容器内部，改在相邻控件 `click`/`input` 时复位。
7. **子目录迁移历史文档的全仓隐私扫描**：合并既有项目迁入 `apps/<subapp>/` 时，必须连同迁入的子应用 `HANDOFF.md` / `README.md` 一并纳入全仓递归正则脱敏扫描，杜绝子目录残留旧本机绝对路径。
8. **中文 Windows `.bat` / PowerShell 5.1 编码规范**：在 CP936 环境下，`cmd.exe` 执行 `chcp 65001` 后读取含非 ASCII UTF-8 字符或 LF 换行的 `.bat` 会错位跳入多字节中间触发“不是内部或外部命令”；同时 PowerShell 5.1 默认按 ANSI/GBK 解析无 BOM `.ps1`。因此 `.bat` 必须严格采用 **纯 ASCII、无 BOM、CRLF (`\r\n`)**，`.ps1` 必须保存为 **UTF-8 with BOM (`EF BB BF`) + CRLF (`\r\n`)** 并在脚本顶部设置 `[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)` 及 `$Host.UI.RawUI.WindowTitle`。
9. **既有已固化的前端工程守卫**：组件子树原生标签重置用 `:where(...)`、全局事件调用 `.contains(e.target)` 前校验 `e.target instanceof Node`、首行缩进容器内 `inline-block` 伪元素显式声明 `text-indent: 0`、私有仓库二进制上传坚持双节点 `private === true` 强校验与串行写队列。
10. **并发云同步 `_inflightPromise` 汇合与防误报**：子应用启动 `syncNow('startup')` 与 Hub 手动 `syncNow('hub')` 易同帧撞车，直接 `if (isSyncing) return null` 会被外层误判失败；应维护 `_inflightPromise` 与凭据快照，令 `hub`/`manual` 等待在途同步（凭据变更或 `pendingResync` 时顺延补跑一次）并保证错误分支返回非空中文 `lastError`。
11. **移动端 SW 分层加速、卡死 iframe 自愈与 IDB 防挂死**：静态子资源用当前缓存 SWR、HTML 用 3s 超时网络优先（冷缓存继续等网）；外壳 `ensureAppReady` 提至 20s 并在半程/超时重试经 `about:blank` 执行 `forceReload` 自愈；`indexedDB.open` 绑定 `onblocked`/`db.onversionchange` 与 5s 超时降级 `localStorage`。
12. **iOS Safari 画布涂画防全页蓝选**：仅设 `touch-action: none` 不足以阻止 iOS Safari 触发长按选区蓝罩；须在画布及涂画态正文树设置 `-webkit-touch-callout: none` / `-webkit-user-select: none`，并在画布上单独绑定 `{ passive: false }` `touchstart`/`touchmove` `preventDefault()` 与 `selectstart`/`contextmenu` 拦截及选区清理（同时放行笔盒工具栏触控）。
13. **跨设备重排电子书手绘的四模式锚定与软换行校验**：仅按字号缩放会导致桌面宽栏笔迹在 390px 手机飞出屏幕；须按笔迹类型区分 `Range.getClientRects()` 折行多段（下划线/荧光笔）、词句并集列限幅映射（圈选）与列宽等比缩放+水平钳制（手写/旧笔迹），并对 RDP 简化直线坚持弧长均匀采点及软换行末字邻字距离比对。

## 下一步

1. **真机刷新复测 `grovehub-cache-v5`**：在电脑与 iPhone / iPad 刷新加载至 `grovehub-cache-v5`，实测手机端涂画零蓝选、桌面双栏与 iPhone 单栏新画笔记跨端贴合度以及离线冷启动恢复。
2. **后续新个人应用 / 子模块扩展**：凡新增个人跨端工具或子模块，统一归置在本项目目录（如 `apps/<newapp>/`）并接入根目录 `window.GroveHub` 外壳、统一云同步中心与唯一 `sw.js`。
3. **新对话接手顺序**：先读本 `HANDOFF.md`、[AGENTS.md](AGENTS.md)、[work/design/design_plan.md](work/design/design_plan.md) 与 [work/notes/worklog_2026-12-28.md](work/notes/worklog_2026-12-28.md)；任何静态资源增删改必须同步更新 `sw.js` `ASSETS` 并递增 `CACHE_NAME`（下次递增至 `grovehub-cache-v6`），推送公开库前必跑全仓隐私脱敏扫描并获用户授权。
