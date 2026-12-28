# 森间（GroveHub）· 森屿 × 燃林 × 栖页 个人跨端应用

一款**零成本、零构建、零广告、离线优先**的三合一森系个人跨端 PWA，在同一套温润纸墨森系界面下统一承载 **「森屿」习惯森林**、**「燃林」科学健身记录** 与 **「栖页」离线个人阅读器**，适配桌面宽屏、iPad 横屏与 iPhone 单手使用，并支持一次配置 GitHub 私有云同步与双模实时联动种树。

* **在线访问地址（GitHub Pages）**：https://rootsign1.github.io/GroveHub/
* **项目文档入口**：[AGENTS.md](AGENTS.md) · [HANDOFF.md](HANDOFF.md) · [完整设计与架构蓝图](work/design/design_plan.md) · [2026-12-28 工作日志](work/notes/worklog_2026-12-28.md) · [2026-12-27 工作日志](work/notes/worklog_2026-12-27.md) · [2026-12-26 工作日志](work/notes/worklog_2026-12-26.md) · [验证报告](results/verification_summary.md)

---

## 三大核心模块与统一外壳

### 0. 森间统一外壳（GroveHub）
* **自适应双端导航**：桌面 / iPad（`≥768px`）顶部 54px 分段胶囊切换，iPhone（`<768px`）底部磨砂导航栏 + 完整 `safe-area-inset-*` 适配；栖页进入正文阅读时自动切换为**沉浸全屏模式**，关闭书籍即平滑恢复导航。
* **同源保活切换与今日总览**：三大模块以同源保活 `iframe` 运行，切换零状态丢失（计时器、训练编辑、阅读位置均实时保留）；点击顶栏「今日总览」即可一眼汇总森屿今日新树、燃林今日消耗与栖页今日阅读时长。
* **统一云同步中心**：一次输入仅具 `gist` 权限的 GitHub Token（及可选 AES-256-GCM 端到端加密暗号），即可自动为森屿、燃林、栖页分别维护 3 份独立私有 Gist，无损合并原有历史记录。

### 1. 森屿（GroveDay）· 2.5D 无尽习惯森林 (`apps/groveday/`)
* 每次打卡（阅读、运动、睡眠、平和心态及自定义习惯）都在 2.5D 无尽林地中种下一棵随投入时长动态生长的树（未满门槛长出破土嫩芽，达标长成银杏、苍松、橡树、红枫、翠竹、山樱等专属树种）。
* 支持随手小记挂上枝头**祈愿木牌**、时光漫步重温感悟、晨/昼/昏/夜自动光影氛围、轻量专注计时器、月度热力图与高清森林纪念明信片导出。

### 2. 燃林（GroveFit）· 科学健身动作与消耗记录 (`apps/grovefit/`)
* **科学透明 ACSM METs 热量模型**：基于 `kcal/min = MET × 3.5 × 体重(kg) / 200`，内置 **86 个精选中文动作**（覆盖胸、背、腿臀、肩、手臂、核心、有氧/HIIT、拉伸恢复 8 大分类，支持中文/别名/拼音首字母检索与自定义动作 CRUD）；精确区分持续有氧与力量训练的「有效做功 + 组间维持代谢」，支持负重/次数/组间休息/强度微调、总消耗与净活动消耗口径切换及透明公式明细。
* **极速记录与训练统计**：自动回显「上次记录」参数并支持单手 `-`/`+` 快捷增减组数或时长；内置 4 项 KPI、可点击补录的月度热力图、近 14 天 SVG 消耗趋势图与近 30 天部位分布。
* **智能树种映射与实时种树**：按当日动作自动推断森屿运动树种（纯有氧 → **苍松**，纯无氧/力量 → **橡树**，混合训练 → **红枫**），用户手动预览并确认后一键将时长与动作消耗摘要实时种进森屿（无损保留原有手写笔记）。

