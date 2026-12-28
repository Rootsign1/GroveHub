# 森间（GroveHub）独立验收报告（Verification Summary）

> **最新验收日期**：2026-12-28  
> **验收范围**：三合一零构建跨端 PWA **「森间 · GroveHub」**（含 2026-12-28 栖页跨端重排锚定与 iOS 防误选升级 `grovehub-cache-v5`、移动端云同步竞态与 iframe 自愈热修复 `grovehub-cache-v4`，以及 2026-12-27 栖页书页手绘涂画基线验收）  
> **验收结论**：**100% 通过（最新 Round 4 静态/PWA/隐私 15 / 15 通过，真实 Chrome 桌面 `1280×800` → iPhone `390×844` 跨端同步重排与 iOS 防选区专项回归 23 / 23 通过，4 张对比截图目视核验通过；此前热修复 13 / 13、涂画三视口基线 76 / 76 全部通过；全程 0 控制台报错、0 未捕获异常、0 HTTP 404/5xx、0 横向溢出）**

---

## 零、2026-12-28 栖页跨端重排锚定与 iOS 防蓝选专项验收（Round 4 · `grovehub-cache-v5`）

### 0.1 静态、PWA v5 与隐私脱敏审计（15 / 15 PASS）
* **JS 语法校验 (`node --check`)**：全仓 **38 / 38** 个 JS 文件零语法错误（含升级后的 `apps/groveread/src/js/reader-draw.js` 与 `sw.js`）。
* **`sw.js` 缓存清单 (`ASSETS`)**：`CACHE_NAME === 'grovehub-cache-v5'`，**58 / 58** 条 `ASSETS` 与磁盘 57 个运行时文件 + `./` 双向 100% 匹配；跨源（`api.github.com`）与非 `GET` 跳过、HTML 3000ms 超时网络优先 + 静态 SWR 完好。
* **CSS 工程护栏与隐私脱敏**：`reader-draw.css` 花括号配平（89/89），`:where(...)` 与 `white-space: nowrap; flex-shrink: 0` 完整；全仓排除 `.git/` 与 `BOOK/` 扫描 **72** 个文件，**0 条个人路径、0 真实 Token**。

### 0.2 真实无头 Chrome 跨端同步重排与 iOS 防误选 E2E（23 / 23 PASS）
在桌面端 `1280×800` 双栏绘制全部 4 类笔迹 + 注入 1 条历史遗留 480px 宽桌面笔迹，经 `exportSyncPayload()` → `importBackupPayload('merge')` 同步至全新 iPhone `390×844` 单栏实例并逐笔量测画布真实渲染像素边界与目标词句 `Range.getClientRects()`：
1. **4 类笔迹精准分类与跨端重排（桌面 `1280×800` → iPhone `390×844`）**：
   * **长句钢笔下划线 (`underline`)**：桌面端单行 27 字全行下划线同步至 390px iPhone 后，自动沿折行文字切分为 2 段（`multiSegments`），精准起止于完全相同的首尾汉字。
   * **多词荧光笔 (`highlight`)**：桌面端单行 16 字银杏荧光同步至 390px iPhone 后，自动折行贴合 2 行相同短语。
   * **短语与分句圈注 (`enclosure`)**：红笔圈注「惜墨如金」与青黛笔圈注长分句在 390px iPhone 上均紧贴包裹原词句且零飞出屏幕。
   * **段下留白多笔手写 (`freehand` + `blockEdge: 'bottom'`)**：第 2 章短段落下方留白手写 3 笔「OK」在 390px iPhone 上等比缩放、紧密成组并完整保留于段落下方，零遮挡正文。
   * **历史旧数据兼容**：未带 `anchor.kind` 的 480px 宽旧桌面笔迹按栏宽等比缩放并约束于 `390px` 视口内（`minX >= 0, maxX <= 390`），零出界；全部 5 条第 1 章笔迹均严格落在 `[0, 390]`。
   * **重排多段橡皮擦**：在 390px iPhone 上划过折行后第 2 行下划线，一笔整条擦除并支持撤销恢复。
2. **iOS Safari 防蓝选与触控护栏（`390×844`）**：
   * 涂画态下 `.reader-draw-canvas`、`.reader-content` 及正文段落计算样式均为 `user-select: none`（配合 `-webkit-user-select: none !important; -webkit-touch-callout: none !important`）。
   * 画布上派发可取消 `touchstart`、`touchmove`、`selectstart`、`contextmenu`、`dragstart` 均触发 `defaultPrevented === true` 且选区为空；浮动笔盒 `#r-draw-dock` 触控不被拦截，按钮与粗细滑块 100% 可交互；退出涂画后正常文字选中与划线弹窗完好恢复。
