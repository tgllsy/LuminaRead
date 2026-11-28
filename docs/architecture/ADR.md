# 架构决策记录 (Architecture Decision Records)

## ADR-001: 严格执行后端四层单向依赖 (`transport -> services -> domain <- infra`)
- **背景**: 扫描发现 `infra/storage/file_stream.rs` 反向依赖 `axum`；`transport/state.rs` 向所有 Handler 暴露原始 `pub db: DbContext`，导致 `tts_handler.rs` 直接执行内联 SQL；`book_handler.rs::get_book_file` 又平行重实现了 100 行 HTTP Range 逻辑。
- **决策**:
  1. `infra/storage` 仅保留与 HTTP 框架无关的路径安全校验 (`sanitize_path`) 与磁盘缓存清理 (`auto_pruner`)。
  2. HTTP 文件流式响应、MIME 推断与 RFC 7233 Range 解析统一收口于 `transport/file_response.rs`，供 `static_files`、`book_handler`、`tts_handler` 共同调用，彻底删除 `book_handler` 中的重复 Range 实现。
  3. 从 `AppState` 移除 `pub db` 字段；所有数据访问必须通过 `services` 契约进入 `infra/db`。
- **防回归机制**: `scripts/arch_check.py` 强制禁止 `infra/` 出现 `axum`、禁止 `transport/`（除组合根 `state.rs`）引用 `infra::db` 或内联 SQL。

## ADR-002: 后端 HTTP 客户端与环境变量单一权威来源
- **背景**: 7 个不同模块共 11 处独立调用 `reqwest::Client::builder()`，超时、代理、User-Agent 与连接池策略不一致；`env::var` 散落在 `discovery_service/network.rs` 与 `stats_handler.rs`。
- **决策**:
  1. 建立 `backend/src/infra/http.rs` 作为唯一权威 HTTP 客户端工厂，统一管理共享连接池、代理回退、超时与有界响应流读取。
  2. 所有环境变量（包括 `ADMIN_TOKEN`、代理变量）仅允许在 `backend/src/config/` 解析并注入 `AppConfig`，业务层统一读取 `config::current_config()`。
- **防回归机制**: `scripts/arch_check.py` 检查非 `infra/http.rs` 的 `reqwest::Client` 构建与非 `config/` 的 `env::var` 读取。

## ADR-003: 移除 Crate 级 `#![allow(dead_code, unused_imports)]` 并拆解 >400 行巨石文件
- **背景**: `lib.rs` 与 `main.rs` 顶部的全局 `#![allow(dead_code, unused_imports)]` 掩盖了大量未使用导入与历史死代码；6 个核心 `.rs` 文件超过 400 生产行上限。
- **决策**:
  1. 彻底移除全局 `allow`，保留编译器默认警告检查，清理所有真实死代码和未使用导入。
  2. 按高内聚职责拆解 `epub`、`html_converter`、`book_repo`、`search_repo`、`schema`、`upload_service`，保证每一子模块均为“深模块”，拒绝浅转发包装层。
- **防回归机制**: `scripts/arch_check.py` 强制单文件生产行数 ≤ 400 且禁止 crate 级全局 `allow`。

## ADR-004: 前端目录归一、单一入口与严格单向依赖分层
- **背景**: 8 个 `features/*` 同时存在 `index.ts` 与 `index.tsx`；存在 `stores/` 与 `shared/stores/` 双 Store 目录；存在 3 条文件循环依赖、1 条 `audio-tts <-> reader` 模块互依赖，以及 `stores -> features` 分层倒置。
- **决策**:
  1. 每个 Feature 仅允许唯一入口 `index.ts`，页面/弹窗主组件以语义文件名存放（如 `BookshelfView.tsx`），删除所有同目录 `index.tsx` 冲突文件。
  2. 全局 Zustand Store 全部归口于 `frontend/src/stores/`，删除 `shared/stores/`。
  3. 严格执行前端依赖方向：`app -> features -> stores / shared / utils`。`stores`、`shared`、`utils` 严禁依赖 `features`。跨特性共享的纯文本解析、TTS 契约类型与会话停止桥接、PDF 文档 LRU 缓存与导出 API 全部下沉至 `shared/` 或 `utils/`。
  4. 删除已失去价值的过渡垫片（`src/types.ts`、`app/types.ts`、`workers/citationFootnoteHelpers.ts`）及死代码（`useMultiTrackAmbientMixer.ts`）。
- **防回归机制**: `scripts/arch_check.py` 自动构建前端导入图，阻断任何循环依赖、分层倒置、`index.ts/tsx` 冲突、重名导出类型与重复 API 定义。

## ADR-005: 零额外依赖的可执行防回归体系与 CI 门禁
- **背景**: 仓库原先仅有发布 Release 工作流，缺乏 PR/Push CI 验证，且前端无任何自动化单元测试。
- **决策**:
  1. 利用 Node 24 原生 `node:test` + 原生 TypeScript 支持构建前端纯逻辑单元测试，零新增 npm 依赖。
  2. 在 `backend/tests/` 新增 Axum Router HTTP 契约集成测试（基于内存 SQLite + `tower::ServiceExt::oneshot`）。
  3. 新增 `.github/workflows/ci.yml` 与 `Makefile` `check` 目标，强制执行 `arch_check.py --strict` + 前端类型/构建/单测 + 后端编译/测试。
