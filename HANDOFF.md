# 森间（GroveHub）项目交接说明

## 目标与分支

- **目标、输入和预期交付物**：
  - 将个人习惯森林 **「森屿 · GroveDay」**、科学健身记录 **「燃林 · GroveFit」** 与离线纸书阅读器 **「栖页 · GroveRead」** 整合为同一套温润森系美学下的零成本、零构建、零广告三合一跨端 PWA **「森间 · GroveHub」**，适配桌面宽屏、iPad 横屏与 iPhone 单手使用，支持统一 GitHub 私有云同步与离线可用双模实时种树联动。
  - **六项核心架构与产品落地**（详见 [work/design/design_plan.md](work/design/design_plan.md)）：
    1. **统一外壳与同源保活调度（`window.GroveHub`）**：桌面/iPad（`≥768px`）顶部 54px 分段胶囊导航，iPhone（`<768px`）底部磨砂导航栏 + 完整 `safe-area-inset-*` 适配；三大子应用以同源保活 `iframe` 运行零状态丢失；栖页进入正文阅读自动触发 `body.hub-immersive` 隐藏外层导航；内置「今日总览」实时聚合与「统一云同步中心」。
    2. **森屿（`apps/groveday/`，`window.Grove`）**：从历史项目无损迁入 2.5D 无尽习惯森林（IndexedDB `GroveDayDB` v1 + `localStorage` 回退）、专注计时、祈愿木牌时光漫步、纪念明信片与私有 Gist 同步；新增 `hub-bridge.js` 向 `GroveHub` 暴露 `getTodaySummary`、`previewEntry`、`upsertExternalEntry`、`applySharedSyncConfig`、`triggerCloudSync`、`onTabVisible`，嵌入外壳时跳过重复 SW 注册。
    3. **燃林（`apps/grovefit/`，`window.GroveFit`）**：零示例数据纯净启动；内置 **86 个中文标准健身动作**（覆盖胸/背/腿臀/肩/手臂/核心/有氧 HIIT/拉伸恢复 8 大类）与自定义动作 CRUD；透明 **ACSM METs 科学热量模型**（`kcal/min = MET × 3.5 × weightKg / 200`，区分持续有氧与力量有效做功 + 组间维持代谢 `restMet`，支持总消耗/净活动消耗双口径切换与每组固定消耗覆盖）；支持「上次记录」参数回显、月度热力图（点击补录）、近 14 天 SVG 消耗趋势图与近 30 天肌群分布；自动判定运动树种（有氧→苍松 `cardio` / 力量→橡树 `strength` / 混合→红枫 `mixed`）。
    4. **栖页（`apps/groveread/`，`window.GroveRead`）**：完整迁入零依赖纯 JS ZIP/RFC 1951 Inflate/EPUB 2&3（含 XSS 清洗）/GB18030 TXT/Markdown 解析器、SHA-256 跨设备一致 `bookId`、5 主题与 iPad 双栏对开纸书、4 色划线批注、Markdown 笔记导出、20 分钟活跃计时与私有 GitHub 仓库书库（单本 `≤20 MB`，双节点强校验 `private === true`）；新增 `hub-bridge.js` 与沉浸全屏切换。
    5. **双模严格手动确认种树**：燃林与栖页在森间内通过 `window.parent.GroveHub` 实现**离线可用实时种树**并即时刷新 2.5D 森林与今日总览（燃林幂等维护 `【燃林】` 摘要段落且无损保留森屿手写笔记）；独立访问子应用时无缝回退至协议级私有 Gist（`groveday-forest-sync.json` / `groveday-e2ee-v1`）手动预览写入，绝不后台静默改写。
    6. **统一云同步中心与全站唯一 PWA 缓存**：`grovehub_sync_config_v1` 仅存浏览器 `localStorage`，一次配置即可分发并串行同步 3 份独立 Secret Gist（`groveday-forest-sync.json`、`grovefit-workout-sync.json`、`groveread-library-sync.json`，支持可选 PBKDF2 120,000 + AES-256-GCM 端到端加密）；根目录唯一 `sw.js`（`grovehub-cache-v2`）统一缓存全站 **56** 条相对路径静态项并自动清理旧缓存，显式放行一切跨源请求（不拦截 `https://api.github.com`）。
