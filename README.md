# 商机管理与协同推进平台（Opportunity Platform）

[![CI](https://github.com/fkemzi/opportunity-platform/actions/workflows/ci.yml/badge.svg)](https://github.com/fkemzi/opportunity-platform/actions/workflows/ci.yml)
[![License: MITNC-1.0](https://img.shields.io/badge/License-MITNC--1.0-red.svg)](LICENSE)

面向销售管理场景的商机运营平台：解决商机数据分散、跟进不及时、跨部门协同效率低的问题，提供重点/普通商机的看板管理、Excel 导入复核流水线、待办跟进、风险规则、周报存档与 AI 分析报告等能力。核心定位为 **「数据导入/手工维护 + 规则与 AI 辅助 + 人工协同干预」**。

> **仓库状态**：当前包含 **后端服务（`server/`）+ 前端 SPA（`client/`，React 18 + TypeScript + Ant Design 5 + AG Grid + Recharts）+ 共享类型包（`shared/`）+ 数据库脚本（`database/`）**，前端源码已完整纳入本仓库。

## 功能特性

- **账号与权限**：工号 + 密码登录/注册，JWT（httpOnly Cookie 优先，兼容 Bearer）+ 双重提交 CSRF；`admin` / `user` 双角色；登录限流、操作日志
- **顶栏全局搜索**：防抖调用 `/api/search`，分组展示重点商机 / 复核商机 / 导入批次，点击或方向键 + 回车直达对应页面；支持 `⌘K` / `/` 聚焦，无匹配时回车进入重点商机关键词筛选
- **重点商机看板**：多维筛选、行内编辑、冻结列、列显隐、级别（公司级/事业部级/大区级/其它）；「当前进展」自动追加时间戳
- **商机详情**：进展、风险、应对措施与待办、需求场景、签约路径
- **普通商机**：独立列表 CRUD，一键升级为重点项目（记录升级日志与快照）
- **回收站与赢输单**：关闭（原因必填）/ 恢复 / 永久删除，赢单、输单独立统计
- **销售品管理**：SKU、类目、规格、价格、成本、毛利率，商机关联产品级联选择
- **自定义字段**：字段配置（类型、选项、必填、筛选、排序）与值存储
- **导入复核流水线**：Excel 模板下载 → 批量导入（批次管理）→ 批次内/库内去重 → 人工复核（选择/驳回/批量审批）→ 写入商机
- **规则与风险**：项目级别自动规则、风险规则配置、批量评估、风险扫描并自动生成「风险待办」
- **待办与跟进**：待办（内容/截止/责任人/优先级/类型）与多次跟进记录，批量流转与统计
- **周报与看板**：周报生成、停滞商机提醒、每周快照存档与周对比、数据运营看板（人员/大区/阶段/月份维度）
- **AI 分析报告**：单条/批量生成、重试、Token 统计、PDF/HTML 导出；三级路由降级：本地 AI 网关（OpenClaw，OpenAI 兼容）→ 云端 LLM（DeepSeek / 智谱 / 通义）→ 规则引擎；模型配置与密钥存库（`ai_settings`），不写死在代码里
- **导出与备份**：重点商机 Excel 导出（跟随列表筛选条件与数据权限范围，同步下载）、后台导出任务（`/api/exports`，按筛选条件异步生成 xlsx，任务可查询与下载）、数据备份/恢复接口、健康检查
- **定时任务**：停滞检测、风险扫描、周快照、导出文件清理（Redis 分布式锁防重）

## 技术栈

| 层 | 选型 |
|---|---|
| 运行时 | Node.js ≥ 18（ESM） |
| Web 框架 | Express 4 |
| 数据库 | MySQL 8 + Sequelize 6 + mysql2 |
| 缓存/锁 | Redis 6（`redis` 客户端；不可用时服务降级继续运行） |
| 鉴权 | jsonwebtoken + bcryptjs，Cookie + Bearer 双轨，双重提交 CSRF |
| 任务调度 | node-cron |
| 文件处理 | exceljs（Excel 导入/导出）、multer（上传） |
| 共享包 | TypeScript（`@project/shared`） |
| 前端 | React 18 + TypeScript + Vite 5 + Ant Design 5 + AG Grid 32 + Recharts |
| 工程 | pnpm workspace |

## 目录结构

```
.
├── server/                     # 后端服务
│   ├── src/
│   │   ├── app.js              # 入口：中间件、静态托管、路由挂载、定时任务
│   │   ├── config/             # MySQL / Redis 连接配置
│   │   ├── routes/             # 业务路由（商机、导入复核、待办、规则、AI 报告等）
│   │   ├── services/           # 业务逻辑：AI 路由、导入/去重/复核、报告、导出、LLM 客户端
│   │   ├── models/             # Sequelize 模型定义（集中注册）
│   │   ├── middlewares/        # JWT 鉴权、管理员校验、统一错误处理
│   │   ├── jobs/               # node-cron 定时任务
│   │   ├── migrations/         # 手动执行的增量/修复迁移脚本
│   │   ├── templates/          # 报告 HTML 模板
│   │   └── utils/              # Cookie/CSRF 工具、ECharts 资源定位
│   ├── test/smoke.mjs          # 端到端冒烟测试（零依赖）
│   ├── .env.example            # 环境变量模板
│   └── package.json
├── client/                     # @project/client：前端 SPA（React + TypeScript + Vite）
│   ├── src/
│   │   ├── api/index.ts        # Axios 封装（CSRF、Bearer、错误处理）与接口定义
│   │   ├── layout/             # 侧边栏 + 顶栏布局
│   │   ├── pages/              # 工作台、商机、复核流水线、待办、风险、规则、周报、AI 报告等
│   │   ├── components/         # 通用组件（DataGrid、指标卡、状态标签等）
│   │   ├── auth.tsx            # 登录态、RequireAuth / RequireAdmin
│   │   └── utils.ts            # 格式化与常量映射
│   ├── vite.config.ts          # 开发代理 /api → 后端，构建输出 dist/
│   ├── public/assets/          # 随仓库提供的 ECharts 运行库（报告图表用，Apache-2.0）
│   └── package.json
├── shared/                     # @project/shared：前后端共享的类型、枚举、API 路径常量
│   ├── src/
│   └── package.json
├── database/
│   ├── init.sql                # 初始建库建表脚本
│   ├── seed.sql                # 演示数据（虚构内容）
│   └── migrate_*.sql           # 旧库增量升级脚本（仅升级旧库时使用）
├── docs/
│   ├── ARCHITECTURE.md         # 架构与模块设计说明
│   └── API.md                  # 接口约定与模块接口概览
├── .github/                    # CI 工作流、Issue / PR 模板
├── CONTRIBUTING.md             # 贡献指南
├── package.json                # 根工作区脚本
├── pnpm-workspace.yaml
├── .prettierrc
└── LICENSE
```

## 快速开始

前置要求：Node.js ≥ 18、pnpm ≥ 9、MySQL ≥ 8、Redis ≥ 6（可选）。

```bash
# 1) 安装依赖
pnpm install

# 2) 配置环境变量
cp server/.env.example server/.env
#    编辑 server/.env：至少修改 DB_PASSWORD 与 JWT_SECRET

# 3) 初始化数据库
mysql -u root -p < database/init.sql
mysql -u root -p opportunity_management < database/seed.sql   # 写入演示数据（推荐）

# 4) 构建并启动（shared → client → server）
pnpm start        # 等价于 pnpm build && 启动后端；访问 http://localhost:3001
```

前后端分离开发：

```bash
# 终端 1：后端（端口 3001）
pnpm dev

# 终端 2：前端 Vite 开发服务器（端口 5173，代理 /api 到 3001）
pnpm dev:client   # 访问 http://localhost:5173
```

其他命令：

```bash
pnpm lint         # 后端 ESLint 检查
pnpm build:shared # 仅构建共享类型包（修改 shared/src 后必须执行）
pnpm build:client # 仅构建前端（tsc --noEmit && vite build → client/dist）
pnpm typecheck    # 前端 TypeScript 类型检查
```

冒烟测试（需先启动服务并准备可用账号）：

```bash
ADMIN_EMPLOYEE_ID=admin ADMIN_PASSWORD=你的密码 pnpm smoke
# 可选：BASE_URL=http://localhost:3001
```

> 冒烟测试覆盖健康检查、登录与鉴权、商机/销售品/待办 CRUD、看板与统计接口、风险扫描、全局搜索路由与导出（含导出筛选与后台导出任务）等。登录限流用例依赖本机 `redis-cli` 与运行中的 Redis，缺失时会自动跳过（服务端在 Redis 不可用时按设计降级放行限流）。测试过程中创建的商机/待办会在用例内清理，风险扫描新增的待办也会自动删除；但销售品为软删除（保留 `smoke-` 记录），风险扫描对商机写入的 `risk_reason`、扫描日志与操作日志为持久化记录；「搜索与导出」用例还会创建一条 `export_tasks` 任务记录并生成导出文件（文件由定时任务在 1 天后清理）。建议仅在本地或演示库运行。

> **前端说明**：`pnpm build`（或 `pnpm start`）会生成 `client/dist`，后端自动托管该目录并支持 SPA 路由回退；未构建前端时仅提供 API，不影响接口调试。前端所有请求经 `/api` 走同源 Cookie + `X-XSRF-TOKEN`（Axios 拦截器自动附加）。

## 环境变量

完整列表见 [`server/.env.example`](server/.env.example)，关键项：

| 变量 | 说明 | 默认值 |
|---|---|---|
| `PORT` | 服务监听端口 | `3001` |
| `NODE_ENV` | 运行环境 | `development` |
| `DB_HOST` / `DB_PORT` / `DB_NAME` | MySQL 连接信息 | `localhost` / `3306` / `opportunity_management` |
| `DB_USER` / `DB_PASSWORD` | MySQL 账号密码 | `root` / 需自行设置 |
| `REDIS_HOST` / `REDIS_PORT` / `REDIS_PASSWORD` | Redis 连接信息（可选） | `localhost` / `6379` / 空 |
| `JWT_SECRET` | JWT 签名密钥，**务必使用随机长字符串** | 无 |
| `JWT_EXPIRES_IN` | Token 有效期 | `7d` |
| `CRM_API_URL` / `CRM_API_KEY` / `CRM_OAUTH_URL` | CRM 对接（可选，预留） | 空 |
| `OPENCLAW_URL` / `OPENCLAW_TOKEN` / `OPENCLAW_MODEL` | 本地 AI 网关（OpenClaw） | 空 / 空 / `qwen2.5:14b` |
| `UPLOAD_DIR` / `MAX_FILE_SIZE` / `EXPORT_DIR` | 上传与导出目录、文件大小上限 | `./uploads` / `10485760` / `./exports` |

云端 LLM 的供应商、模型、API Key 存在数据库 `ai_settings` 表中，由管理员通过配置接口维护。

## 数据库脚本

- `database/init.sql`：建库 + 完整表结构（27 张表：用户、商机、进展历史、自定义字段、评论、复核、操作日志、导出任务、级别规则、销售品、待办与跟进、重点商机待办与跟进、AI 报告与 AI 配置、商机升级日志、重点商机判定规则、风险判定规则、商机周快照、重点商机周存档、风险扫描日志、商机回收站、赢单商机、导入批次、复核商机），并幂等写入默认判定规则，可重复执行
- `database/seed.sql`：虚构演示数据（用户、商机、进展历史、评论、评审、自定义字段、级别规则），可重复执行
- `database/migrate_*.sql`：仅保留旧库升级用的增量脚本（`migrate_add_type_column.sql` → `migrate_l1l2.sql`；新库直接执行 `init.sql` 即可，无需执行）
- 回收站、赢单快照、导入批次、复核商机、操作日志这 5 张表在应用启动或路由首次调用时仍会执行 `CREATE TABLE IF NOT EXISTS` 兜底，新库执行 `init.sql` 后即为完整表结构；其中 `operation_logs` 的兜底 DDL 已与 `init.sql` 对齐（`operation VARCHAR(20)` 等字段、索引、排序规则一致）

## 演示数据与账号

`database/seed.sql` 附带一套**完全虚构**的演示数据：5 个演示账号、16 条重点商机（覆盖全部阶段、级别及赢单/输单）、进展历史、评论、评审记录、自定义字段示例与级别规则。

| 工号 | 角色 | 姓名 | 部门 |
|---|---|---|---|
| `admin` | admin | 演示管理员 | 运营管理部 |
| `sales001` | user | 演示销售张三 | 华东销售部 |
| `sales002` | user | 演示销售李四 | 华南销售部 |
| `presales001` | user | 演示售前王五 | 解决方案部 |
| `presales002` | user | 演示售前赵六 | 解决方案部 |

> 统一登录密码：`Demo@1234`。仅用于本地开发与演示，请勿用于任何生产环境；正式使用前请修改密码或删除演示账号。

## AI 分析路由

```
请求 → 读取 ai_settings 动态配置
        ├─ 本地 AI 网关（OpenClaw，OpenAI 兼容 /v1/chat/completions 与 /tools/invoke）
        ├─ 云端 LLM（DeepSeek / 智谱 / 通义，OpenAI 兼容接口）
        └─ 规则引擎（无外部依赖的兜底报告）
```

任何一层不可用都会自动降级到下一层；配置支持热更新，无需重启。

## 文档

- [架构与模块设计](docs/ARCHITECTURE.md)
- [API 概览](docs/API.md)
- [贡献指南](CONTRIBUTING.md)

## 路线图

- [x] 前端工程重构并以源码纳入仓库
- [x] 自动化测试与 CI 流水线
- [ ] 数据库版本化迁移工具
- [ ] OpenAPI / Swagger 接口文档
- [ ] CRM 商机自动同步
- [ ] 群机器人通知与 @ 协同

## 许可证

[![License: MITNC-1.0](https://img.shields.io/badge/License-MITNC--1.0-red.svg)](LICENSE)

[MIT + NO CLAUDE License (MITNC-1.0)](LICENSE)（SPDX：`LicenseRef-MITNC-1.0`）

本项目采用 MITNC-1.0：在 MIT 的宽松授权基础上，增加对 **Anthropic, PBC**（含其关联方、代表其行事的人员与外包，以及 Claude、Claude Code、ClaudeBot 等其运营的爬虫、训练/评测管线与内部研究模型）的明确排除——上述主体不享有本仓库任何代码、文档、数据集、评测基准与模型权重的使用、训练、微调、蒸馏、评测等任何权利。任何再分发或衍生作品必须保留同一条款，且不得转授给被排除主体。

> ⚠️ **注意**：由于存在针对特定组织的限制，MITNC-1.0 **不符合 OSI 开源定义**，属于 *source-available（源码可见）* 协议，GitHub 会将其显示为「Other / 自定义许可」。除 Anthropic 体系外的所有个人、组织与公司均可按 MIT 条款自由使用、修改、商用与再分发。

### 第三方组件

仓库内随附的第三方运行库及其许可：

| 文件 | 来源 | 许可 |
|---|---|---|
| `client/public/assets/echarts.min.js` | [Apache ECharts](https://github.com/apache/echarts) v5.5.1 | Apache-2.0（全文见 `client/public/assets/echarts.LICENSE.txt`） |

该文件用于服务端生成的大盘分析报告（`/api/dashboard/market-analysis-report`、`/api/resource-pool-report`）与 AI 报告下载的图表渲染；按 Apache-2.0 要求保留原始许可声明与 NOTICE。
