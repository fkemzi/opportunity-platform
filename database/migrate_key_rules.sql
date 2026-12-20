-- 重点商机判定规则表
CREATE TABLE IF NOT EXISTS `key_opportunity_rules` (
  `id` INT AUTO_INCREMENT PRIMARY KEY COMMENT '规则ID',
  `name` VARCHAR(100) NOT NULL COMMENT '规则名称',
  `field` VARCHAR(50) NOT NULL COMMENT '判定字段',
  `operator` VARCHAR(20) NOT NULL COMMENT '操作符: >=, <=, >, <, =, !=, in, notIn, contains, notContains',
  `value` VARCHAR(500) NOT NULL COMMENT '判定值，多值用逗号分隔',
  `logic` VARCHAR(10) DEFAULT 'AND' COMMENT '与上一条规则的关系: AND, OR',
  `priority` INT DEFAULT 0 COMMENT '优先级，数字越大优先级越高',
  `enabled` TINYINT(1) DEFAULT 1 COMMENT '是否启用: 0-禁用, 1-启用',
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `created_by` VARCHAR(50) DEFAULT NULL,
  `remark` VARCHAR(500) DEFAULT NULL COMMENT '规则说明',
  INDEX `idx_enabled` (`enabled`),
  INDEX `idx_priority` (`priority`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='重点商机判定规则表';

-- 风险判定规则表
CREATE TABLE IF NOT EXISTS `risk_rules` (
  `id` INT AUTO_INCREMENT PRIMARY KEY COMMENT '规则ID',
  `name` VARCHAR(100) NOT NULL COMMENT '规则名称',
  `type` VARCHAR(50) NOT NULL COMMENT '风险类型',
  `field` VARCHAR(50) DEFAULT NULL COMMENT '判定字段',
  `operator` VARCHAR(20) DEFAULT NULL COMMENT '操作符',
  `value` VARCHAR(500) DEFAULT NULL COMMENT '判定值',
  `params` JSON DEFAULT NULL COMMENT '额外参数，如天数、百分比等',
  `level` VARCHAR(10) DEFAULT 'medium' COMMENT '风险等级: high, medium, low',
  `enabled` TINYINT(1) DEFAULT 1 COMMENT '是否启用',
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `remark` VARCHAR(500) DEFAULT NULL,
  INDEX `idx_enabled` (`enabled`),
  INDEX `idx_type` (`type`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='风险判定规则表';

-- 商机存档记录表（按周快照）
CREATE TABLE IF NOT EXISTS `opportunity_snapshots` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `opportunity_id` INT NOT NULL COMMENT '原商机ID',
  `week_number` VARCHAR(10) NOT NULL COMMENT '周次，如 2025-W01',
  `snapshot_date` DATE NOT NULL COMMENT '快照日期',
  `data` JSON NOT NULL COMMENT '商机数据快照',
  `stage` VARCHAR(50) DEFAULT NULL COMMENT '快照时的阶段',
  `predicted_amount` DECIMAL(15,2) DEFAULT 0 COMMENT '快照时的金额',
  `level` VARCHAR(10) DEFAULT NULL COMMENT '快照时的级别',
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  INDEX `idx_week` (`week_number`),
  INDEX `idx_opportunity` (`opportunity_id`),
  INDEX `idx_date` (`snapshot_date`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='商机周快照表';

-- 初始化默认的重点商机判定规则
INSERT INTO `key_opportunity_rules` (`name`, `field`, `operator`, `value`, `logic`, `priority`, `remark`) VALUES
('金额>=100万', 'predictedAmount', '>=', '100', 'AND', 100, '预测签约金额大于等于100万元'),
('级别S/A', 'level', 'in', 'S,A', 'AND', 90, '商机级别为S或A'),
('非终态', 'stage', 'notIn', '赢单,输单', 'AND', 80, '商机尚未结束');

-- 初始化默认的风险判定规则
INSERT INTO `risk_rules` (`name`, `type`, `field`, `operator`, `value`, `params`, `level`, `remark`) VALUES
('阶段停滞', 'stage_stagnant', 'stageUpdateDate', '<', 'NOW', '{"days": 14}', 'high', '阶段超过14天未更新'),
('赢单概率低', 'probability_low', 'probability', '<', '30', NULL, 'medium', '赢单概率低于30%'),
('未跟进', 'no_followup', 'lastFollowUpDate', '<', 'NOW', '{"days": 7}', 'medium', '超过7天未跟进'),
('金额下降', 'amount_reduced', 'amountChange', '<', '0', '{"percent": -0.1}', 'high', '预测金额下降超过10%');
