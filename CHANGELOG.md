# 更新日志 (Changelog)

所有关键架构升级、重大修复与功能更新均记录于此。

---

## [v2.0.8] - 2026-12-08

### ⚡ 大库冷启动秒开修复（~5 分钟 ➔ 亚秒级）

* **消除 FTS5 启动全表扫描**：将 `schema/seed.rs` 启动检查中的 `SELECT COUNT(*) FROM book_paragraphs / book_fts / reading_libraries` 改为 `SELECT EXISTS(SELECT 1 ... LIMIT 1)`，彻底避免启动时遍历 200MB+ FTS5 虚表数据页。
* **增量迁移版本门控**：`schema/mod.rs` 引入 `PRAGMA user_version = 2` 版本门控，仅在首次升级执行 `ALTER TABLE` / `json_array_length(chapters_json)` 回填与建索引，后续冷启动零多余磁盘扫描。

---

## [v2.0.7] - 2026-12-08

### 🚀 极致瘦身、首屏拆包与全链路性能优化

* **代码库深度瘦身（-40.7%）**：全仓库净删 198 个冗余文件、23,024 行代码，前端 `audio-tts`、`reader`、`reader-controls`、`copilot`、`reader-sidebar`、`bookshelf`、`notes`、`discovery`、`search-stats` 全面去重整合，并引入 `ReaderRenderContext` 消除 25+ Props 跨层透传。
* **首屏与包体优化**：`pdfDocumentCache` 改为按需动态加载 `pdfjs-dist` 并拆出 `vendor-pdf` 独立分包，首屏最大 JS Chunk 由 757 kB 降至 296 kB（-61%，0 超限告警），CSS 体积由 158 kB 降至 82 kB（-48%）；KTV 朗读状态更新节流至 ≤15Hz，大幅降低重渲染开销。
* **后端配置、SQLite 与检索加速**：`config/` 改为 `serde_json` 映射消除四重样板；`sanitizer.rs` 繁简转换升级为 `OnceLock<HashMap>` `O(1)` 查表；SQLite 启用 32 MB 页缓存、64 MB `mmap`、`temp_store=MEMORY`、满额 6 连接复用及 `idx_highlights_book_ch` 复合索引；发布配置启用 `opt-level = "z"` + `lto = "fat"` + `strip = true`。

---

## [v2.0.6] - 2026-12-05

### 🛡️ 安全加固、解析引擎与音频交互修复

* **全链路安全加固**：收紧 Android WebView 权限与 `network_security_config.xml` 明文限制；后端收紧 CORS 来源白名单、增加非回环监听缺失 `ADMIN_TOKEN` 告警，强化外链 URL 与 DNS 解析 SSRF 校验及路径边界防护。
* **EPUB/MOBI 解析与章节独立存储**：增强 EPUB NAV/NCX 目录层级识别与按锚点切分章节能力；新增 `book_repo/chapters.rs` 独立章节表同步存储与按需读取，优化大书读取与缓存清理性能。
* **前端 TTS 无缝播放与动效降级**：修复 `gaplessAudioDeck` 单实例播放约束与保活/合成逻辑，补全单元测试；新增 `motionHelpers.ts` 支持 View Transitions 与墨水屏/减弱动效模式优雅降级。

---

## [v2.0.5] - 2026-11-30

### ⚡ 首屏渲染稳定性优化

* **WebFont 异步非阻塞加载**：将 `frontend/index.html` 中外部中文字体样式表（LXGW WenKai / Noto Serif SC）改为 `media="print" onload="this.media='all'"` 异步加载并提供 `<noscript>` 回退，彻底避免外网或弱网环境下 CDN 超时阻塞首屏渲染导致长时间白屏。

---

## [v2.0.4] - 2026-11-29

### 🏗️ 全局架构降熵、规范化归一与防回归门禁

#### 1. 后端严格四层边界与基础设施归一
* **严格单向分层**：将 HTTP 文件流与 RFC 7233 Range 解析从 `infra/storage` 剥离至 `transport/file_response.rs`，彻底清除 `infra -> axum` 依赖倒置与 `book_handler` 中的重复 Range 实现；从 `AppState` 移除 `pub db` 并消除 `tts_handler` 内联 SQL。
* **单一权威基础设施**：建立 `infra/http.rs` 统一管理 7 个模块的出站 `reqwest::Client` 与代理配置（支持运行时代理热更新）；将 `ADMIN_TOKEN` 等环境变量与脱敏配置输出收敛至 `config/`；抽离 `services/export_service.rs` 与统一 HTML 实体解码。
* **零警告与巨石拆解**：彻底移除 crate 级 `#![allow(dead_code, unused_imports)]` 并实现零编译警告、零生产 `.unwrap()`/`.expect()`；将全部 6 个超 400 行核心模块（`schema`、`book_repo`、`search_repo`、`upload_service`、`epub`、`html_converter`）按高内聚职责拆分为深子模块。