3. **本轮发现并闭环修复的缺陷（1 项）**：
   * **整行直线下划线跨端截断后半段**（`apps/groveread/src/js/reader-draw.js`）：RDP 简化后的 2–3 点直线因 `samplePolylineProbes` 早退跳过弧长插值，叠加软换行行尾 `caretRangeFromPoint` 吸附至下一行首字未被 `px < cr.left - 1` 回退修正 → 已改为 `totalLen > 12` 始终弧长均匀插值并在偏差 >2px 时 2D 距离比对前一字符/前一文本节点末字，复验 27 字下划线在 390px iPhone 精准折为 2 行，23 / 23 全通。

---

## 一、2026-12-28 移动端云同步竞态与 iframe 自愈热修复专项验收（Round 3 · `grovehub-cache-v4`）

### 1.1 静态、PWA v4 与隐私脱敏审计（15 / 15 PASS）
* **JS 语法校验 (`node --check`)**：全仓 **38 / 38** 个 JS 文件零语法错误（覆盖 13 处热修复改动文件：`sw.js`、`src/js/hub-{bus,app}.js`、三子应用 `sync-gist.js` & `storage.js`、`apps/groveread/src/js/{app,hub-bridge}.js`、`apps/groveday/src/js/hub-bridge.js`、`apps/grovefit/src/js/app.js`）。
* **`sw.js` 缓存升级与策略审计**：`CACHE_NAME === 'grovehub-cache-v4'`，**58 / 58** 条 `ASSETS` 与磁盘 57 个运行时文件 + `./` 双向 100% 匹配；跨源请求（`api.github.com`）与非 `GET` 跳过护栏完整；HTML 导航升级为 3000ms 超时网络优先回退缓存，静态子资源升级为当前版本 Cache-First / SWR。
* **全仓隐私脱敏扫描**：排除 `.git/` 与 `BOOK/` 扫描 **72** 个文件，**0 条个人本地绝对路径、0 真实 Token**。

### 1.2 真实无头 Chrome CDP 回归验收（13 / 13 PASS）
使用可控本地静态服务与 Chrome CDP `Fetch` 拦截模拟 GitHub Gist API + 真实 Web Crypto（AES-256-GCM），在 **iPhone `390×844`** 与 **Desktop `1280×800`** 验证：
1. **并发启动同步竞态消除（iPhone `390×844`）**：在统一云同步中心点击「保存并一键同步全部模块」前，强制触发 `GroveRead.GistSync.syncNow('startup')` 使其处于 `isSyncing === true` 在途态，确认 `_inflightPromise` 顺利合流，**森屿、燃林、栖页 3 / 3 均稳定达到「已同步」**，零「栖页同步失败」、零超时，3 份私有 Gist（`public: false`）均写入对应 `*-e2ee-v1` 密文；`390×844` 同步中心弹窗无溢出，截图目视核验通过。
2. **卡死 `grovefit` iframe 双向自愈（Desktop `1280×800`）**：
   * 首次请求 `/apps/grovefit/index.html` 注入停滞空壳，实测 `Hub.ensureAppReady('grovefit', 5000)` 在 50% 时限触发 `forceReload` 并自愈注册成功；
   * 连续停滞触发首轮超时（`frameTimedOut`）后恢复服务并触发统一同步，实测立即执行 `forceReload` 恢复燃林并完成 **3 / 3 全部同步**。
3. **栖页涂画 + E2EE 同步合并回归**：绘制新笔迹 → 加密同步至私有 Gist → 注入设备 B 并发笔迹并合并（双笔均保留）→ 注入远端 `deletedSketches` 墓碑并同步（精准删除远端笔迹且保留本地笔迹）。
4. **零错零溢出**：`390×844` 与 `1280×800` 全程 **0 控制台报错、0 未捕获异常、0 HTTP 404/5xx、0 横向溢出**。

---

## 二、2026-12-27 栖页（GroveRead）书页手绘涂画功能专项验收（Round 2 · `grovehub-cache-v3`）

### 1.1 静态代码、PWA 缓存与隐私脱敏审计（15 / 15 PASS）

