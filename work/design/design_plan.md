# 森间（GroveHub）· 三合一完整设计与架构规格（定稿归档）

> 本文档归档 **「森间 · GroveHub（森屿 × 燃林 × 栖页）」** 统一三合一零构建个人跨端 PWA 的整体架构、模块清单、数据模型、ACSM 科学热量计算模型、双模实时种树联动、统一云同步协议与安全隐私边界。

---

## 1. 产品定位与核心设计原则

1. **三合一森系个人空间（「森间 · GroveHub」）**：
   * 统一视觉体系：温润米纸底色（`#f5f1e7`）、卡片象牙白（`#fffdf8`）、深森墨绿文字（`#2a3b2e`）、森系林绿主色（`#4e805b` / 橡树 `#57874b`）、燃林暖枫陶红（`#c86443`）与栖页银杏金（`#e0ad38`）。
   * 同一入口无缝整合三大个人日常成长应用：
     1. **森屿（GroveDay，`apps/groveday/`）**：2.5D 无尽习惯森林与日常复盘核心主页；
     2. **燃林（GroveFit，`apps/grovefit/`）**：科学 METs 健身动作与消耗记录器；
     3. **栖页（GroveRead，`apps/groveread/`）**：森系纸书感多格式离线电子书阅读器。
2. **零构建、零依赖、全相对路径纯前端 PWA**：
   * 原生 HTML5 + CSS3 + 模块化 Vanilla JS，零 Node/npm、零打包器、零外部 CDN；全部资源引用均为相对路径，既可通过 Windows 内置 PowerShell/.NET 脚本双击运行，也可零构建部署到任意 GitHub Pages 仓库或子路径。
   * 由根目录单一 Service Worker（`sw.js`，`grovehub-cache-v5`，共 58 条静态项，HTML 3s 超时网络优先 + 静态子资源 SWR）统一管理全站同源静态资源离线缓存，三个子应用均跳过重复注册。
3. **纯净零示例数据与温和正向哲学**：
   * 首次打开呈现纯净空林 / 空记录 / 空书架（燃林仅内置 86 个标准健身动作参考库，零虚假打卡或训练日志），无广告、无在线盗版搜书、无惩罚机制。
4. **双模实时森屿种树与严格手动确认**：
   * 燃林与栖页向森屿写入运动/阅读记录均严格遵循**「预览 → 用户手动确认 → 无损写入」**两步闭环，绝不后台自动改写；在森间外壳内自动走**同源内存/IndexedDB 实时直连（离线可用）**，独立打开子应用时自动回退至**协议级私有 Gist 同步**。
5. **三层 GitHub 隐私存储与凭据本地化**：
   * Public GitHub Pages 仅存空白代码；3 份独立 Secret Gist 分别托管三模块结构化数据（支持可选本机 AES-256-GCM 端到端加密）；可选 Private GitHub 仓库仅托管 `≤20 MB` 个人电子书本体并强制校验 `private === true`。

---

## 2. 总体架构与文件清单

### 2.1 根目录统一外壳（`window.GroveHub`）