### 3. 栖页（GroveRead）· 森系纸书感离线阅读器 (`apps/groveread/`)
* **纯净极简书架与零依赖多格式解析**：无示例书与网络搜书干扰；纯原生 JS 实现 ZIP/RFC 1951 解压、EPUB 2/3（目录、封面压缩、插图、内链与严格 XSS 清洗）、TXT（自动检测 UTF-8 / UTF-16 / GB18030/GBK 中文编码与章节切分）与 Markdown 解析，基于文件 SHA-256 生成跨设备一致 `bookId`。
* **纸书沉浸排版、自由手绘涂画与知识留存**：5 套护眼主题、4 种中文字体、仿真分页（宽屏 `≥900px` 支持双栏摊开纸书 + 中缝阴影）与流畅滚动切换；4 色森系荧光划线、批注、书签、全书检索与单书 Markdown 笔记导出（含手绘涂画分章汇总）。内置**书页手绘涂画笔记**（钢笔、荧光笔与整笔橡皮擦，6 色森系配色含明暗自适应森墨与自定义色盘、50 步撤销重做、iOS Safari 防全页蓝选与 Apple Pencil 防掌误触、双指翻页/滚动、语义选区与列宽感知四模式跨端重排锚定——桌面双栏与手机单栏无缝贴合、侧栏「划线笔记 → 手绘涂画」分章管理跳转，并随 E2EE 私有 Gist 跨端无冲突同步）。
* **温和 20 分钟活跃计时与实时种树**：仅在前台阅读且 2 分钟内活跃时计时（切后台或静置自动暂停）；达标后柔和提示，由用户手动确认后实时向森屿种下每日阅读**银杏树**（未满 20 分钟种下嫩芽）。

---

## 目录结构与工作台规则映射

本项目遵循工作台 [PROJECT_LAYOUT.md](../../../workflows/PROJECT_LAYOUT.md) 归置规范，同时满足 GitHub Pages 与全站 PWA 根目录入口要求：

| 相对路径 | 规范用途 | 说明 |
|---|---|---|
| `index.html`、`manifest.json`、`sw.js` | 根目录 PWA 入口 | 森间三合一外壳主页、PWA 清单与全站离线缓存 Service Worker（`grovehub-cache-v5`，58 条静态项，HTML 3 秒超时网络优先 + 静态资源 SWR） |
| `AGENTS.md`、`README.md`、`.gitignore` | 根目录工程规范 | 工作台接手红线、项目总览与隐私/电子书忽略规则 |
| `src/css/hub.css`、`src/js/hub-bus.js`、`src/js/hub-app.js` | 外壳源码 | 森间自适应导航、同源总线 `window.GroveHub`、今日总览与统一云同步中心 |
| `src/scripts/start-local.{ps1,bat}` | 本地运行脚本 | Windows 零依赖 PowerShell/.NET 本地静态服务器（默认端口 `8766`，回退 `8789`） |
| `assets/icons/` | 统一品牌图标 | 森间矢量图标 `icon.svg`、`apple-touch-icon.png`（180×180）、`icon-512.png`（512×512） |
| `apps/groveday/` | 子应用 1：森屿 | 2.5D 习惯森林完整源码、图标与 `hub-bridge.js` 桥接 |
| `apps/grovefit/` | 子应用 2：燃林 | 科学健身记录（9 个核心/引擎/同步/UI 脚本与 `fit.css`） |
| `apps/groveread/` | 子应用 3：栖页 | 个人森系阅读器（16 个解析/存储/涂画/同步/阅读脚本、三样式表与图标） |
| `work/design/design_plan.md`、`work/notes/` | 设计与工作日志归档 | 统一架构、数据模型、ACSM 公式、同步协议、安全边界与迭代工作日志 |
| `results/verification_summary.md` | 独立验收证据 | 多端视口、功能联动、协议安全与离线缓存验证记录 |

> **目录归置说明**：原独立森屿目录已完整合并至 `apps/groveday/` 并清理归档；后续新个人应用与子模块统一归置在本项目目录集中管理。

---

## 本地运行与 iOS / iPadOS 安装

### 1. Windows 本地运行（零依赖）