- **当前可编辑源、已验收交付物和验证证据的相对路径**：
  - 根目录 PWA 与工作台入口：`index.html`、`manifest.json`、`sw.js`（`grovehub-cache-v2`）、`.gitignore`、`AGENTS.md`、`README.md`、`HANDOFF.md`
  - 外壳样式与总线脚本：`src/css/hub.css`、`src/js/hub-bus.js`、`src/js/hub-app.js`
  - 统一品牌图标：`assets/icons/{icon.svg,apple-touch-icon.png,icon-512.png}`
  - Windows 零依赖本地启动脚本：`src/scripts/start-local.ps1`、`src/scripts/start-local.bat`
  - 森屿子应用：`apps/groveday/{index.html,src/css/style.css,src/js/*.js,assets/icons/*}`（10 个模块化脚本，含 `hub-bridge.js`）
  - 燃林子应用：`apps/grovefit/{index.html,src/css/fit.css,src/js/*.js}`（9 个模块化脚本）
  - 栖页子应用：`apps/groveread/{index.html,src/css/{style,reader}.css,src/js/*.js,assets/icons/*}`（15 个模块化脚本，含 `hub-bridge.js`）
  - 架构设计蓝图：`work/design/design_plan.md`
  - 独立验收报告：`results/verification_summary.md`
- **仓库、分支与推送状态**：
  - 本地 Git 仓库位于项目根目录（`.git`，主分支 `main`）；经用户创建并授权，远端 `origin` 已切换至全新统一公开仓库 `https://github.com/Rootsign1/GroveHub.git`（GitHub Pages 线上地址：`https://rootsign1.github.io/GroveHub/`），原独立阅读器远端仓库 `https://github.com/Rootsign1/GroveRead.git` 保持原样未改动。
  - 燃林默认基准身体参数已按用户设置更新为 `80 kg / 180 cm`（`weightConfirmed: true`），`sw.js` 已递增至 `grovehub-cache-v2`，全仓隐私脱敏扫描通过，待总控统一提交并推送至 `origin/main` 后完成线上发布核验。
  - 原独立森屿目录（`../GroveDay_Program`）已完整保留为合并前的只读历史存档（含原 `.git`），并在其 `HANDOFF.md` 顶部标注已归并至本目录 `apps/groveday/`。
- **同步状态与本机独有材料**：
  - 目录内置 `.gitignore` 严格排除 `BOOK/`、`book/`、`books/`、`*.epub`、`*.pdf`、`*.mobi`、`*.azw3`、`*.txt`、`*.local.json`、`.env*`、`secrets/`，本机个人电子书（位于本地 `BOOK/` 目录）与个人同步凭据均保持未追踪状态，绝不进入代码仓库。

## 执行与协作记录

- **总控协调与多角色并行交付（零重叠文件所有权 + 独立验收闭环）**：
  - `migrate-apps`：无损迁移森屿与栖页至 `apps/groveday/`、`apps/groveread/`，清理根目录旧阅读器源码，新增双端 `hub-bridge.js`、子应用 SW 防冲突守卫与 `hub-immersive` 切换，保留 `../GroveDay_Program` 只读存档。
  - `hub-shell`：实现根目录统一外壳 `index.html`、`src/css/hub.css`、`src/js/hub-bus.js`、`src/js/hub-app.js`（自适应顶/底导航、保活 iframe 懒挂载与空闲预加载、今日总览、统一云同步中心与根 SW 注册）。
  - `fit-core`：实现燃林核心层 `apps/grovefit/src/js/{models,catalog,calorie-engine,storage,stats}.js`（86 动作库、ACSM METs 热量引擎、IndexedDB `GroveFitDB` v1 + 回退、上次记录回显与统计计算）。
  - `fit-sync`：实现燃林加密与同步层 `apps/grovefit/src/js/{crypto,sync-gist,sync-groveday}.js`（PBKDF2/AES-256-GCM、独立私有 Gist `grovefit-workout-sync.json` 与双模森屿无损桥接）。
  - `fit-ui`：实现燃林界面与总控 `apps/grovefit/{index.html,src/css/fit.css,src/js/app.js}`（纯净空状态、单手快捷微调、动作选择器、自定义动作 CRUD、训练统计与森屿确认弹窗）。
  - `pwa-infra-docs`：设计并生成统一森间矢量图标与 4× 超采样抗锯齿 PNG（`180×180` / `512×512`）、`manifest.json`、全站 56 项 `sw.js`（`grovehub-cache-v1`）、更新本地启动脚本、`.gitignore`、`AGENTS.md`、`README.md`、`work/design/design_plan.md`、`HANDOFF.md`，并同步更新工作台项目索引与 `modules/app-design/` 经验沉淀。
  - `verifier`（独立只读验收）：全量静态/PWA/隐私审计 + 真实无头 Chrome 三视口（`1280×800` / `1024×768` / `390×844` + 独立燃林）端到端测试与 18 张全窗截图人工目视审查；首轮精准定位 4 项问题交由 `fit-ui` 与 `migrate-apps` 修复，二轮全量 **106 / 106** 通过并输出 `results/verification_summary.md`。

## 本轮改动