| 文件路径 | 职责 |
|---|---|
| `index.html` | 森间主入口：自适应顶部导航（`≥768px` 分段胶囊）与底部导航（`<768px` 移动端底栏）、3 个同源保活 `iframe` 舞台、「今日总览」弹窗与「统一云同步中心」弹窗 |
| `src/css/hub.css` | 统一外壳森系玻璃顶栏/底栏、沉浸全屏阅读模式（`body.hub-immersive` 隐藏外层导航）、安全区 `env(safe-area-inset-*)` 与弹窗响应式样式 |
| `src/js/hub-bus.js` | `window.GroveHub` 同源总线：模块注册（`registerApp` / `ensureAppReady`）、标签切换与沉浸模式（`switchTab` / `setImmersive`）、实时森屿种树桥接（`previewGroveDayEntry` / `syncToGroveDay`）、统一云同步配置分发与串行多模块同步（`getSharedSyncConfig` / `saveSharedSyncConfig` / `syncAllModules` / `disconnectAllSync`）、今日总览聚合（`notifySummaryChanged` / `refreshAllSummaries` / `getTodayOverview`） |
| `src/js/hub-app.js` | 外壳主控制器：懒挂载 + 空闲预加载保活 `iframe`、今日总览渲染、统一云同步中心交互、栖页私有书库快捷跳转、种树脉动反馈与根 `./sw.js` 注册 |
| `manifest.json` | 统一 PWA 应用清单（`name: "森间 · 森屿 × 燃林 × 栖页"`、`short_name: "森间"`、`start_url: "./index.html"`、`scope: "./"`、`background_color/theme_color: "#f5f1e7"`） |
| `sw.js` | 全站唯一 Service Worker（`grovehub-cache-v5`）：预缓存根目录与三个子应用的全部 58 条运行时静态资源（含栖页 `reader-draw.css` / `reader-draw.js`），HTML/导航采用 3000ms 超时网络优先 + 离线回退，静态子资源（`.js/.css/.svg/.png/.json`）采用当前缓存 Stale-While-Revalidate，`activate` 清理所有旧版缓存，严格放行非 GET 与跨源请求（如 `https://api.github.com`） |
| `assets/icons/` | 统一品牌图标：`icon.svg`、`apple-touch-icon.png`（180×180）、`icon-512.png`（512×512，`any maskable`），融合森屿绿冠、燃林暖枫与栖页银杏/摊开纸书 |
| `src/scripts/start-local.{ps1,bat}` | Windows 零依赖 PowerShell/.NET 静态服务（默认端口 `8766`，回退 `8789`，含完整 UTF-8 MIME 映射、目录 `index.html` 解析与严格 `403` 路径穿越拦截） |

### 2.2 子应用 1：森屿（GroveDay，`apps/groveday/`，`window.Grove`）

* **界面与样式**：`apps/groveday/index.html`、`apps/groveday/src/css/style.css`、`apps/groveday/assets/icons/*`
* **模块化脚本（10 个，按加载序）**：
  1. `models.js`：内置 4 大习惯（阅读/银杏、运动/苍松·橡树·红枫、睡眠/翠竹、平和心态/山樱）、FNV-1a 32-bit 确定性种子 `hashString` 与生长等级公式 `computeGrowthLevel`
  2. `storage.js`：IndexedDB `GroveDayDB` v1（`habits`、`entries`、`meta`）+ `localStorage`（`groveday_local_storage_v1`）回退、无冲突同步合并与 JSON 备份
  3. `sync-gist.js`：私有 Gist（`groveday-forest-sync.json`）双向合并、可选 `groveday-e2ee-v1` 端到端加密与 `applySharedConfig` 接口
  4. `audio.js`：Web Audio 柔和自然种植音效（可静音）
  5. `forest-layout.js`：向心螺旋岛屿坐标布局与云雾边界计算
  6. `forest-canvas.js`：2.5D 高清 Canvas 森林渲染、四时段光影氛围、时光漫步祈愿木牌高亮与纪念明信片 PNG 导出
  7. `timer.js`：轻量倒计时/正计时专注工具
  8. `stats.js`：成长 KPI、月度热力图与近 14 天趋势
  9. `app.js`：工作台主控、实时外部打卡写入接口 `upsertExternalEntry` 与画布局部重绘
  10. `hub-bridge.js`：向 `window.parent.GroveHub` 注册 `groveday`（`getTodaySummary`、`previewEntry`、`upsertExternalEntry`、`applySharedSyncConfig`、`triggerCloudSync`、`onTabVisible`）

### 2.3 子应用 2：燃林（GroveFit，`apps/grovefit/`，`window.GroveFit`）

