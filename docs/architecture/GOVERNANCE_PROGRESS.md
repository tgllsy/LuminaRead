# LuminaRead 架构治理进度跟踪 (GOVERNANCE_PROGRESS)

- **工作分支 / Worktree**: `arch/governance` (`/volume1/homes/tgllsy/projects/LuminaRead-arch-governance`)
- **基线提交**: `c08ab75` (`v2.0.3`)
- **最终门禁**: `make check` (`python3 scripts/arch_check.py --strict` + `cargo test` + `npm run typecheck` + `npm test` + `npm run build`)

---

## 1. 核心架构指标演进表

| 治理维度 / 自动化规则 | Day-0 基线 | 收敛结果 | 目标 |
|---|---:|---:|---:|
| `arch_check.py` 总架构违规数 | 61 | **0** ✅ | 0 |
| 后端生产文件 > 400 行 (`be_file_over_400`) | 6 | **0** ✅ | 0 |
| 后端生产 `.unwrap()` / `.expect()` (`be_prod_panic`) | 2 | **0** ✅ | 0 |
| 后端四层架构越界 (`be_layer_violation`) | 6 | **0** ✅ | 0 |
| 后端全局 `#![allow(dead_code, unused_imports)]` (`be_crate_allow_dead_code`) | 2 | **0** ✅ | 0 |
| 后端分散构建 `reqwest::Client` (`be_scattered_http_client`) | 11 | **0** ✅ | 0 |
| 后端 `config/` 外直读 `env::var` (`be_scattered_env_var`) | 5 | **0** ✅ | 0 |
| 前端单文件 > 300 行 (`fe_file_over_300`) | 0 | **0** ✅ | 0 |
| 前端 `index.ts` + `index.tsx` 同目录冲突 (`fe_index_collision`) | 8 | **0** ✅ | 0 |
| 前端文件级循环依赖 (`fe_file_cycle`) | 12 | **0** ✅ | 0 |
| 前端模块级循环依赖 (`fe_feature_cycle`) | 1 | **0** ✅ | 0 |
| 前端分层倒置 `stores/shared/utils/features -> upper` (`fe_layer_inversion`) | 4 | **0** ✅ | 0 |
| 前端双 Store 目录 (`fe_split_stores_dir`) | 1 | **0** ✅ | 0 |
| 前端历史兼容垫片 (`fe_legacy_shim`) | 3 | **0** ✅ | 0 |
| 前端重名导出类型 (`fe_duplicate_type`) | 4 | **0** ✅ | 0 |
| 前端重复导出 API (`fe_duplicate_export_api`) | 1 | **0** ✅ | 0 |
| 前端显式 `any` 使用次数 | 37 | **13** (-65%) | 持续压降 |
| 后端编译器警告数（移除全局 allow 后） | 8 隐藏 | **0** ✅ | 0 |
| 后端自动化测试数（单元 + HTTP 契约集成） | 22 | **27** ✅ | 全覆盖核心路径 |
| 前端自动化单元测试数（Node 24 原生 `node:test`） | 0 | **7 suites / 7 tests** ✅ | 零依赖可跑 |

---

## 2. 批次执行日志

| 批次 | 主题 | 状态 | Commit | 验证结果 |
|---|---|---|---|---|
| **Batch 0** | 建立架构基线、`scripts/arch_check.py` 与治理文档体系 | ✅ 完成 | `c275fde` | 基线记录 61 项违规 |
| **Batch 1** | 后端四层边界净洁化：剥离 `infra/storage` 的 Axum 依赖至 `transport/file_response.rs`、消除 `book_handler` 重复 Range 逻辑与 `tts_handler` 内联 SQL、移除 `AppState.db`、收敛 `main/lib` 启动入口并清零 `.expect()` | ✅ 完成 | `84ed18f` | `cargo test` 23/23 PASS；违规 61→56 |
| **Batch 2** | 后端基础设施归一：建立 `infra/http.rs` 权威 HTTP 工厂、收敛 `ADMIN_TOKEN`/代理环境变量至 `config/`、抽离 `services/export_service.rs` 与 `AppConfig::to_public_json()`、下沉 `ai_service` 创建编排、统一 HTML 实体解码 | ✅ 完成 | `7b5b8b3` | `cargo test` 24/24 PASS；违规 56→40 |
| **Batch 3** | 后端清零死代码与巨石分解：移除 crate 级 `#![allow(dead_code, unused_imports)]`、拆解 `schema` / `book_repo` / `search_repo` / `upload_service` / `epub` / `html_converter` 6 个超限文件 | ✅ 完成 | `2d93fc3` | `cargo test` 24/24 PASS，0 警告；后端违规 **0** |
| **Batch 4** | 前端边界重构：消除全部 8 处 `index.ts/tsx` 冲突、合并 `stores/`、通过 `ttsStopBridge` 与 `shared/` 清零全部 12 条文件循环、1 条三特性循环及全部 `stores -> features` 分层倒置、删除死代码 `useMultiTrackAmbientMixer.ts` 与旧垫片 | ✅ 完成 | `c40f516` | `typecheck + build` PASS；违规 33→5 |
| **Batch 5** | 前端契约归一与类型强化：统一 `shared/api/exportApi.ts` 与 `downloadMarkdownFile`、合并重名类型、将 `HeaderTtsIsland`/`useDraggableCapsule` 下沉至 `shared/` 阻断 `features -> app` 越界、清除 `ReaderMainStage` 全部 18 处 `any` | ✅ 完成 | `ff3a240` | `typecheck + build` PASS；`arch_check --strict` **0 违规** |
| **Batch 6** | 可执行防回归体系：新增 `backend/tests/api_contract.rs`、前端 `node:test` 单测、`.github/workflows/ci.yml`、`Makefile` `check` 目标及 `CODEBASE_MAP.md` 全面同步 | ✅ 完成 | 本次提交 | `make check` 全绿 |

---

## 3. 待产品/团队确认事项 (Deferred / Needs Decision)

1. **手写轻量 TOML 解析/序列化器 (`backend/src/config/parser.rs`, `serializer.rs`)**：当前保留以维持单文件二进制零额外 crate 依赖与极致体积；若未来配置嵌套加深，可评估引入 `toml` crate 替代手写模板。
2. **根目录历史文档与原型资产 (`ui_prototype.html`, `FRONTEND_OPTIMIZATION_PROMPT.md`, `FRONTEND_ARCHITECTURE.md`)**：均无运行时或编译期引用，建议由产品/团队确认归档至 `docs/archive/` 或删除。
3. **前端剩余 13 处 `any`（集中于 PDF.js / Web Worker / 第三方响应适配边缘）及大 chunk 拆分 (`index.js` 754kB 含 `pdfjs-dist`)**：后续可结合 Vite `manualChunks` 将 `pdfjs-dist` 单独拆包，进一步压缩首屏体积。