- **全新三合一应用整合与「燃林」从 0 到 1 研发**：
  - 新增统一外壳（`index.html`、`src/css/hub.css`、`src/js/{hub-bus,hub-app}.js`）与统一品牌图标（`assets/icons/{icon.svg,apple-touch-icon.png,icon-512.png}`）。
  - 迁入森屿（`apps/groveday/`）与栖页（`apps/groveread/`）并接入同源 `window.GroveHub` 实时种树与统一同步中心。
  - 全新构建燃林（`apps/grovefit/`，9 个零依赖模块化脚本 + `fit.css` + 86 个标准动作库 + ACSM METs 热量模型）。
  - 更新全站唯一 Service Worker（`sw.js` 升级为 `grovehub-cache-v2`，56 条静态清单 100% 匹配磁盘运行时文件）、`manifest.json`（`森间 · 森屿 × 燃林 × 栖页`）、燃林基准身体参数（`80 kg / 180 cm`）、本地静态服务脚本（支持目录 `index.html` 解析与严格 403 防穿越；修复中文 Windows 编码兼容性：`start-local.bat` 纯 ASCII 无 BOM + CRLF、`start-local.ps1` UTF-8 with BOM + CRLF + UTF-8 控制台输出与中文标题）与全套架构/交接文档，并将本地 `origin` 指向 `https://github.com/Rootsign1/GroveHub.git`。
  - 沉淀跨项目新经验至工作台 `modules/app-design/HANDBOOK.md`（第 4 节防踩坑表）与 `modules/app-design/READING.md`，同步刷新 `memory/PROJECTS.md`。

## 验证证据与未验证事项

- **已验证事项（详见 [results/verification_summary.md](results/verification_summary.md)）**：
  - **静态、PWA 与隐私审计（0 问题）**：全站 **37 / 37** 个 JS 文件 `node --check` 通过；`sw.js`（`grovehub-cache-v1`）**56** 条 `ASSETS` 与磁盘 **55** 个运行时文件 100% 双向匹配（0 缺失、0 多余、跳过跨源请求）；`manifest.json` 合法，PNG 实测 `180×180` 与 `512×512` 清晰抗锯齿；`start-local.ps1` AST 0 错误且具备严格 403 路径穿越守卫；子应用 SW 在 Hub 模式下正确跳过；全仓 0 外部 CDN、0 前导 `/` 静态路径、0 本机绝对路径、0 密钥/电子书泄露，`BOOK/` 未被追踪且保持原样。
  - **真实 Chrome 三视口 E2E 与人工视觉审查（106 / 106 断言全绿）**：
    - `1280×800` 桌面端、`1024×768` iPad 横屏、`390×844` iPhone 竖屏及独立 `apps/grovefit/index.html` 全程 **0 console error、0 未捕获异常、0 HTTP 404/5xx、0 横向溢出**，18 张全窗截图逐张人工复核无遮挡、无裁剪、无重叠。
    - **燃林核心与公式校验**：空状态 0 假数据、70 kg 体重持久化、`-`/`+` 快捷步进与微调抽屉实时计算与独立 ACSM METs 公式 100% 精确一致、纯无氧→橡树 / 混合→红枫自动判定、自定义动作重载持久化、昨日「上次记录」回显、4 KPI / 等高热力图点击跳转 / 零重叠 14 天 SVG 柱图 / 30 天部位分布全部通过。
    - **双模实时联动与沉浸模式**：燃林确认同步后无需刷新在森屿种下红枫且二次同步无损保留手写句子（`【燃林】` 不重复）；栖页导入读物进入双栏阅读自动 `hub-immersive` 隐藏导航、关闭即恢复，并实时种下银杏树；「今日总览」准确呈现三模块实时数据与 `completed` 绿色状态芯片。
    - **统一云同步与加密安全门禁**：测试 PAT/暗号准确分发至 `grovehub_sync_config_v1` 与三子应用配置键，串行生成 3 份独立 `public: false` 密文 Gist；真实 Web Crypto PBKDF2 + AES-256-GCM 加解密、错暗号拒绝与跨模块解密 100% 一致；`GroveRead.RepoSync` 对 `private: false` 公开仓库硬拦截生效。
- **未验证事项与边界说明**：
  1. **真实 iPhone / iPad Safari「添加到主屏幕」冷启动与离线缓存**：需发布至 HTTPS（GitHub Pages）后在真机实测主屏图标、底部导航安全区手势与断网冷启动。
  2. **用户真实 GitHub 账号线上 API 联调**：统一云同步与私有书库在沙盒内采用真实 Web Crypto + Mocked `fetch` 验收，尚未在用户真实 GitHub 账号下执行三份真实 Secret Gist 与 Private Repo 读写实测。
  3. **Windows 沙盒外双击 `src/scripts/start-local.bat` 实跑**：沙盒内核限制 `.NET HttpListener` 端口绑定，E2E 使用本地临时 Node 静态服务；普通桌面环境下双击 `.bat` 的实际端口绑定与浏览器拉起待本机首次启动确认。
  4. **线上发布与 SHA 核验**：本地 `origin` 已指向 `https://github.com/Rootsign1/GroveHub.git`，全仓隐私扫描通过，待总控统一提交推送并执行 `git ls-remote` 核验远端提交 SHA。