| 检查维度 | 验收标准与实测结果 | 结论 |
|---|---|---|
| JS 语法校验 (`node --check`) | 根目录与三子应用全部 **38 / 38** 个 JS 文件零语法错误（含新增 `apps/groveread/src/js/reader-draw.js`） | PASS |
| `sw.js` 缓存清单 (`ASSETS`) | `CACHE_NAME === 'grovehub-cache-v3'`，共 **58** 条静态项（含 `./`），新增 `./apps/groveread/src/css/reader-draw.css` 与 `./apps/groveread/src/js/reader-draw.js`，与磁盘 **57** 个运行时文件 **100% 双向匹配（0 缺失、0 多余、0 重复）**；不含 `*.md`、`work/`、`results/`、`src/scripts/`、`BOOK/`；跨源请求跳过（`url.origin !== self.location.origin`）与仅缓存同源 `GET` 护栏完好 | PASS |
| `manifest.json` 校验 | JSON 合法，全部图标与 `start_url`/`scope` 保持相对路径且图标文件存在 | PASS |
| CSS / JS 工程护栏 | `reader-draw.css` 使用 `:where(...)` 零优先级按钮重置、花括号配平（89/89），`reader.css` 花括号配平（288/288）；全部 JS 文件 `.contains(e.target)` 均前置 `e.target instanceof Node` 校验（0 处裸调用）；涂画底栏控件全部具备 `white-space: nowrap; flex-shrink: 0`；0 外部 CDN 引用；0 前导 `/` 静态资源路径 | PASS |
| 全仓隐私脱敏扫描 | 排除 `.git/` 与 `BOOK/` 扫描全部 **71** 个文件：**0 条个人本地绝对路径**、**0 真实 GitHub Token（`ghp_`/`github_pat_`）**；`BOOK/` 目录未触碰 | PASS |

### 1.2 真实无头 Chrome 三视口 E2E 与回归验收（76 / 76 PASS）

使用临时本地静态 HTTP 服务配合真实无头 Chrome（CDP 协议，DPR=2）与内存合成多章节中英文测试书（未触碰 `BOOK/`），在 **桌面端 `1280×800`（森间外壳）**、**iPad 横屏 `1024×768`（森间外壳 + 独立栖页）**、**iPhone 竖屏 `390×844`（森间外壳 + 独立栖页）** 完整执行端到端交互、画布像素采样、IndexedDB 核查与全窗视觉验收：

* **涂画模式进入/退出与交互隔离**：
  * 点击 `#r-draw-btn` 进入涂画模式后，`#r-draw-dock` 平滑展开、`.reader-bottombar` 彻底隐藏（`opacity: 0; pointer-events: none`，零重叠），正文选区禁用，左右轻点翻页与中区隐藏顶栏均被拦截。
  * 按 `Escape` 或点击「完成」退出涂画模式后，阅读底栏、点击翻页及正文划线批注恢复正常。
* **钢笔、荧光笔、颜色与粗细持久化**：
  * 默认森墨（`ink`）钢笔在书页绘制后，画布渲染像素清晰，并持久化至 IndexedDB `GroveReadDB` v2 `sketches` 表（含 RDP 压缩后的 `anchorPoints`、`pagePoints`、`anchor.blockIndex`、`anchor.charOffset`、`anchor.excerpt`）。
  * 朱砂红（`cinnabar`）预设粗细（`粗 6px`）与滑块微调（`4.6px`）、自定义色盘（`#1d7a8a`）均准确渲染与落库。
  * 银杏金（`ginkgo`）荧光笔（`28px`，`alpha: 0.34`）在浅色纸面下通过 `mix-blend-mode: multiply` 与离屏合成渲染半透明笔迹，文字锐利不发灰。
* **暗色主题自适应对比度（`night` / `dusk`）**：
  * 切换至 `night`（星夜深墨）与 `dusk`（暖昏纸墨）后，画布切换为 `mix-blend-mode: normal`，`ink` 笔迹实测像素均值由浅色主题 `RGB(44,62,50)` 自动切换为高对比暖象牙色 `RGB(232,224,210)`，浮动笔盒同步适配暗色毛玻璃风格。
* **整笔橡皮擦、撤销/重做、快捷键与 2 步清空**：
  * 橡皮擦自动隐藏颜色/粗细行，划过任意笔迹整笔移除并在 `meta.deletedSketches` 写入墓碑记录。
  * 按钮与键盘 `Ctrl+Z` / `Ctrl+Shift+Z` 均可精准撤销/重做画布与 IndexedDB（含清除/恢复墓碑），且在 `#r-draw-width-slider`（`input[type="range"]`）或 `#r-draw-custom-color`（`input[type="color"]`）保持焦点时仍能正常响应。
  * 「清空本页/本章」首次点击进入确认态不删数据、二次点击清空、撤销后完整恢复。
* **笔盒收起/展开、显隐切换与翻页防串页**：
  * 收起笔盒折叠为右下角「展开笔盒」胶囊；切换隐藏涂画后画布清空并弹出 `#r-draw-hidden-pill`（显示当前章隐藏笔数），轻点胶囊即时恢复。
  * 涂画模式下使用 `#r-draw-next-btn` / `#r-draw-prev-btn` 与键盘 `ArrowLeft` / `ArrowRight` 翻页，第 1 页笔迹零串页到第 2 页，往返切换各自笔迹独立保真。