* **双击启动**：直接双击 [`src/scripts/start-local.bat`](src/scripts/start-local.bat)，自动启动系统内置 PowerShell/.NET 静态服务并打开默认浏览器（默认端口 `8766`，端口冲突时自动切换至 `8789`）。
* **命令行静默启动**：
  ```powershell
  powershell -NoProfile -ExecutionPolicy Bypass -File .\src\scripts\start-local.ps1 -Port 8766 -NoBrowser
  ```
* 打开 `http://localhost:8766/` 即可体验完整三合一应用（含全站 Service Worker 离线缓存与 IndexedDB 本地持久化）。

### 2. GitHub Pages 零构建部署与 iPhone / iPad 安装

1. 将本仓库空白应用代码部署至任意 **Public GitHub Pages** 仓库（仓库内严禁放入个人 Token、加密暗号或电子书文件）；
2. 在 iPhone / iPad 的 **Safari** 中打开你的森间 GitHub Pages 地址；
3. 点击底部分享按钮 → 选择 **「添加到主屏幕」** → 确认名称 **「森间」** 并点击 **「添加」**；
4. 即可像原生 App 一样独立全屏运行，断网时仍可正常打卡、记录训练并离线阅读本地缓存书籍；在 iPad / iPhone 上可从「文件」App 或隔空投送导入电子书至栖页。

---

## 三层 GitHub 隐私存储与双模联动架构

森间将「应用前端代码」「三大模块结构化记录」「个人电子书二进制本体」物理分层隔离，确保隐私零泄露：

| 层级 | 托管位置 | 存放内容 | 隐私与安全机制 |
|---|---|---|---|
| **第一层：应用前端** | **Public GitHub Pages 仓库** | 仅空白三合一 PWA 静态代码与图标 | 零用户数据、零电子书、零密钥，全球 HTTPS 访问与 PWA 自动更新 |
| **第二层：三模块结构化云同步** | **个人 3 份独立 Secret（私有）GitHub Gist** | `groveday-forest-sync.json`（森屿）、`grovefit-workout-sync.json`（燃林）、`groveread-library-sync.json`（栖页） | 在森间「云同步中心」一次配置仅具 `gist` 权限的 PAT；可选本机 **AES-256-GCM + PBKDF2 (120,000 次)** 端到端加密；凭据仅存当前浏览器 `localStorage`，直连官方 `https://api.github.com` |
| **第三层：电子书云书库（可选）** | **个人 Private（私有）GitHub 仓库** | `books/<sha256>.<ext>`（**单本 ≤ 20 MB**） | 仅在栖页按需配置，建议使用仅授权单仓 `Contents: Read and Write` 的 Fine-grained PAT；连接与每次传输前**强校验 `data.private === true`**，非私有仓库一律硬拦截；超 20 MB 书籍仅存本机离线阅读 |

* **双模森屿联动**：在森间内打开燃林或栖页时，确认同步后直接通过同源总线实时在森屿种树并刷新 2.5D 森林（离线可用，联网自动同步云端）；单独打开子应用页面时则自动回退为直连森屿私有 Gist 手动无损写入。所有跨模块种树均**严格由用户预览确认后触发**，绝不后台静默修改。
* **本地备份兜底**：即使完全不配置 GitHub 云同步，森屿、燃林与栖页均可 100% 本地离线使用，并各自支持 JSON 本地备份导出/导入（栖页另支持单书 Markdown 笔记导出）。

---

## 合法与安全的电子书来源建议（栖页）

栖页坚持纯净私人书架原则，不内置网络搜书或盗版源。推荐通过以下合法无 DRM 渠道获取 EPUB / TXT / Markdown 电子书：

* **Standard Ebooks**（`standardebooks.org`）：高排版品质的英文公版名著精校 EPUB。
* **Project Gutenberg**（`gutenberg.org`）：涵盖多语种的经典公版电子书库（EPUB / UTF-8 TXT）。
* **维基文库（Wikisource）** 与 **中国哲学书电子化计划（ctext.org）**：中文古典文献、史书与已入公版领域的中文名著。
* **正版无 DRM 书店、高校/公共图书馆数字资源及个人 Markdown / TXT 学习笔记**。
