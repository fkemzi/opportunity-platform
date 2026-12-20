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

# 4. 构建 shared 并启动后端
pnpm build:shared
pnpm dev
```

## 提交前检查

```bash
pnpm lint          # 必须 0 error（warning 不阻塞）
pnpm build:shared  # 修改 shared/src 后必须重新构建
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

- 遵循现有 ESLint / Prettier 配置（`server/.eslintrc.cjs`、`.prettierrc`）
- 接口返回保持统一结构 `{ code, message, data }`
- 路由新增前确认前缀与挂载顺序（如 `/api/opportunities/normal` 必须先于 `/api/opportunities` 注册）

## 安全问题

如发现安全漏洞，请勿直接开公开 Issue，请通过仓库主页公布的联系方式私下反馈。
