# 架构与模块设计

本文档描述当前仓库（前端 SPA + 后端服务 + 共享包 + 数据库脚本）的整体架构、核心流程与扩展点。

## 1. 总体架构

```
┌──────────────┐      HTTPS / JSON       ┌──────────────────────────────┐
│  浏览器 SPA   │  Cookie / Bearer + CSRF │        Express 应用           │
│ (client/)    │ ◀─────────────────────▶ │  server/src/app.js           │
└──────────────┘                         │                              │
                                         │  routes → services → models  │
                                         └──────┬───────────┬───────────┘
                                                │           │
                                     ┌──────────▼──┐   ┌────▼─────────┐
                                     │  MySQL 8    │   │  Redis 6     │
                                     │ (Sequelize) │   │ (缓存/限流/锁)│
                                     └─────────────┘   └──────────────┘
                                                │
                                     ┌──────────▼──────────────────────┐
                                     │ AI 提供方（均可选，自动降级）      │
                                     │ 本地 OpenClaw → 云端 LLM → 规则  │
                                     └─────────────────────────────────┘
```

- 单进程 Node.js 服务，同时承担 API 与定时任务；生产环境建议通过 systemd / PM2 守护。
- 前端 SPA 源码位于 `client/`（React 18 + TypeScript + Vite + Ant Design 5 + AG Grid + Recharts），`pnpm build` 生成 `client/dist` 后由 Express 静态托管并做 SPA 回退；开发期 `pnpm dev:client` 通过 Vite 将 `/api` 代理到 `localhost:3001`。
- Redis 为**可选增强**：用于 Token/数据缓存、登录限流、定时任务分布式锁；连接失败时相关能力降级，不影响主流程。

## 2. 后端分层

| 目录 | 职责 |
|---|---|
| `src/app.js` | 中间件（CORS、JSON、Cookie、CSRF）、静态资源、路由挂载、启动定时任务与监听 |
| `src/config/` | Sequelize 实例（MySQL，连接池）与 Redis 客户端封装 |
| `src/middlewares/` | `authMiddleware`（JWT 校验）、`adminMiddleware`（角色校验）、统一错误处理 |
| `src/routes/` | 业务路由与参数校验，按领域拆分（约 30 个模块） |
| `src/services/` | 可复用业务逻辑：AI 路由与客户端、导入/去重/复核、报告数据构建、导出、规则 |
| `src/models/index.js` | 全部 Sequelize 模型集中定义与关联 |
| `src/jobs/` | node-cron 定时任务，基于 Redis 锁避免重复执行 |
| `src/utils/` | Cookie 与双重提交 CSRF 工具 |
| `src/templates/` | 报告类 HTML 模板（图表渲染） |

## 3. 鉴权与安全

- **登录**：工号 + 密码，`bcryptjs` 校验哈希；登录/注册失败次数通过 Redis 计数限流。
- **凭证传递**：优先写入 `httpOnly` Cookie；同时返回 Bearer Token 以兼容非浏览器客户端与测试脚本。
- **CSRF**：双重提交校验——登录时下发可读的 `opm_csrf` Cookie，非 GET 请求必须携带一致的 `X-XSRF-TOKEN` 请求头（`src/utils/cookieAuth.js`）。
- **授权**：`admin` 可管理用户、AI 配置、规则与全局数据；`user` 默认只读/受限写入（具体由各路由判定）。
- **配置与密钥**：数据库/Redis/JWT/网关地址等来自环境变量；LLM 供应商密钥保存在 `ai_settings` 表（带 `is_secret` 标记），代码库中不保存任何真实凭证。

## 4. 核心业务流程

### 4.1 商机管理

- **重点商机**：`opportunities` 为核心表，配合 `opportunity_progress_history`、`comments`、`reviews`、`operation_logs` 记录轨迹；级别由 `level_rules` 自动规则或人工调整。
- **普通商机**：独立路由与表结构，可一键升级为重点商机，升级过程写入 `promotion_logs` 并保留快照。
- **回收站**：关闭需填写原因，数据不物理删除；支持恢复与（管理员）永久删除；赢单/输单独立列表。
- **自定义字段**：`custom_fields` 定义字段元数据，`opportunity_custom_field_values` 以 EAV 方式存值。

### 4.2 导入复核流水线