* **界面与样式**：`apps/grovefit/index.html`、`apps/grovefit/src/css/fit.css`
* **模块化脚本（9 个，按加载序）**：
  1. `models.js`：8 大肌群/分类元数据（`chest`/`back`/`legs`/`shoulders`/`arms`/`core`/`cardio`/`mobility`）、默认身体参数（基准 `80 kg / 180 cm`，支持随时在身体参数弹窗调整）、数据归一化与森屿兼容工具（`hashString`、`computeGroveDayGrowthLevel`、`inferGroveDaySubTag`、`buildGroveDayExerciseEntry`）
  2. `catalog.js`：对齐 Compendium of Physical Activities 的 **86 个精选中文动作库**（胸 10、背 11、腿臀 13、肩 8、手臂 9、核心 9、有氧/HIIT 20、拉伸恢复 6），支持中文/别名/拼音首字母检索与强度 MET 预设
  3. `calorie-engine.js`：科学透明 ACSM METs 热量与时长计算引擎（详见第 3 节）及森屿运动笔记摘要生成器
  4. `storage.js`：IndexedDB `GroveFitDB` v1（`workoutLogs`、`customExercises`、`meta`）+ `localStorage`（`grovefit_fallback_v1`）回退、「上次记录」查询（`getLastExerciseRecord`）、最近常用动作、无冲突同步合并与 JSON 备份
  5. `stats.js`：累计训练天数/月度消耗/总组数/连续活跃周数 KPI、月度 0..4 级热力图、近 14 天消耗趋势与近 30 天部位分布
  6. `crypto.js`：PBKDF2 (120,000 次, SHA-256) + AES-256-GCM 端到端加解密（兼容 `grovefit-e2ee-v1` 与 `groveday-e2ee-v1`）
  7. `sync-gist.js`：私有 Gist（`grovefit-workout-sync.json`）自动发现（最多 5 页）、双向无冲突合并、1600ms 防抖与 `applySharedConfig` 接口
  8. `sync-groveday.js`：双模森屿联动桥接（森间内联直连 `in-app` + 独立模式 `standalone-gist`），严格手动预览与确认，幂等维护 `【燃林】` 摘要段落并完整保留森屿手写笔记
  9. `app.js`：燃林完整交互控制（今日记录、日期补录、动作选择器与快捷组数微调、自定义动作 CRUD、训练统计、森屿确认弹窗及 `window.parent.GroveHub` 注册）

### 2.4 子应用 3：栖页（GroveRead，`apps/groveread/`，`window.GroveRead`）

* **界面与样式**：`apps/groveread/index.html`、`apps/groveread/src/css/style.css`、`apps/groveread/src/css/reader.css`、`apps/groveread/src/css/reader-draw.css`、`apps/groveread/assets/icons/*`
* **模块化脚本（16 个，按加载序）**：
  1. `models.js`：常量（20 MB 上限、5 主题、4 字体、4 划线色、6 森系手绘色 `DRAW_COLORS` / `DRAW_COLOR_ORDER` 与涂画默认参数 `DRAW_DEFAULTS`）、SHA-256（含纯 JS 回退）及森屿兼容公式
  2. `storage.js`：IndexedDB `GroveReadDB` v2（非破坏升级，含 `books`、`bookFiles`、`bookmarks`、`highlights`、`sketches`、`readingLogs`、`meta`）+ `localStorage`/内存回退、手绘涂画 CRUD 与 `deletedSketches` 墓碑合并、JSON 备份与 Markdown 笔记导出（含 `## 手绘涂画` 分章汇总）
  3. `crypto.js`：PBKDF2 (120,000 次, SHA-256) + AES-256-GCM 加解密与大文件安全分块 Base64
  4. `zip.js`：纯 JS ZIP 解析与原生 `DecompressionStream` / RFC 1951 Inflate 回退引擎
  5. `parser-epub.js`：EPUB 2/3 解析（OPF、NCX/NAV、≤35 KB 缩略封面、DOM 严格 XSS 清洗、Blob URL 追踪与销毁）
  6. `parser-txt.js`：BOM + UTF-8 + GB18030/GBK 中文编码自动识别、章节切分与 Markdown 安全转义渲染
  7. `book-engine.js`：统一格式识别、SHA-256 跨设备一致 `bookId` 与 `BookSession` 全书检索/内链接口
  8. `timer.js`：活跃阅读计时器（仅阅读页前台可见且 2 分钟内交互时计时，15 秒落盘，每日达标温柔横幅提示一次）
  9. `stats.js`：阅读 KPI、连续达标天数、月度热力图与近 14 天趋势
  10. `sync-gist.js`：私有 Gist（`groveread-library-sync.json`，保持 `schemaVersion: 1` 向后兼容并增量同步 `sketches`/`deletedSketches`，可选 `groveread-e2ee-v1`）同步与 `applySharedConfig` 接口
  11. `sync-repo.js`：私有 GitHub 仓库（`books/<sha256>.<ext>`）强校验与串行写队列，严控 `private === true` 且单本 `≤20 MB`
  12. `sync-groveday.js`：双模森屿手动联动（森间内联直连 `in-app` + 独立模式 `standalone-gist`）
  13. `reader-draw.js`：书页自由手绘涂画引擎（`window.GroveRead.ReaderDraw`，详见 2.5 节）
  14. `reader-view.js`：沉浸纸书排版（5 主题、宽屏双栏对开纸书、双锚点划线恢复、顶栏 `#r-draw-btn` 涂画开关、4 标签抽屉及「划线笔记」内 `划线批注 | 手绘涂画` 二级胶囊切换与跨章跳转），打开/关闭书籍时自动调用 `hub.setImmersive(true/false)`
  15. `app.js`：书架网格、拖拽导入、云同步（含涂画变更自动触发防抖同步与远端同步后热刷新）与私有书库管理总控；统一跳过子应用独立 `./sw.js` 注册以消除独立打开 404
  16. `hub-bridge.js`：向 `window.parent.GroveHub` 注册 `groveread`（`getTodaySummary`、`applySharedSyncConfig`、`triggerCloudSync`、`openSyncModal`、`openPrivateRepoSync`）

