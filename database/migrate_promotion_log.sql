-- 商机升级日志表
USE opportunity_management;

CREATE TABLE IF NOT EXISTS `promotion_logs` (
  `id` VARCHAR(36) PRIMARY KEY COMMENT '日志ID',
  `opportunity_id` VARCHAR(36) NOT NULL COMMENT '商机ID',
  `opportunity_name` VARCHAR(200) NOT NULL COMMENT '商机名称',
  `customer_name` VARCHAR(200) COMMENT '客户名称',
  `operator_id` VARCHAR(36) COMMENT '操作人ID',
  `operator_name` VARCHAR(100) COMMENT '操作人姓名',
  `promoted_at` DATETIME NOT NULL COMMENT '升级时间',
  `remarks` TEXT COMMENT '备注说明',
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  INDEX `idx_opportunity_id` (`opportunity_id`),
  INDEX `idx_operator_id` (`operator_id`),
  INDEX `idx_promoted_at` (`promoted_at`),
  INDEX `idx_opportunity_name` (`opportunity_name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='商机升级日志表';
