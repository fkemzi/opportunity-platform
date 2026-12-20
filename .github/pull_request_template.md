## 变更说明

- 

## 关联 Issue

Closes #

## 验证方式

- [ ] `pnpm lint` 通过
- [ ] `pnpm build:shared`（如改动 `shared/`）
- [ ] `pnpm smoke` 通过（如涉及接口/模型/数据库）
- [ ] 数据库脚本改动已在全新库执行 `init.sql`（并可重复执行）验证

## 自查清单

- [ ] 未包含真实客户数据、密钥、内网地址等敏感信息
- [ ] 接口/模型/表结构改动保持一致（模型字段 ↔ `database/init.sql`）
- [ ] 新增环境变量已同步到 `server/.env.example`
- [ ] 文档已同步更新（README / docs）
