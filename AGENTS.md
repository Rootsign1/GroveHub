# 森间（GroveHub）项目工作台入口

本项目位于个人 AI 工作台的 `projects/CasualWork/APP/` 目录，已按工作台 [PROJECT_LAYOUT.md](../../../workflows/PROJECT_LAYOUT.md) 规范组织，接入上级[工作台规则](../../../AGENTS.md)与[项目索引](../../../memory/PROJECTS.md)。

「森间 · GroveHub」是将 **森屿（GroveDay）习惯森林**、**燃林（GroveFit）科学健身记录** 与 **栖页（GroveRead）离线个人阅读器** 融合于同一套森系纸书美学下的三合一零构建个人跨端 PWA。

## 新对话接手必读顺序

1. 先读 [README.md](README.md)（三合一产品概览、目录映射、本地运行、统一云同步与隐私分层说明）。
2. 再读 [work/design/design_plan.md](work/design/design_plan.md)（森间统一外壳协议、森屿 / 燃林 / 栖页模块设计、ACSM METs 热量模型、双模实时种树与统一云同步架构及安全边界）。
3. 核对 [results/verification_summary.md](results/verification_summary.md)（如已生成）、[HANDOFF.md](HANDOFF.md)、最新工作日志（如 [work/notes/worklog_2026-12-28.md](work/notes/worklog_2026-12-28.md)、[work/notes/worklog_2026-12-27.md](work/notes/worklog_2026-12-27.md) 与 [work/notes/worklog_2026-12-26.md](work/notes/worklog_2026-12-26.md)）与当前仓库状态（`git status -sb`）。

## 关键架构与维护红线

1. **零构建、零依赖纯前端 PWA 架构**：
   - 全站运行在原生 HTML5 + CSS3 + 模块化 Vanilla JS 上：
     - 根目录外壳：`window.GroveHub`（`src/js/hub-bus.js`、`src/js/hub-app.js`、`src/css/hub.css`），通过同源保活 `iframe` 承载三个独立子应用；
     - 森屿：`apps/groveday/`（`window.Grove` + IndexedDB `GroveDayDB` v1 + 2.5D Canvas）；
     - 燃林：`apps/grovefit/`（`window.GroveFit` + IndexedDB `GroveFitDB` v1 + ACSM METs 科学热量引擎）；
     - 栖页：`apps/groveread/`（`window.GroveRead` + IndexedDB `GroveReadDB` v2 + 16 个模块化脚本，含纯 JS ZIP / RFC 1951 Inflate / EPUB 2&3 / GB18030 TXT / Markdown 解析与双层重排锚定书页手绘涂画引擎）。
   - **严禁引入 Node/npm/打包器或任何外部 CDN 依赖**，确保 Windows 本地双击即可运行，且可零构建部署至 GitHub Pages（全部资源引用严格采用相对路径，禁止破坏子路径部署的前导 `/`）。

2. **根目录入口与 Service Worker 缓存维护红线**：
   - `index.html`、`manifest.json`、`sw.js` 必须保留在项目根目录，保证 GitHub Pages 访问及 Service Worker 全站作用域生效。
   - **统一缓存归口**：仅由根目录 `src/js/hub-app.js` 注册 `./sw.js`；三个子应用（含栖页独立打开时）统一跳过各自子应用 Service Worker 注册，避免作用域冲突与独立访问 404。
   - **`sw.js` `ASSETS` 同步红线**：任何涉及根目录静态资源（`src/css/hub.css`、`src/js/hub-*.js`、`assets/icons/*`）或 `apps/groveday/`、`apps/grovefit/`、`apps/groveread/` 内运行时 HTML / CSS / JS / 图标文件的新增、重命名、删除或路径变更，**必须同步更新** `sw.js` 的 `ASSETS` 静态清单（且严禁把 `*.md`、`work/`、`results/`、`src/scripts/`、`BOOK/` 写入 `ASSETS`），并递增 `sw.js` 的 `CACHE_NAME` 版本号（当前为 `grovehub-cache-v5`，共 58 条静态项，下次修改递增为 `grovehub-cache-v6`）。
   - `sw.js` 仅缓存同源 `GET` 静态资源（HTML/导航采用 3000ms 超时网络优先 + 离线回退，静态子资源 `.js/.css/.svg/.png/.json` 采用当前缓存 Stale-While-Revalidate），`activate` 时清理全部非当前 `CACHE_NAME` 的旧缓存（含历史 `groveread-cache-*` / `groveday-cache-*`），**严禁拦截或缓存跨源请求（尤其是 `https://api.github.com` 与 `https://gist.githubusercontent.com`）**。

