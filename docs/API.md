# API 概览

后端基于 Express，默认监听 `http://localhost:3001`。本文件给出通用约定与各模块的主要接口；完整参数与响应结构以 `server/src/routes/` 源码为准。

## 通用约定

- **响应格式**：统一返回 JSON `{ code, message, data }`，`code: 0` 表示成功；错误时 HTTP 状态码与 `code` 保持一致（如 401、403、404、500）。
- **鉴权**：除 `/api/health` 与 `/api/auth/login`、`/api/auth/register` 外，均需登录态。支持两种方式：
  1. Cookie：登录后下发 httpOnly 的 `opm_token`（有效期 7 天），浏览器自动携带；
  2. Header：`Authorization: Bearer <token>`（`POST /api/auth/login` 响应中的 `data.token`），兼容脚本/测试调用。
- **CSRF 防护**：登录后同时下发非 httpOnly 的 `opm_csrf` Cookie。存在该 Cookie 时，所有非 `GET/HEAD/OPTIONS` 请求必须带 `X-XSRF-TOKEN` 请求头且值与 Cookie 一致，否则返回 403；纯 Bearer 调用（无 Cookie）自动豁免。登录接口自身豁免。
- **分页**：列表接口通用 `page`、`pageSize` 查询参数；返回 `data` 中通常包含 `list`、`total`、`page`、`pageSize`。
- **权限**：`admin` / `user` 两种角色；部分写操作要求管理员或商机负责人（路由内校验）。
- **降级**：Redis 不可用时，缓存、登录限流与定时任务分布式锁自动降级放行；OpenClaw / 云端 LLM 不可用时 AI 报告降级到规则引擎。

## 核心认证流程

```bash
# 1. 登录（管理员演示账号）
curl -X POST http://localhost:3001/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"employeeId":"admin","password":"Demo@1234"}'

# 2. 携带 Bearer token 访问
curl http://localhost:3001/api/auth/me -H "Authorization: Bearer <token>"
```

## 模块与主要接口

### 系统

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/health` | 健康检查（无需登录） |
| POST | `/api/auth/register` | 注册 |
| POST | `/api/auth/login` | 登录，返回 token 并下发 Cookie |
| POST | `/api/auth/logout` | 登出 |
| GET | `/api/search` | 全局搜索（返回项的 `_route` 为前端路由：`/opportunities`、`/review`、`/review?tab=batches`） |

### 商机

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/opportunities` | 重点商机列表（筛选 + 分页） |
| POST | `/api/opportunities` | 新建重点商机 |
| GET | `/api/opportunities/:id/detail` | 商机详情 |
| PUT | `/api/opportunities/:id` | 更新商机 |
| PUT | `/api/opportunities/:id/progress` | 更新当前进展/下一步/风险 |
| PUT | `/api/opportunities/:id/close` | 关闭并移入回收站 |
| POST | `/api/opportunities/:id/restore` | 从回收站恢复 |
| DELETE | `/api/opportunities/:id` | 移入回收站 |
| DELETE | `/api/opportunities/:id/permanent` | 永久删除 |
| GET | `/api/opportunities/recycle-bin/list` | 回收站列表 |
| GET | `/api/opportunities/won/list` | 赢单列表 |
| GET | `/api/opportunities/statistics` | 商机统计 |
| GET | `/api/opportunities/statistics/insights` | 统计洞察 |
| GET | `/api/opportunities/quality-report` | 数据质量报告 |
| GET/POST | `/api/opportunities/:id/followups` | 跟进记录列表/新增 |
| GET | `/api/opportunities/export` | 导出当前筛选结果（支持 `keyword`/`level`/`stage`/`region`/`province`/`ownerName`/`presalesOwner`，权限范围与列表一致） |

普通商机（`/api/opportunities/normal`）：列表、增删改查、模板下载、Excel 导入（`POST /upload-import`）、`POST /:id/promote` 一键升级为重点商机（同步写入复核池与升级日志），`GET /promotion-logs`、`GET /promotion-stats`。