### 2.5 栖页书页手绘涂画引擎（`reader-draw.js` / `reader-draw.css`）

为支持桌面鼠标、iPad Apple Pencil 与手机单指在书页上自然勾画批注且不破坏多端自适应排版，涂画引擎采用**单视口高清画布 + 双层重排锚定**架构：

* **画布与工具集**：
  * 在 `#reader-view` 上叠加单视口 HiDPI `<canvas id="r-draw-canvas">`（`DPR` 上限锁至 `2`，兼顾 Retina 锐度与 iOS Safari 显存安全）；退出涂画时 `pointer-events: none` 零干扰正文，开启涂画后进入 `.reader-draw-active`（平滑隐藏阅读底栏，保持顶栏清晰并屏蔽正文选区/点击翻页）。
  * 三种核心工具：**钢笔**（二次贝塞尔平滑连线，`1..12px`，预设 `1.8 / 3.2 / 6.0px` + 连续滑块）、**荧光笔**（`8..36px`，预设 `12 / 18 / 28px`，`alpha = 0.34`，浅色纸面采用离屏合成 + `mix-blend-mode: multiply` 防重叠发灰，暗色 `dusk`/`night` 切换 `normal`）、**整笔橡皮擦**（线段命中检测 `max(12, strokeWidth/2 + 8)px` 整笔移除并写入 `deletedSketches` 墓碑，支持撤销还原）。
  * **6 色森系色盘 + 自定义取色**：`ink`（森墨，浅色主题 `#2c3e32` ↔ `dusk`/`night` 自动切换暖象牙 `#e8e0d2`）、`cinnabar`（朱砂红）、`pine`（林绿）、`ginkgo`（银杏金）、`indigo`（青黛蓝）、`plum`（梅绯紫），辅以自定义取色器；抬笔后执行 Ramer-Douglas-Peucker 路径抽稀（`epsilon = 1.2px`）压缩云同步体积。
  * **多端输入、iOS 防蓝选与 50 步撤销重做**：基于统一 Pointer Events，支持 Apple Pencil 激活时自动防掌误触、双指在分页模式下横滑翻页 / 滚动模式下纵拖卷动；在 `reader-draw.css` 对画布与 `.reader-draw-active` 正文树强制 `-webkit-touch-callout: none` / `-webkit-user-select: none` / `user-select: none`，并在画布上单独挂载非被动（`{ passive: false }`）`touchstart`/`touchmove`/`gesturestart`/`gesturechange` 与 `selectstart`/`contextmenu`/`dragstart` 拦截配合 `clearBrowserSelection()`（不阻塞 `#r-draw-dock` 交互），彻底根除 iOS Safari 涂画时全页蓝选；内置 50 步 Undo/Redo 栈并与 IndexedDB 实时同步，支持 `Ctrl/Cmd+Z`、`Ctrl/Cmd+Shift+Z`/`Ctrl+Y`（聚焦粗细滑块或取色器时仍生效）与 `Escape` 退出。
  * **可折叠浮动笔盒（`#r-draw-dock`）与显隐胶囊（`#r-draw-hidden-pill`）**：支持一键收起至右下角不遮挡底部涂画区；清空按钮采用无弹窗 2 步内联确认（桌面 `确认清空?`、`≤520px` 窄屏切换紧凑 `确认?` 且豁免笔盒内 `pointerdown` 过早复位以杜绝裁剪与点击偏移）；隐藏笔迹时弹出轻量恢复胶囊。