## 可复用的修正（沉淀经验）

1. **多应用合一保活外壳与单安全区规则**：使用同源保活 `iframe` 承载子应用时，子应用需在检测到 `window.parent.GroveHub` 时添加 `body.in-hub` 样式类关闭自身顶部安全区留白与重复独立云同步按钮，并跳过各自子应用 Service Worker 注册，由根目录唯一 `sw.js` 统一管理缓存，避免双重安全区留白与 SW 作用域冲突。
2. **日历热力图空位占位格禁设 `aspect-ratio`**：月度日历 CSS Grid 中前置空位 `.hm-pad` 若使用 `aspect-ratio: 1 / 0.85` 而日期格 `.hm-cell` 用 `min-height: 44px`，宽屏下首行会被空位格撑高至 103px；应统一对 `.hm-pad` 与 `.hm-cell` 使用一致的 `min-height`（桌面 `44px`、窄屏 `38px`）保证全月等高。
3. **SVG 趋势图目标参考线标注防碰撞避让**：柱状图右侧放置目标文字容易与最右列（如「今日」）柱顶数值重叠；应将目标标注封装为左置半透明背景 pill 徽章，并与所有柱顶数值包围盒做碰撞检测避让（同时预留充足顶部内边距）。
4. **390px 窄屏多控件浮动底栏宽预算**：在 `390×844` 移动端下，包含 5 个以上按钮/下拉框的浮动底栏（如森屿 `.stage-bottom-dock`）需在 `@media (max-width: 480px)` 下显式收紧内外边距、字号与下拉最大宽度，确保总宽严格落入 `374px` 安全区内零裁剪。
5. **子目录迁移历史文档的全仓隐私扫描**：合并既有项目迁入 `apps/<subapp>/` 时，必须连同迁入的子应用 `HANDOFF.md` / `README.md` 一并纳入全仓递归正则脱敏扫描，杜绝子目录残留旧本机绝对路径。
6. **中文 Windows `.bat` / PowerShell 5.1 编码规范**：在 CP936 环境下，`cmd.exe` 执行 `chcp 65001` 后读取含非 ASCII UTF-8 字符或 LF 换行的 `.bat` 会错位跳入多字节中间触发“不是内部或外部命令”；同时 PowerShell 5.1 默认按 ANSI/GBK 解析无 BOM `.ps1`。因此 `.bat` 必须严格采用 **纯 ASCII、无 BOM、CRLF (`\r\n`)**，`.ps1` 必须保存为 **UTF-8 with BOM (`EF BB BF`) + CRLF (`\r\n`)** 并在脚本顶部设置 `[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)` 及 `$Host.UI.RawUI.WindowTitle`。
7. **既有已固化的前端工程守卫**：组件子树原生标签重置用 `:where(...)`、全局事件调用 `.contains(e.target)` 前校验 `e.target instanceof Node`、首行缩进容器内 `inline-block` 伪元素显式声明 `text-indent: 0`、私有仓库二进制上传坚持双节点 `private === true` 强校验与串行写队列。

## 下一步

1. **完成远端推送与 GitHub Pages 核验**：提交并推送至 `https://github.com/Rootsign1/GroveHub.git`（必要时透传本地系统代理）并用 `git ls-remote` 校验 SHA，在仓库 Settings → Pages 开启 `main / root` 发布 `https://rootsign1.github.io/GroveHub/`。
2. **本机与真机联调**：
   - Windows 本机双击 `src/scripts/start-local.bat` 验证默认 `8766` 端口启动、三模块保活切换与双模实时种树。
   - 上线后在 iPhone / iPad Safari 打开 `https://rootsign1.github.io/GroveHub/` 并「添加到主屏幕」安装「森间」，在顶栏「云同步中心」一次配置 `gist` PAT（及可选加密暗号），验证森屿/燃林/栖页 3 份独立 Secret Gist 自动发现合并及栖页私有电子书库拉取。
3. **新对话接手顺序**：先读本 `HANDOFF.md`、[AGENTS.md](AGENTS.md) 与 [work/design/design_plan.md](work/design/design_plan.md)；任何静态资源增删改必须同步更新 `sw.js` `ASSETS` 并递增 `CACHE_NAME`（下次递增至 `grovehub-cache-v3`）。
