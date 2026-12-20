-- 重点商机按周存档表
-- 每周对 status=1 且 type=key 的商机全字段做一次快照，便于回溯和历史对比
-- (opportunity_id, week_number) 唯一，避免同一周重复入库

CREATE TABLE IF NOT EXISTS `key_opportunity_archives` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `opportunity_id` VARCHAR(36) NOT NULL COMMENT '原商机ID（opportunities.id）',
  `week_number` VARCHAR(10) NOT NULL COMMENT 'ISO 周次，例如 2025-W28',
  `snapshot_date` DATE NOT NULL COMMENT '快照日期（周日）',
  -- 业务字段冗余存储，便于按维度统计
  `name` VARCHAR(200) NOT NULL COMMENT '商机名称',
  `customer_name` VARCHAR(200) DEFAULT NULL COMMENT '客户名称',
  `region` VARCHAR(100) DEFAULT NULL COMMENT '大区',
  `province` VARCHAR(100) DEFAULT NULL COMMENT '省份',
  `level` VARCHAR(10) DEFAULT NULL COMMENT '级别 S/A/B/C',
  `stage` VARCHAR(50) DEFAULT NULL COMMENT '项目阶段',
  `predicted_amount` DECIMAL(15,2) DEFAULT 0 COMMENT '预计签约金额（元）',
  `profit` DECIMAL(15,2) DEFAULT 0 COMMENT '预计毛利（元）',
  `owner_id` VARCHAR(100) DEFAULT NULL COMMENT '所属人',
  `presales_owner` VARCHAR(100) DEFAULT NULL COMMENT '主责售前',
  `expected_close_date` VARCHAR(20) DEFAULT NULL COMMENT '签单预测',
  `project_risk` VARCHAR(50) DEFAULT NULL COMMENT '项目风险',
  `current_progress` TEXT COMMENT '最新进展',
  `next_plan` TEXT COMMENT '下步计划',
  `risk_description` TEXT COMMENT '风险描述',
  `risk_measures` TEXT COMMENT '风险应对措施',
  -- 完整快照数据，避免后续字段调整丢失历史
  `snapshot` JSON NOT NULL COMMENT '完整快照数据',
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY `uk_opp_week` (`opportunity_id`, `week_number`),
  INDEX `idx_week` (`week_number`),
  INDEX `idx_snapshot_date` (`snapshot_date`),
  INDEX `idx_opportunity` (`opportunity_id`),
  INDEX `idx_level` (`level`),
  INDEX `idx_region` (`region`),
  INDEX `idx_owner` (`owner_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='重点商机按周存档表';

-- 风险扫描执行日志（每次扫描的记录）
CREATE TABLE IF NOT EXISTS `risk_scan_logs` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `scan_date` DATETIME NOT NULL COMMENT '扫描时间',
  `scanned_count` INT DEFAULT 0 COMMENT '扫描商机数',
  `matched_count` INT DEFAULT 0 COMMENT '命中规则数',
  `created_todo_count` INT DEFAULT 0 COMMENT '生成的待办数',
  `details` JSON DEFAULT NULL COMMENT '命中详情 JSON',
  `trigger_type` VARCHAR(20) DEFAULT 'cron' COMMENT '触发方式: cron / manual',
  `operator_id` VARCHAR(36) DEFAULT NULL COMMENT '操作人',
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  INDEX `idx_scan_date` (`scan_date`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='风险扫描执行日志';

-- todos 表补充字段（按周存档的归档链路、风险上报溯源）
-- MySQL 8 不支持 ADD COLUMN IF NOT EXISTS，所以用存储过程做幂等
DROP PROCEDURE IF EXISTS _add_todo_columns;
DELIMITER //
CREATE PROCEDURE _add_todo_columns()
BEGIN
  IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'todos' AND COLUMN_NAME = 'source') THEN
    ALTER TABLE todos ADD COLUMN `source` VARCHAR(20) DEFAULT 'manual' COMMENT '来源: manual/risk/followup/auto';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'todos' AND COLUMN_NAME = 'risk_level') THEN
    ALTER TABLE todos ADD COLUMN `risk_level` ENUM('high','medium','low') DEFAULT NULL COMMENT '风险等级';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'todos' AND COLUMN_NAME = 'rule_id') THEN
    ALTER TABLE todos ADD COLUMN `rule_id` INT DEFAULT NULL COMMENT '触发的风险规则ID';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'todos' AND COLUMN_NAME = 'rule_name') THEN
    ALTER TABLE todos ADD COLUMN `rule_name` VARCHAR(100) DEFAULT NULL COMMENT '触发的风险规则名称';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'todos' AND COLUMN_NAME = 'archive_id') THEN
    ALTER TABLE todos ADD COLUMN `archive_id` INT DEFAULT NULL COMMENT '关联的周存档ID';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'todos' AND COLUMN_NAME = 'week_number') THEN
    ALTER TABLE todos ADD COLUMN `week_number` VARCHAR(10) DEFAULT NULL COMMENT '周次';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'todos' AND COLUMN_NAME = 'assignee_user_id') THEN
    ALTER TABLE todos ADD COLUMN `assignee_user_id` VARCHAR(36) DEFAULT NULL COMMENT '责任人用户ID';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'todos' AND COLUMN_NAME = 'completed_at') THEN
    ALTER TABLE todos ADD COLUMN `completed_at` DATETIME DEFAULT NULL COMMENT '完成时间';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'risk_rules' AND COLUMN_NAME = 'enabled') THEN
    ALTER TABLE risk_rules ADD COLUMN `enabled` TINYINT(1) DEFAULT 1 COMMENT '是否启用';
  END IF;
END //
DELIMITER ;

CALL _add_todo_columns();
DROP PROCEDURE _add_todo_columns;

-- 新增索引（用存储过程做幂等）
DROP PROCEDURE IF EXISTS _add_todo_indexes;
DELIMITER //
CREATE PROCEDURE _add_todo_indexes()
BEGIN
  IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'todos' AND INDEX_NAME = 'idx_todos_source') THEN
    CREATE INDEX idx_todos_source ON todos(`source`);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'todos' AND INDEX_NAME = 'idx_todos_rule') THEN
    CREATE INDEX idx_todos_rule ON todos(`rule_id`);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'todos' AND INDEX_NAME = 'idx_todos_week') THEN
    CREATE INDEX idx_todos_week ON todos(`week_number`);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'risk_rules' AND INDEX_NAME = 'idx_risk_rules_enabled') THEN
    CREATE INDEX idx_risk_rules_enabled ON risk_rules(`enabled`);
  END IF;
END //
DELIMITER ;

CALL _add_todo_indexes();
DROP PROCEDURE _add_todo_indexes;