* **选区与列宽感知四模式跨端重排锚定（Span-Aware + Column-Aware Reflow Anchoring）**：
  * **像素精确快路径（`pagePoints`）**：同一分页/滚动模式、单双栏、字号、行高、页边距及视口尺寸（`±4px` 内）下，直接用归一化坐标 100% 像素级精准还原，且严格按 `layout.pageIndex` 隔离防串页。
  * **跨端四模式语义重排（桌面双栏 ↔ iPad ↔ 手机单栏 / 改字号 / 切滚动）**：落笔时按弧长加密采样覆盖字区（兼容软换行末字邻字校正）与列级片段矩形（`getBlockColumnRect` 避免双栏跨缝合框），智能分类为四种锚定模式：
    1. `highlight`（荧光笔）与 `underline`（钢笔下划线/删除线）：基于实时 `Range(spanStart, spanEnd).getClientRects()` 拆分为多行 `multiSegments`（保留波浪线幅值），跨端折行仍精确锁定同一词句，支持整笔橡皮擦与跳转脉冲；
    2. `enclosure`（圈选/闭环）：实时求解 `spanStart..spanEnd` 可见行并集并限幅于当前栏宽，等比映射 `normSpanPoints`（外溢边距按字号柔和限幅），折行后仍紧贴同一词句且绝不飞出窄屏；
    3. `freehand`（空白处/段后手写批注，含 `blockEdge: 'top'|'bottom'`）与历史无 `kind` 旧笔迹：结合栏宽缩放比（`colScale`）、视口适配缩放（`fitScaleX`/`fitScaleY`）做等比缩放并水平钳制于 `[curCol.left - 6, curCol.right + 6]`，确保手写字群组不失真、不压正文且不溢出 390px 屏幕。
* **管理、同步与导出闭环**：
  * 保持阅读抽屉顶栏 4 标签单行布局不变，在「划线笔记」内新增 `划线批注 | 手绘涂画` 双胶囊子切换，按章节汇总笔数与摘录，支持一键跨章跳转（并触发 1.5s 笔迹脉冲高亮）、显隐切换、删除本章与 2 步确认清空本书。
  * `GroveReadDB` 非破坏升级至 v2 新增 `sketches` 表（`by_bookId` 索引）；私有 Gist 同步保持 `schemaVersion: 1` 无缝向后兼容并按 `updatedAt` + `deletedSketches` 墓碑无冲突合并；全量 JSON 备份（`replace`/`merge`）与单书 Markdown 导出（追加 `## 手绘涂画` 分章摘要）完整覆盖。

---

## 3. 燃林（GroveFit）科学 ACSM METs 热量计算模型

为兼顾**运动科学严谨性**与**日常单手记录效率**，`apps/grovefit/src/js/calorie-engine.js` 采用美国运动医学会（ACSM）标准代谢当量公式，并在每条动作卡片的微调抽屉中透明展示完整计算明细：

$$\text{kcal/min} = \frac{\text{MET} \times 3.5 \times \text{weightKg}}{200}$$

其中体重 `weightKg` 约束在 `[30, 200]` kg（默认基准 `80 kg / 180 cm`，支持在身体参数弹窗中随时调整）。

### 3.1 持续有氧模式（`loadType === 'cardio'`）
* 有效运动时长：`activeMin = durationMin > 0 ? durationMin : sets × defaultDurationMin`（组间休息 `restMin = 0`）。
* 强度系数 `CARDIO_INTENSITY_MOD`：`light = 0.82`、`moderate = 1.00`、`vigorous = 1.22`、`max = 1.42`。
* 有效代谢当量：`effectiveWorkMet = baseMet × intensityMod`。
* **总消耗（Total）**：`effectiveWorkMet × 3.5 × weightKg / 200 × activeMin`（与常见运动手表口径一致，默认主显）。
* **净活动消耗（Net）**：`max(0, effectiveWorkMet - 1.0) × 3.5 × weightKg / 200 × activeMin`（已扣除静息基础代谢 1 MET，支持一键切换查看）。

### 3.2 力量 / 自重 / 静态计时模式（`weighted` / `bodyweight` / `timed`）
* 将训练拆分为**有效做功时间**与**组间维持代谢时间**两段分别计算，避免传统粗略公式高估力量训练热量：
  * 单组做功秒数：`workSecPerSet = max(12, round(reps × secPerRep))`（静态计时 `secPerRep = 1.0`，支持用户手动微调）；
  * 有效做功分钟：`activeMin = (sets × workSecPerSet) / 60`；
  * 组间休息分钟：`restMin = (max(0, sets - 1) × restSecPerSet) / 60`（休息期采用动作专属 `restMet ≈ 1.8–2.5`，反映心率未完全回落的维持代谢）。