3. **最高优先级隐私与安全红线**：
   - **公开仓库仅存空白应用源码**：仓库中**严禁提交任何个人 GitHub Token、E2EE 暗号、电子书文件（EPUB/PDF/MOBI/AZW3/TXT）、真实习惯/训练/阅读记录、批注笔记或本机个人绝对路径**（文档内仅使用相对路径）。
   - **统一云同步凭据本地化与三份独立 Secret Gist**：同步中心（`grovehub_sync_config_v1`）及各子应用凭据仅保存于当前浏览器 `localStorage`，严禁写入任何 Gist 或仓库载荷；三个模块分别使用各自独立的私有（Secret）Gist（`groveday-forest-sync.json`、`grovefit-workout-sync.json`、`groveread-library-sync.json`），互不覆盖历史。
   - **栖页私有电子书仓库强校验**：通过 `apps/groveread/src/js/sync-repo.js` 连接、上传、下载、列举或删除电子书前，必须通过 `verifyPrivateRepo()` 校验目标仓库 `data.private === true`，非私有仓库一律硬拦截拒绝；单本电子书大小严格限制 `≤ 20 MB`，超大书籍仅留本机离线缓存。
   - **API 白名单**：所有同步与桥接模块仅直连官方 `https://api.github.com`（及受信任的 `https://gist.githubusercontent.com/` 截断 Gist 原文），严禁加入第三方中转或允许通过 URL 参数重定向 API 地址。
   - **严格手动确认的森屿种树联动**：燃林与栖页向森屿写入运动/阅读记录（无论走森间内联实时直连 `window.parent.GroveHub` 还是独立模式私有 Gist 回退），均必须**严格手动触发**（用户弹窗预览并确认后才写入 `${date}__exercise` 或 `${date}__reading`），绝不后台自动改写，且必须无损保留森屿既有其他习惯、历史打卡、手写笔记与设置。
   - **统一项目目录与外部隔离工作区红线**：原独立森屿目录已完整合并至 `apps/groveday/` 并清理归档；**后续新个人应用与子模块统一归置在本项目目录（`apps/<subapp>/`）集中管理**。同时严格遵循上级工作台隔离红线，**严禁对任何外部只读参考工作区执行写、改、删、移动、重命名或可能改写 `.git/index` 的命令**。
   - **未经用户明确批准严禁 `git push`**：任何情况下不得擅自向远端推送；获批推送前必须复核暂存文件、确认无隐私/书籍/个人路径泄露并核验目标仓库可见性。

4. **产品纯粹性与前端工程防踩坑约定**：
   - **纯粹零示例数据**：森屿、燃林（除内置 86 个标准动作参考库外）、栖页首次打开均呈宁静纯净状态，不预置虚假训练日志、虚假打卡树或示例电子书；不内置在线找书/盗版搜索或广告推荐流；温和正向鼓励，无惩罚机制。
   - **前端防踩坑红线**：
     - 组件子树内原生标签重置必须使用零优先级 `:where(...)`（避免覆盖单类按钮样式）；
     - 全局或容器级事件监听调用 `.contains(e.target)` 前必须先校验 `e.target instanceof Node`；
     - 段首缩进容器内的 `inline-block` 伪元素必须显式声明 `text-indent: 0`；
     - 顶栏/底栏胶囊与标签一律设置 `white-space: nowrap; flex-shrink: 0`，全面适配 `env(safe-area-inset-*)`，杜绝移动端横向溢出与嵌套双重安全区留白；
     - 全局快捷键（如 `Ctrl/Cmd+Z`）区分文本输入控件与 `range`/`color` 等工具控件，避免调节滑块/色盘后撤销失效；390px 窄屏内联 2 步确认按钮须控制展开宽度并豁免同容器内 `pointerdown` 过早复位，防止按钮裁剪与相邻点击偏移；
     - iOS Safari 画布涂画须在画布上绑定非被动（`passive: false`）`touchstart`/`touchmove` `preventDefault()` 配合 `-webkit-touch-callout: none` 与 `selectstart`/`contextmenu` 拦截（且不阻断浮动笔盒交互），跨设备重排锚定须结合语义选区 `Range.getClientRects()`、列宽等比缩放与软换行邻字校验。

5. **改后必验证**：
   - 任何源码或静态清单改动后，执行 `node --check` 校验修改的 JS 文件，验证 `sw.js` `ASSETS` 与磁盘运行时文件 100% 匹配，校验 `manifest.json` 合法性及隐私脱敏扫描，并通过 `src/scripts/start-local.ps1 -Port 8766 -NoBrowser` 启动本地静态服务，确认桌面端、iPad 横屏与手机端均无控制台报错、无 404 且双模联动与离线缓存正常。