```
模板下载 → Excel 上传(multer) → 创建批次(import_batches)
        → 解析与字段映射(importService)
        → 批次内去重 + 库内去重(MD5 + 业务规则, dedupService)
        → 待复核池(review_opportunities)
        → 人工选择 / 驳回 / 批量审批
        → 写入重点或普通商机
```

- 导入支持中文列名映射与阶段/级别值归一化；上传文件与导入日志落地于 `UPLOAD_DIR`、`import_logs/`。
- 批次与复核状态在前端「复核流水线」页面流转（`client/src/pages/ReviewPipelinePage.tsx`）。

### 4.3 规则与风险

- `level_rules`：按字段条件自动判定商机级别。
- `risk_rules`：风险识别规则；风险扫描（定时 09:30 或手动触发）命中后生成「风险待办」，并可触发自动升级。
- 规则存储于数据库，支持管理端增删改与启停。

### 4.4 待办与跟进

- 通用待办：`todos` + `todo_followups`，支持状态流转、优先级、截止日期与统计。
- 重点商机独立体系：`key_todos` + `key_todo_followups`（历史演进形成的双表结构，后续计划收敛）。

### 4.5 周报、快照与看板

- 周报按周汇总商机进展与停滞提醒。
- `key_opportunity_archives` 保存每周重点商机快照，用于周对比。
- 看板服务按人员、大区、阶段、月份等维度聚合数量、金额、毛利与占比，并输出洞察提示。

### 4.6 AI 报告

- `aiRouter` 负责三级降级：本地 AI 网关（OpenClaw，OpenAI 兼容）→ 云端 LLM（DeepSeek / 智谱 / 通义）→ 规则引擎。
- 配置每次调用时从 `ai_settings` 读取，支持热更新；网关地址默认取环境变量 `OPENCLAW_URL`。
- 报告记录（`ai_reports` 等）包含 Token 统计、状态与重试信息，可导出 HTML/PDF。

### 4.7 导出与备份

- Excel 导出为后台任务（`export_tasks`），完成后可下载；过期文件由定时任务清理。
- 备份/恢复接口用于导出数据库快照或导入恢复（生产使用需谨慎）。

## 5. 定时任务

| 时间 | 任务 | 说明 |
|---|---|---|
| 每日 09:00 | 停滞检测 | 识别长时间未跟进的商机并提醒 |
| 每日 09:30 | 风险扫描 | 命中 `risk_rules` 生成风险待办 |
| 每周日 02:00 | 周快照 | 归档重点商机至 `key_opportunity_archives` |
| 每日 02:00 | 导出文件清理 | 清理过期导出产物 |

所有任务通过 Redis 锁避免多实例或重叠执行；Redis 不可用时直接执行。

## 6. 数据模型概览

| 领域 | 主要表 |
|---|---|
| 账号与审计 | `users`、`operation_logs` |
| 商机 | `opportunities`（`type` 区分重点/普通）、`opportunity_progress_history`、`comments`、`reviews`、`promotion_logs` |
| 普通商机 | 复用 `opportunities`（`type='normal'`）、`promotion_logs` |
| 自定义字段 | `custom_fields`、`opportunity_custom_field_values` |
| 产品 | `products` |
| 待办 | `todos`、`todo_followups`、`key_todos`、`key_todo_followups` |
| 导入与复核 | `import_batches`、`review_opportunities` |
| 规则 | `level_rules`、`risk_rules`、`key_opportunity_rules` |
| 快照与归档 | `key_opportunity_archives`（重点商机周存档）、`opportunity_snapshots`（早期快照设计，备用）、`opportunity_recycle_bin`（关闭/输单回收站）、`opportunity_won`（赢单快照）、`risk_scan_logs` |
| AI | `ai_reports`、`ai_settings` |
| 导出 | `export_tasks` |

> 准确字段定义以 `database/init.sql` 与 `server/src/models/index.js` 为准（`database/migrate_*.sql` 仅为旧库升级脚本；`operation_logs` 的模型字段与运行时兜底建表语句均已与 `init.sql` 对齐）。

## 7. 扩展点与已知限制

- **AI 供应商扩展**：在 `server/src/services/llmClient.js` 增加兼容 OpenAI Chat Completions 的端点即可。
- **新增业务模块**：按 `routes → services → models` 分层添加，并在 `app.js` 挂载路由。
- **待改进**：导入去重与规则引擎可拆分为独立服务；`key_*` 双表待收敛；数据库迁移目前为手工脚本；前端测试覆盖率待提升。