* 负荷与强度修正因子 `totalMod = effortMod × STRENGTH_INTENSITY_MOD[intensity]`（`light = 0.85`、`moderate = 1.00`、`vigorous = 1.15`、`max = 1.28`）：
  * **负重动作（`weighted`）**：结合相对体重的负荷偏差 `loadDelta = (loadKg - defaultLoadKg) / max(weightKg × 0.8, 30)` 计算 `loadMod = 1 + clamp(-0.15, 0.35, loadDelta × 0.35)`，乘以单组次数容量修正 `repVolMod = 1 + clamp(-0.08, 0.12, ((reps - defaultReps) / max(defaultReps, 8)) × 0.10)`；
  * **自重 / 静态动作（`bodyweight` / `timed`）**：`effortMod = 1 + clamp(-0.15, 0.25, ((reps - defaultReps) / max(defaultReps, 8)) × 0.18)`。
* 分别计算 `workKcal` 与 `restKcal`（及扣除 1 MET 后的 `netWorkKcal`、`netRestKcal`），汇总得出 `kcal`、`netKcal`、`estimatedMinutes` 与可读中文 `formulaText`。
* **自定义每组固定消耗覆盖**：若用户为自定义动作填写了 `customKcalPerSet > 0`，直接按 `sets × customKcalPerSet` 结算总消耗并扣除对应时段 1 MET 估算净消耗。
* **历史记录稳定性**：用户更新体重后默认仅作用于后续新记录（并可勾选重新计算当前日期），不静默篡改历史日期的消耗记录。

### 3.3 燃林 → 森屿自动树种推断规则
`inferGroveDaySubTag(items)` 在存在非拉伸恢复类动作时优先按主训练动作判定（纯拉伸则直接评估）：
* 全部为有氧类（`exerciseType === 'cardio'`）→ `subTag: 'cardio'` → **苍松（`pine`）**；
* 全部为力量/无氧类（`exerciseType === 'strength'`）→ `subTag: 'strength'` → **橡树（`oak`）**；
* 同时包含力量与有氧 → `subTag: 'mixed'` → **红枫（`maple`）**；
* 用户可在「同步到森屿」预览弹窗中手动覆写树种与写入时长。

---

## 4. 双模实时森屿种树与统一云同步协议

### 4.1 双模森屿种树闭环（严格手动触发）

| 维度 | Mode A：森间内联直连 (`in-app`) | Mode B：独立打开回退 (`standalone-gist`) |
|---|---|---|
| **触发条件** | 燃林或栖页运行在森间外壳内（存在同源 `window.parent.GroveHub`） | 用户直接独立访问 `apps/grovefit/index.html` 或 `apps/groveread/index.html` |
| **预览阶段** | 调用 `hub.previewGroveDayEntry(date, habitId)`，瞬间读取森屿当日已有记录与习惯门槛（零网络请求、离线可用） | 拉取并解密森屿 Secret Gist `groveday-forest-sync.json`（支持 `groveday-e2ee-v1`） |
| **确认写入** | 调用 `hub.syncToGroveDay({ date, habitId, value, subTag, note, ... })` → 写入森屿 `Grove.Storage`、清除当日墓碑、**立即局部重绘 2.5D 森林画布**、触发顶栏森屿脉动徽标与今日总览刷新，并在森屿已配置云同步时自动调用 `GistSync.scheduleSync()` | 再次拉取最新森屿 Gist 防止并发覆盖，仅无损更新 `${date}__exercise` 或 `${date}__reading` 条目并清除对应墓碑，保持其余习惯与历史打卡原样不变，重新加密后 `PATCH` 回 Gist |
| **协议一致性** | 与森屿 100% 共用 FNV-1a 32-bit 种子 `hashString("${id}:${species}")` 与生长公式 `computeGrowthLevel(minutes, threshold)`（`< threshold` 为嫩芽 `0`，`≥ threshold` 为 `clamp(1.0, 2.3, 1.0 + ln(minutes/threshold) × 0.77)` 保留两位小数） | 同左，线缆格式 100% 对齐森屿 `schemaVersion: 1` |

### 4.2 统一云同步中心与三份独立 Secret Gist