### 复核流水线

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/review-opportunities` | 复核池列表（按批次/状态筛选） |
| POST | `/api/review-opportunities/:id/select` | 选中 |
| POST | `/api/review-opportunities/:id/reject` | 驳回 |
| POST | `/api/review-opportunities/batch` | 批量流转状态 |
| POST | `/api/review-opportunities/approve` | 批量审批通过并写入重点商机 |
| GET | `/api/import-batches` | 导入批次列表 |
| POST | `/api/import-batches/:id/clear` | 清空指定批次复核数据 |

### 看板与报表

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/dashboard/overview` | 看板总览 |
| GET | `/api/dashboard/review-pipeline` | 复核流水线统计 |
| GET | `/api/dashboard/market-analysis` | 市场分析 |
| GET | `/api/weekly-report/summary` | 周报汇总 |
| POST | `/api/weekly-report/generate` | 生成周报 |
| GET | `/api/weekly-report/stalled` | 停滞商机 |
| GET | `/api/key-archives` | 重点商机周存档 |
| GET | `/api/key-archives/compare/:weekNumber` | 周对比 |
| GET | `/api/resource-pool-report` | 资源池报表 |
| POST | `/api/exports` | 创建异步导出任务（body 为筛选条件，返回任务 id） |
| GET | `/api/exports/:id` | 查询导出任务状态与记录数 |
| GET | `/api/exports/:id/download` | 下载导出任务文件 |

### 风险、规则与待办

| 方法 | 路径 | 说明 |
|---|---|---|
| POST | `/api/risk/scan` | 手动触发风险扫描（命中的规则会生成风险待办） |
| GET | `/api/risk/active` | 生效中的风险记录 |
| GET | `/api/risk/stats/level`、`/stats/type`、`/stats/trend` | 风险分维度统计 |
| GET/POST/PUT/DELETE | `/api/rules/key-rules` | 重点商机自动升级规则 |
| GET/POST/PUT/DELETE | `/api/rules/risk-rules` | 风险规则 |
| POST | `/api/rules/evaluate-batch` | 批量评估 |
| POST | `/api/rules/auto-upgrade` | 自动升级 |
| GET/POST/PUT/DELETE | `/api/todos` | 待办 CRUD、批量流转、统计、跟进 |
| GET/POST/PUT/DELETE | `/api/key-todos` | 重点商机待办 CRUD |

### 基础数据与系统管理

| 方法 | 路径 | 说明 |
|---|---|---|
| GET/POST/PUT/DELETE | `/api/products` | 销售品（SKU、价格、成本、毛利率） |
| GET/POST/PUT/DELETE | `/api/custom-fields` | 自定义字段配置 |
| GET/POST/DELETE | `/api/comments` | 商机评论 |
| GET/POST/PUT/DELETE | `/api/reviews` | 商机评审 |
| GET | `/api/operation-logs` | 操作日志（管理员可查全部，`/my` 仅本人） |
| GET/PUT | `/api/users`、`/api/users/:id` | 用户管理；`PUT /api/users/profile`、`PUT /api/users/change-password` 个人设置 |
| POST | `/api/ai-reports/generate`、`/analyze-all` | AI 分析报告（单条/批量） |
| GET/PUT | `/api/ai-settings` | AI 模型配置与密钥（存库） |

### 运维

| 方法 | 路径 | 说明 |
|---|---|---|
| POST | `/api/backup/full` | 触发全量备份 |
| GET | `/api/backup/history` | 备份历史 |
| GET | `/api/backup/download/:name` | 下载备份 |
| DELETE | `/api/backup/:name` | 删除备份 |

## 前端入口覆盖情况

后端接口全部可用，但下列接口当前**前端没有对应页面入口**，仅供 API 直接调用或脚本集成；文档中列出不代表界面里能点到：

| 接口 | 现状 |
|---|---|
| `/api/comments` | 商机评论接口，前端未提供评论界面 |
| `/api/reviews` | 商机评审接口，前端未提供评审界面 |
| `/api/key-todos` | 重点商机待办，前端待办页走 `/api/todos` |
| `/api/backup/*` | 备份运维接口，前端未提供管理界面 |
| `/api/exports` | 后台导出任务接口，前端当前使用 `/api/opportunities/export` 同步导出 |
| `/api/resource-pool-report` | 与 `/api/dashboard/market-analysis-report` 同源模板，后者为前端实际使用的入口 |

## 冒烟测试

`server/test/smoke.mjs` 覆盖了健康检查、登录/鉴权、商机/销售品/待办 CRUD（含销售品关键字筛选）、看板统计、升级日志、风险扫描、搜索路由与导出等主链路，可作为接口联调的参考客户端：

```bash
ADMIN_EMPLOYEE_ID=admin ADMIN_PASSWORD=Demo@1234 BASE_URL=http://localhost:3001 node server/test/smoke.mjs
```
