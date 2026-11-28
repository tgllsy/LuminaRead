# 架构治理优化任务池 (BACKLOG)

> 所有 P0 / P1 / P2 核心治理任务已全部完成并收敛至 0 架构违规。

## P0 — 架构边界破坏、循环依赖与双轨实现

- [x] **B1-1** 拆分 `backend/src/infra/storage/file_stream.rs`：纯路径校验留在 `infra/storage/path.rs`，Axum HTTP 流式与 Range 响应迁至 `transport/file_response.rs`。
- [x] **B1-2** 迁移 `book_handler.rs::get_book_file` 与 `get_pdf_page` 复用 `transport/file_response.rs`，删除 80+ 行重复 Range 解析逻辑。
- [x] **B1-3** 为 `TtsService` 增加 `get_cache_stats()`，移除 `tts_handler.rs` 内联 SQL、合并重复 `TtsSpeakPayload`/`TtsSpeakGetParams` 与双角色分发逻辑，并从 `AppState` 移除 `pub db`。
- [x] **B1-4** 合并 `main.rs` 与 `lib.rs` 的重复服务器启动编排为单一 `run_server_with_shutdown`，移除 `main.rs` 仅剩的 2 处 `.expect()`。
- [x] **B4-1** 消除全部 8 个 `features/*` 目录下的 `index.ts` + `index.tsx` 冲突。
- [x] **B4-2** 消除 `stores -> features` 分层倒置（`ttsStore.ts`、`readerNavStore.ts`），彻底断开 `audio-tts <-> ttsStore` 循环。
- [x] **B4-3** 消除 `audio-tts <-> reader` 互依赖、文件级循环（`sentenceIndexer <-> helpers`、`selectionHelpers <-> helpers`）及 `audio-tts -> bookshelf`、`bookshelf -> reader`、`reader -> app` 越界依赖。
- [x] **B4-4** 合并 `shared/stores/useBooksStore.ts` 至 `stores/booksStore.ts`，删除死代码 `useMultiTrackAmbientMixer.ts` 及过渡垫片（`src/types.ts`、`app/types.ts`、`workers/citationFootnoteHelpers.ts`）。

## P1 — 单一权威来源、Handler 瘦身与巨石拆解

- [x] **B2-1** 建立 `backend/src/infra/http.rs` 权威 HTTP 客户端工厂，迁移全部 7 个模块的 `reqwest::Client` 构建。
- [x] **B2-2** 收敛 `ADMIN_TOKEN` 与代理环境变量至 `config/`，清理 `discovery_service/network.rs` 与 `stats_handler.rs` 中的 `env::var`。
- [x] **B2-3** 抽离 `services/export_service.rs`（Markdown 导出 + LifeOS 同步）与 `AppConfig::to_public_json()`，将 `stats_handler.rs` 瘦身为纯传输层。
- [x] **B2-4** 将 `ai_handler.rs::create_conversation` 中的自动 Copilot 编排下沉至 `AiService`。
- [x] **B2-5** 统一 `infra/parser/security.rs` 与 `infra/parser/html_converter/` 中重复的 HTML 实体解码逻辑。
- [x] **B3-1** 移除 `lib.rs` / `main.rs` 全局 `#![allow(dead_code, unused_imports)]`，彻底清理死代码与未用导入（0 编译器警告）。
- [x] **B3-2** 按高内聚职责拆解 6 个 >400 生产行文件：`epub/`、`html_converter/`、`book_repo/`、`search_repo/`、`schema/`、`upload_service/`。
- [x] **B5-1** 统一导出/LifeOS 前端契约至 `shared/api/exportApi.ts` + `shared/types/export.ts`，删除 3 份重复 API、3 份重复 Markdown 下载实现与 4 处重名类型定义。
- [x] **B5-2** 建立 `shared/storage/safeStorage.ts` 与集中式 `STORAGE_KEYS` 注册表，收敛核心 store 与 TTS 检查点存储访问。
- [x] **B5-3** 清除 `ReaderMainStage.tsx`（18 处 `any`）、`readerNavStore.ts`、`bookshelfApi.ts`、`notesApi.ts` 的类型逃逸。

## P2 — 自动化测试、CI 防回归与活文档同步

- [x] **B6-1** 新增后端 Axum Router 契约集成测试 (`backend/tests/api_contract.rs`)。
- [x] **B6-2** 新增前端核心纯逻辑单元测试 (`frontend/tests/core.test.ts`，Node 24 原生 `node:test`，零新增依赖)。
- [x] **B6-3** 新增 `.github/workflows/ci.yml` 与 `Makefile` `check` / `arch-check` 目标，开启 `arch_check.py --strict` 门禁。
- [x] **B6-4** 全面更新 `CODEBASE_MAP.md` 与 `docs/architecture/` 进度文档，完成最终独立复审。