#### 2. 前端单一入口、零循环依赖与契约归一
* **彻底清零冲突与循环**：消除全部 8 个 `features/*` 目录下的 `index.ts`/`index.tsx` 同名冲突；合并双 Store 目录至唯一 `frontend/src/stores/`；通过 `ttsStopBridge` 与 `shared/` 下沉，将 12 条文件级循环依赖、1 条三特性循环依赖及全部分层倒置全部清零。
* **契约与存储统一**：统一 Markdown 导出与 LifeOS 同步至 `shared/api/exportApi.ts`，清除重复 API、重复下载实现、重名类型定义与历史垫片；清除 `ReaderMainStage` 全部 18 处 `any` 类型逃逸。
* **历史冗余清理**：移除已废弃的 `ui_prototype.html`、`FRONTEND_OPTIMIZATION_PROMPT.md` 与 `FRONTEND_ARCHITECTURE.md`。

#### 3. 可执行防回归体系与 CI 门禁
* **自动化架构守卫**：新增 `scripts/arch_check.py --strict`（61 → 0 违规）及 `.github/workflows/ci.yml` 持续集成门禁。
* **全栈测试补齐**：新增后端 Axum HTTP 契约集成测试（`backend/tests/api_contract.rs`）与前端零依赖 `node:test` 单元测试（`frontend/tests/core.test.ts`），可通过 `make check` 一键执行。

---

## [v2.0.3] - 2026-10-21

### 🚀 平台生态扩展与单文件纯静态化

#### 1. Windows on ARM64 (WoA) 原生架构支持
* **Snapdragon / ARM64 原生可执行文件**：新增 `aarch64-pc-windows-msvc` 目标架构支持，完美适配华为 MateBook E、Surface Pro 等高通骁龙 850 / 8cx / X Elite 系列 ARM 轻薄本。
* **独立自动打包与持续集成**：新增 `.github/workflows/build-windows-arm64.yml` 专属流水线，提交代码自动触发 ARM64 原生打包；同时纳入正式发布矩阵。

#### 2. MSVC 静态 CRT 链接（彻底消除 DLL 依赖）
* **MSVC 纯静态链接（`+crt-static`）**：Windows 目标全量开启 `-C target-feature=+crt-static`（`/MT` 模式），将 C 运行时与底层依赖静态内嵌进可执行文件。
* **零依赖绿色运行**：彻底解决干净纯净系统因未安装 VC++ Redistributable 导致弹窗报 `找不到 VCRUNTIME140.dll` 的问题，实现真正的单文件解压即用。

#### 3. 静态资源压缩引擎与网络健壮性优化
* **跨平台纯 Rust Gzip 预压缩**：将构建期静态资源内嵌压缩由外部 `gzip` 命令重构为纯 Rust `flate2::write::GzEncoder`，解决 Windows runner 缺少 gzip 工具导致资源未压缩的问题，大幅缩减最终二进制体积。
* **站点图标与 SPA 路由防误触**：内置 `favicon.svg`，显式配置 HTML 站点图标链接，并对浏览器自动发起的 `/favicon.ico` 请求添加直接拦截回退，防止误触 SPA fallback 下发多余 HTML 文本。

---

## [v2.0.2] - 2026-10-20

### 🛡️ 安全加固与并发稳定性升级

#### 1. 深度安全防护
* **SSRF 严密防御**：重构发现服务 URL 校验器，剥离 userinfo 绕过并严格解析 `IpAddr`，全面拦截所有 IPv4/IPv6 私有地址、回环及链路本地网段。
* **存储型 XSS 防御**：双语 Markdown 渲染引擎全面清洗不安全 HTML，并屏蔽 `javascript:`、`data:` 等危险伪协议。
* **资源生命周期闭环**：修复书籍删除时的物理磁盘泄漏，级联物理清理书籍源文件、封面及 PDF 栅格化派生缓存目录。

#### 2. 并发防竞争与单飞锁（Singleflight）
* **TTS 并发竞争消除**：调整音频文件落地与通知广播顺序，并在双角色朗读服务中引入单飞互斥锁，杜绝多端并发导致的脏读或文件未就绪报错。
* **PDF 渲染单飞保护**：新增渲染任务单飞合并与通知机制，消除并发请求派生大量重复 `pdftoppm` 进程的 CPU/内存开销。