* **统一凭据键**：`grovehub_sync_config_v1`（仅存浏览器 `localStorage`，首次启动可自动从既有森屿/栖页/燃林配置平滑继承）。
* **分发与隔离**：保存 Token 与可选暗号时，`hub-bus.js` 同步写入并热推送到三个子应用（Token 未变时保留各自既有 `gistId`/`lastSyncedAt`；Token 变更时重置 `gistId` 以免跨账号串扰；断开时仅清除本机密钥，云端与本地数据完整保留）：
  1. 森屿：`groveday_gist_sync_config_v1` ↔ Secret Gist `groveday-forest-sync.json`（可选加密信封 `groveday-e2ee-v1`）
  2. 燃林：`grovefit_gist_sync_config_v1` ↔ Secret Gist `grovefit-workout-sync.json`（可选加密信封 `grovefit-e2ee-v1`）
  3. 栖页：`groveread_gist_sync_config_v1` ↔ Secret Gist `groveread-library-sync.json`（可选加密信封 `groveread-e2ee-v1`）
* **串行多模块同步**：点击「保存并一键同步全部模块」或「仅立即同步」时，`hub-bus.js` 依次确保三个保活模块就绪并串行执行各自无冲突合并（按 `updatedAt`、删除墓碑与阅读时长取 `max` 合并），实时更新顶栏状态灯与各模块独立状态徽章。
* **栖页私有电子书云书库（第三层，可选）**：在栖页内单独配置 `groveread_repo_sync_config_v1`，指向个人 Private GitHub 仓库 `books/<sha256>.<ext>`；内置串行写队列避免并发 `HTTP 409` 冲突，连接及每次上传/下载/删除/列举前强制校验 `data.private === true` 且单本 `≤ 20 MB`。

---

## 5. 本地存储与安全隐私边界清单

### 5.1 三模块本地数据库（全部支持无痕回退）
| 模块 | IndexedDB 名称 | Object Stores | 自动回退键 |
|---|---|---|---|
| 森屿 | `GroveDayDB` v1 | `habits`、`entries`、`meta` | `groveday_local_storage_v1` |
| 燃林 | `GroveFitDB` v1 | `workoutLogs`、`customExercises`、`meta` | `grovefit_fallback_v1` |
| 栖页 | `GroveReadDB` v2 | `books`、`bookFiles`、`bookmarks`、`highlights`、`sketches`、`readingLogs`、`meta` | `localStorage` + 会话内存 `Map` |

### 5.2 安全与隐私防护清单
| 风险面 | 防护机制 |
|---|---|
| 公开仓库泄露书籍、密钥或个人路径 | Public GitHub Pages 仓库仅存空白源码与脱敏文档；`.gitignore` 排除 `BOOK/`、`book/`、`books/`、电子书扩展名、`*.local.json`、`.env*`、`secrets/`；Token 与暗号仅存本机 `localStorage` |
| 私有电子书库误绑公开仓库 | `apps/groveread/src/js/sync-repo.js` 在连接及每次读写前双节点强校验 `GET /repos/{owner}/{repo}` 返回 `private === true`，非私有仓库硬拦截；单本上限 `20 MB` |
| API 劫持与 Service Worker 越权缓存 | 全部同步模块硬编码 `https://api.github.com`（截断 Gist 原文仅信任 `gist.githubusercontent.com` / `api.github.com`）；`sw.js` 仅缓存同源 `GET`，显式跳过一切跨源请求 |
| 电子书恶意脚本 XSS 与内存泄漏 | `parser-epub.js` 严格剥离 `<script>`/`<iframe>`/`<object>`/`<embed>`/`<link>`/`<style>`、`on*` 事件与 `javascript:` 协议，关闭书籍统一 `URL.revokeObjectURL`；`parser-txt.js` 与 `hub-app.js` 全量 HTML 转义 |
| 本地静态服务路径穿越 | `src/scripts/start-local.ps1` 拒绝盘符绝对路径并验证标准化完整路径以 `$RootWithSep` 开头，越权请求直接返回 `403 Forbidden` |
| 误改动隔离工作区或误推送远端 | 遵循上级工作台红线严禁触碰外部隔离参考工作区；原独立森屿目录已完整合并至 `apps/groveday/` 并清理归档，后续新个人应用/子模块统一归置在本项目目录管理；未经用户明确批准严禁 `git push` |
