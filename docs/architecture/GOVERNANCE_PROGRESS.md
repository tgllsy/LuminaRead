# LuminaRead 架构治理进度跟踪 (GOVERNANCE_PROGRESS)

- **工作分支 / Worktree**: `arch/governance` (`/volume1/homes/tgllsy/projects/LuminaRead-arch-governance`)
- **基线提交**: `c08ab75` (`v2.0.3`)
- **基线验证**:
  - `frontend`: `npm run typecheck && npm run build` ✅ PASS
  - `backend`: `cargo test` ✅ PASS (22 passed, 0 failed)

---

## 1. 核心架构指标演进表

| 治理维度 / 自动化规则 | Day-0 基线 | 当前状态 | 目标 |
|---|---:|---:|---:|
| 后端生产文件 > 400 行 (`be_file_over_400`) | 6 | 6 | 0 |
| 后端生产 `.unwrap()` / `.expect()` (`be_prod_panic`) | 2 | 2 | 0 |
| 后端四层架构越界 (`be_layer_violation`) | 6 | 6 | 0 |
| 后端全局 `#![allow(dead_code, unused_imports)]` (`be_crate_allow_dead_code`) | 2 | 2 | 0 |
| 后端分散构建 `reqwest::Client` (`be_scattered_http_client`) | 11 | 11 | 0 |
| 后端 `config/` 外直读 `env::var` (`be_scattered_env_var`) | 5 | 5 | 0 |
| 前端单文件 > 300 行 (`fe_file_over_300`) | 0 | 0 | 0 |
| 前端 `index.ts` + `index.tsx` 同目录冲突 (`fe_index_collision`) | 8 | 8 | 0 |
| 前端文件级循环依赖 (`fe_file_cycle`) | 3 | 3 | 0 |
| 前端模块级循环依赖 (`fe_feature_cycle`) | 1 | 1 | 0 |
| 前端分层倒置 `stores/shared/utils -> features` (`fe_layer_inversion`) | 3 | 3 | 0 |
| 前端双 Store 目录 (`fe_split_stores_dir`) | 1 | 1 | 0 |
| 前端历史兼容垫片 (`fe_legacy_shim`) | 3 | 3 | 0 |
| 前端重名导出类型 (`fe_duplicate_type`) | 4 | 4 | 0 |
| 前端重复导出 API (`fe_duplicate_export_api`) | 1 | 1 | 0 |
| 后端自动化测试数 | 22 | 22 | 40+ |
| 前端自动化单元测试数 | 0 | 0 | 20+ |

---

## 2. 批次执行日志

| 批次 | 主题 | 状态 | Commit | 验证结果 |
|---|---|---|---|---|
| **Batch 0** | 建立架构基线、`scripts/arch_check.py` 与治理文档体系 | 进行中 | - | - |
| **Batch 1** | 后端四层边界净洁化：剥离 `infra/storage` 的 Axum 依赖、统一 HTTP Range 流式传输、消除 `tts_handler` 内联 SQL 与 `AppState.db` 暴露、收敛 `main/lib` 启动入口 | 待执行 | - | - |
| **Batch 2** | 后端基础设施归一：权威 `infra/http.rs` 客户端工厂、收敛 `env::var` 至 `config/`、抽离 `export_service` 与 `ai_service` 编排、合并重复 HTML 实体解码 | 待执行 | - | - |
| **Batch 3** | 后端清理死代码与巨石分解：移除全局 `allow(dead_code, unused_imports)`、拆解 6 个 >400 行核心文件并补齐集成契约测试 | 待执行 | - | - |
| **Batch 4** | 前端边界重构：消除 8 处 `index.ts/index.tsx` 冲突、合并 `stores/`、清零全部循环依赖与分层倒置、删除死代码与旧垫片 | 待执行 | - | - |
| **Batch 5** | 前端契约归一与类型强化：统一 `shared/api/exportApi.ts`、合并重名类型、集中 `safeStorage`、消除 `ReaderMainStage` 等处 `any` | 待执行 | - | - |
| **Batch 6** | 可执行防回归体系：前端 `node:test` 单测、后端 HTTP 契约测试、CI 工作流、`CODEBASE_MAP.md` 同步与最终全量审计 | 待执行 | - | - |

---

## 3. 待产品/外部决策事项 (Deferred / Needs Decision)

- `backend/src/config/parser.rs` & `serializer.rs` 手写轻量 TOML 解析/序列化器：保留以维持无额外 crate 依赖与极致单文件体积，但需补齐测试并保持与 `config.toml` 字段一致。
- 根目录遗留文档 `ui_prototype.html`、`FRONTEND_OPTIMIZATION_PROMPT.md`、`FRONTEND_ARCHITECTURE.md`：可能被团队作为设计参考归档，本轮仅在确认无代码引用前提下记录建议，不擅自删除历史文档资产。
