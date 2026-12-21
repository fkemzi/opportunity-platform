# 贡献指南

感谢关注本项目！欢迎提交 Issue 反馈问题，或通过 Pull Request 参与改进。

## 开发环境

- Node.js >= 18（CI 使用 Node 20）
- pnpm 9.15.4（仓库 `package.json` 已声明 `packageManager`，建议通过 corepack 启用）
- MySQL 8.0
- Redis 6+（可选；未启动时相关能力自动降级）

```bash
# 1. 安装依赖
pnpm install

# 2. 初始化数据库（先建库或直接执行脚本，脚本内含 CREATE DATABASE IF NOT EXISTS）
mysql -uroot -p < database/init.sql
mysql -uroot -p < database/seed.sql

# 3. 配置环境变量（复制模板后按需修改）
cp server/.env.example server/.env

# 4. 构建 shared 并启动后端（端口 3001）
pnpm build:shared
pnpm dev

# 5. 另开终端启动前端开发服务器（端口 5173，/api 代理到 3001）
pnpm dev:client
```

前端位于 `client/`（React 18 + TypeScript + Vite + Ant Design 5 + AG Grid + Recharts）。生产构建由 `pnpm build` 一并完成，Express 会托管 `client/dist`。

## 提交前检查

```bash
pnpm lint          # 后端 ESLint，必须 0 error（warning 不阻塞）
pnpm typecheck     # 前端 TypeScript 类型检查
pnpm build         # 构建 shared 与 client（tsc --noEmit && vite build）
pnpm smoke         # 启动服务后运行，需设置 ADMIN_PASSWORD
```

CI 会在每个 PR 上以 MySQL 8 + Redis 7 自动执行以上流程（见 `.github/workflows/ci.yml`）。

## 分支与提交

- 从 `main` 拉出分支开发：`feat/xxx`、`fix/xxx`、`docs/xxx`
- 提交信息简明说明「做了什么」，一个提交聚焦一件事
- 提交 PR 时请填写模板中的变更说明与验证方式

## 数据库改动

- `database/init.sql` 是**新库的唯一事实来源**：新增表/列/索引请直接维护在此文件中，并保持可重复执行（`CREATE TABLE IF NOT EXISTS`、默认数据 `INSERT ... SELECT ... WHERE NOT EXISTS`）
- 仅用于已有旧库升级的变更，另写 `database/migrate_*.sql` 并注明适用版本，避免与新库初始化重复
- 修改模型（`server/src/models/index.js`）时请同步核对列名、类型、可空性与表结构一致
- 需要演示数据时同步更新 `database/seed.sql`（使用 `demo-` 前缀，保证可重复执行）

## 环境变量

- 新增环境变量必须同步补充到 `server/.env.example` 并在 README / 文档中说明
- **禁止**把真实 `.env`、密钥、令牌提交到仓库

## 数据与隐私红线

- 仓库内只允许出现虚构的演示数据（统一使用 `example.com` 邮箱、`demo-` 前缀 ID、虚构公司名）
- 请勿提交真实客户名、真实联系方式、内网 IP/域名、生产账号口令或任何业务导出文件
- 演示账号统一口令 `Demo@1234` 仅用于本地与 CI

## 代码风格

- 遵循现有实际风格（后端 `server/.eslintrc.cjs`，前端 `client/tsconfig.json` 开启 `strict`，统一 `.prettierrc`）
- 前端接口调用统一走 `client/src/api/index.ts`（已内置 Cookie/Bearer 与 CSRF 头处理），页面中用 `getErrorMessage` 处理报错提示
- 接口返回保持统一结构 `{ code, message, data }`
- 路由新增前确认前缀与挂载顺序（如 `/api/opportunities/normal` 必须先于 `/api/opportunities` 注册）

## 许可证与贡献授权

- 本仓库采用 [MIT + NO CLAUDE License (MITNC-1.0)](LICENSE)（SPDX：`LicenseRef-MITNC-1.0`）：MIT 宽松授权 + 排除 Anthropic, PBC 及其关联方/人员/爬虫/训练与评测管线/内部研究模型
- 你提交的 PR 贡献将以与本仓库相同的 MITNC-1.0 协议发布；若你的贡献基于他人已有的 MIT/Apache-2.0/BSD/GPL 代码，请**保留其原始版权与许可声明**，不要替换上游声明
- 再分发或衍生作品需保留版权声明、许可声明与第 2 条（NO CLAUDE EXCLUSION），并同样不得转授给被排除主体
- 该协议因存在针对特定组织的限制，**不属于 OSI 开源协议**，而属于 source-available（源码可见）协议

## 安全问题

如发现安全漏洞，请勿直接开公开 Issue，请通过仓库主页公布的联系方式私下反馈。
