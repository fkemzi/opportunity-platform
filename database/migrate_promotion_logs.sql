-- 商机升级日志表
CREATE TABLE IF NOT EXISTS `promotion_logs` (
  `id` char(36) NOT NULL,
  `opportunity_id` char(36) NOT NULL COMMENT '商机ID',
  `opportunity_name` varchar(200) NOT NULL COMMENT '商机名称',
  `customer_name` varchar(200) COMMENT '客户名称',
  `operator_id` char(36) COMMENT '操作人ID',
  `operator_name` varchar(100) COMMENT '操作人姓名',
  `promoted_at` datetime NOT NULL COMMENT '升级时间',
  `remarks` text COMMENT '备注',
  `created_at` datetime DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_opportunity_id` (`opportunity_id`),
  KEY `idx_operator_id` (`operator_id`),
  KEY `idx_promoted_at` (`promoted_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='商机升级日志';