* **刷新持久化与重排锚定（Reflow Anchoring）**：
  * 整页刷新并重新打开书籍，全部手绘笔迹从 IndexedDB 完整恢复渲染。
  * 字号从 `18px` 调大至 `24px`、以及 `paginated`（双栏分页）↔ `scroll`（单栏上下滚动）双向切换并滚动落笔后，笔迹依托语义锚点精准随段落重排定位，零报错。
* **侧边栏「划线笔记 → 手绘涂画」管理子页**：
  * 准确统计全书与分章笔数、按章节分组展示定位摘录，支持显隐切换、跨章「跳转」直达落笔章节与页面、「删除本章」（保留其余章节）及 2 步确认「清空本书」。
* **多设备 E2EE 私有 Gist 同步、备份与 Markdown 导出**：
  * 基于真实 Web Crypto（PBKDF2 + AES-256-GCM）与模拟 GitHub API 验证：首次创建 `public: false` 私有 Gist 且载荷为 `groveread-e2ee-v1` 密文（零明文泄露）；错误暗号强制拒绝解密；双设备同章并发新增涂画无损合并并触发 `dataChanged`；远端 `deletedSketches` 墓碑删除准确同步至本机。
  * `exportFullBackupJson` / `importBackupPayload`（`replace` 与 `merge` 双模式）完整往返保留 `sketches`；`exportBookNotesMarkdown` 正确输出 `## 手绘涂画` 分章笔数与定位摘录汇总。
* **三视口零错与零溢出**：
  * 桌面 `1280×800`、iPad 横屏 `1024×768`、iPhone 竖屏 `390×844`（森间外壳及独立栖页）均满足：**0 控制台报错、0 未捕获异常、0 HTTP 404/5xx、0 横向溢出**；390px 手机顶栏 6 枚按钮单行无折行无裁剪，浮动笔盒首行 11 枚控件及「确认?」态均在 `356px` 行宽内零溢出。

### 1.3 本次验收发现并已闭环修复的 3 项缺陷

1. **焦点停留在粗细滑块/取色器时 `Ctrl+Z` 快捷键被拦截**（`apps/groveread/src/js/reader-view.js`）：`boundHandlers.keydown` 原将全部 `<input>` 视为文本输入框提前返回 → 已将 `GroveRead.ReaderDraw.handleKeyDown(e)` 委派前置（由其内部 `isTextEntryTarget()` 放行 `range`/`color` 并保护真实文本框），回归实测滑块与取色器聚焦下 `Ctrl+Z` / `Ctrl+Shift+Z` 均通过。
2. **独立打开栖页时请求不存在的 `/apps/groveread/sw.js` 产生 404**（`apps/groveread/src/js/app.js`）：`registerServiceWorker()` 在独立模式下仍尝试注册 `./sw.js` → 已按统一根 Service Worker 架构清理跳过子应用注册，回归实测本地静态服务器 **0 HTTP 404/5xx**。
3. **390px iPhone 端点击清空确认态溢出裁剪「完成」按钮且引发相邻点击偏移**（`apps/groveread/src/css/reader-draw.css`、`apps/groveread/src/js/reader-draw.js`）：首击清空展开为 `94px` 将行宽撑至 `412px > 356px` 且 `pointerdown` 复位导致点击眼睛按钮落空 → 已在 `≤520px` 隐藏图标改用紧凑 `确认?`（`37px`，行宽保持 `356px/356px`）并豁免 `dock` 内 `pointerdown` 过早复位，回归实测 390px 确认态零裁剪且首击相邻显隐按钮 100% 命中。

---

## 二、2026-12-26 森间（GroveHub）三合一基线验收摘要（历史留档）

* **验收结论**：静态/PWA/隐私检查 0 问题；真实 Chrome 三视口（`1280×800`、`1024×768`、`390×844`）端到端断言 **106 / 106 通过**；0 控制台报错、0 未捕获异常、0 HTTP 404/5xx；18 张全窗截图人工目视通过。
* **核心覆盖**：同源保活 iframe 切换（森屿 ↔ 燃林 ↔ 栖页）；燃林 86 动作库与 ACSM METs 热量精确复算、IndexedDB 持久化与「上次记录」回显、月度热力图与 14 天趋势图；燃林/栖页双模手动确认实时向森屿种下红枫/银杏且无损保留手写笔记；森间「今日总览」聚合；统一云同步中心分发三份独立私有 Gist（`groveday-forest-sync.json`、`grovefit-workout-sync.json`、`groveread-library-sync.json`）与真实 Web Crypto 跨模块兼容；栖页公开仓库强拦截护栏。
* **基线闭环修复（4 项）**：燃林热力图首行高度拉伸、燃林 14 天 SVG 目标标签防重叠、森屿 390px 底栏右侧按钮防裁剪、历史迁移文档路径脱敏。
