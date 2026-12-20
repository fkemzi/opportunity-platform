-- 待办事项增强迁移（已存在的字段跳过）

-- 添加类型字段（如果不存在）
-- ALTER TABLE todos ADD COLUMN type ENUM('risk', 'followup', 'other') DEFAULT 'other' COMMENT '待办类型';

-- 添加风险等级字段（如果不存在）
-- ALTER TABLE todos ADD COLUMN risk_level ENUM('high', 'medium', 'low') DEFAULT NULL COMMENT '风险等级';

-- 添加完成时间（如果不存在）
-- ALTER TABLE todos ADD COLUMN completed_at DATETIME DEFAULT NULL COMMENT '完成时间';

-- 添加来源规则ID（如果不存在）
-- ALTER TABLE todos ADD COLUMN source_rule_id INT DEFAULT NULL COMMENT '来源规则ID';

-- 添加索引（使用正确的列名 assignee_id）
ALTER TABLE todos ADD INDEX idx_type (type);
ALTER TABLE todos ADD INDEX idx_risk_level (risk_level);
ALTER TABLE todos ADD INDEX idx_assignee_status (assignee_id, status);
ALTER TABLE todos ADD INDEX idx_due_date (due_date);
