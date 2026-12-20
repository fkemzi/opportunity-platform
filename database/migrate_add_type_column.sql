-- 添加商机类型字段和升级相关字段
-- 执行前请先备份数据库

ALTER TABLE opportunities
ADD COLUMN `type` ENUM('normal', 'key') NOT NULL DEFAULT 'key' COMMENT '商机类型: normal=普通商机, key=重点项目' AFTER `created_by`;

ALTER TABLE opportunities
ADD COLUMN `promoted_at` DATETIME DEFAULT NULL COMMENT '升级为重点项目的时间' AFTER `type`;

ALTER TABLE opportunities
ADD COLUMN `promoted_by` CHAR(36) DEFAULT NULL COMMENT '升级操作人' AFTER `promoted_at`;

-- 为所有现有商机设置默认type
UPDATE opportunities SET `type` = 'key' WHERE `type` IS NULL;

-- 可选：添加索引优化查询
CREATE INDEX idx_opportunities_type ON opportunities(`type`);
CREATE INDEX idx_opportunities_type_status ON opportunities(`type`, `status`);