#### 3. 性能优化与架构整洁
* **规避全表扫描**：分块上传哈希命中检测限定为仅查询导入中书籍；全局搜索对单字检索实施短路与分页裁剪。
* **零同步 I/O**：TTS 音色列表改由 SQLite 缓存表直接查询，移除同步 `read_dir` 对 Tokio 异步线程的阻塞风险。
* **AI Client 全局复用**：建立全局单例 LLM 客户端，复用底层 HTTP 连接池与 TLS 握手开销。
* **路由清理**：移除重复注册的 `/stats` 与 `/admin/config` 路由定义。

---

## [v2.0.1] - 2026-10-20

### 🚀 重点修复与体验升级

#### 1. 移动端 PDF 解析与网络传输稳定性修复
* **HTTP 206 Partial Content 流式传输支持**：后端全面支持 HTTP `Range: bytes=start-end` 请求，暴露 `Accept-Ranges`、`Content-Range`、`Content-Length` 等关键协议头，彻底根治 iOS Safari / 蜂窝网络下报 `Load failed` 的底层协议缺陷。
* **跨域（CORS）与压缩隔离**：开放移动外网访问跨域握手，并在压缩中间件中排除 `application/pdf`，杜绝 Gzip 破坏分片断点续传。
* **PDF.js 按需流式拉取（disableAutoFetch）**：避免移动端蜂窝网络一次性下载几百 MB 大文件，按需拉取当前页字节流，极大降低内存占用并杜绝 OOM。

#### 2. 全新移动端满幅沉浸排版与大拇指交互
* **满幅无边框书页（Full-Bleed Flat Layout）**：移除手机端冗余的嵌套边框、内边距、圆角与阴影，书页 100% 铺满手机屏幕，版心与字号最大化。
* **移动端专属控制层**：
  * 隐藏桌面端臃肿的多行控制栏；
  * 顶部浮动半透明极简胶囊（`P. 3 / 39`）；
  * 底部贴合大拇指的悬浮操作栏（上一页、跳页滑块、下一页、选项）；
  * 支持屏幕左 25% 上一页、右 25% 下一页、中央 50% 切换沉浸纯净模式；
  * 底部滑出式排版选项抽屉（自适应宽度/页面、缩放、高性能模式）。

#### 3. 两端（移动端 + 桌面端）支持连续垂直滑动浏览
* **窗口化虚拟滚动引擎（Windowed Continuous Scroll）**：
  * 基于双重 `IntersectionObserver` 监控可视区，仅预渲染视口附近页面 Canvas，远离视口页面自动卸载上下文释放 GPU 显存，稳定控制内存；
  * 滚动位置与当前页码实时双向同步，跳页与目录跳转支持丝滑平滑滚动；
* **两端自由切换浏览模式**：
  * 默认开启连续滑动，同时支持在【📜 连续垂直滑动】与【📑 分页翻页】之间自由切换。

#### 4. 重排模式完整保留书籍插图与图表
* **图文重排插图完整渲染**：修复“纯文本重排丢失插图”的问题，段落流对应页码位置默认呈现该页高保真插图卡片（软件界面图、PE结构图、代码图表等）。
* **点击图片全屏细看**：支持点击插图全屏灯箱放大与双指缩放，并提供【收起插图 / 展开插图】个性化折叠开关。
* **模式切换逻辑理顺**：
  * 移动端顶部胶囊的 `[转重排]` 按钮默认一键切换为图文并茂的【图文重排（hybrid）】；
  * 移动端顶栏常驻显眼指示胶囊 `[📄 原版]` / `[📝 重排]`，支持随时一键在原版与重排之间来回切换。

#### 5. 超大扫描版 PDF 秒级解析优化
* 彻底废除全盘 `read_to_end` 与穷举 Zlib 暴力解压循环，引入自然语言密度分析与流式元数据探测；
* 几百 MB、上千页的大型扫描版 PDF 入库时间由数分钟甚至卡死优化至 1 秒内完成入库。

---

## [v2.0.0] - 2026-10-20

* **架构重大升级**：DDD 领域驱动设计全面重构，前后端彻底解耦。
* **极速存储与全文检索**：SQLite WAL + FTS5 trigram 倒排全文索引。
* **AI 伴读与流式对话**：苏格拉底深度对谈，知识图谱实时生成。
* **Edge Neural TTS**：多音色真人生动朗读，黑胶唱片视觉动效。
* **单文件极致压缩发行**：静态资源 Gzip-9 内嵌，全平台零依赖部署。
