-- 商机管理与协同推进平台 数据库初始化脚本

-- 创建数据库
CREATE DATABASE IF NOT EXISTS opportunity_management DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

USE opportunity_management;

-- ----------------------------
-- 1. 用户表
-- ----------------------------
CREATE TABLE IF NOT EXISTS `users` (
  `id` VARCHAR(36) PRIMARY KEY,
  `employee_id` VARCHAR(50) NOT NULL UNIQUE COMMENT '工号',
  `password_hash` VARCHAR(255) NOT NULL COMMENT '密码哈希',
  `name` VARCHAR(100) NOT NULL COMMENT '用户姓名',
  `avatar` VARCHAR(500) COMMENT '头像URL',
  `phone` VARCHAR(20) COMMENT '手机号',
  `email` VARCHAR(100) COMMENT '邮箱',
  `department` VARCHAR(100) COMMENT '部门',
  `role` ENUM('admin', 'user') DEFAULT 'user' COMMENT '角色',
  `status` TINYINT DEFAULT 1 COMMENT '状态 0:禁用 1:启用',
  `last_login_at` DATETIME COMMENT '最后登录时间',
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX `idx_employee_id` (`employee_id`),
  INDEX `idx_status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='用户表';

-- ----------------------------
-- 2. 商机表
-- ----------------------------
CREATE TABLE IF NOT EXISTS `opportunities` (
  `id` VARCHAR(36) PRIMARY KEY,
  `name` VARCHAR(200) NOT NULL COMMENT '商机名称',
  `customer_name` VARCHAR(200) COMMENT '客户名称',
  `predicted_amount` DECIMAL(15,2) DEFAULT 0 COMMENT '预测金额(万元)',
  `profit` DECIMAL(15,2) DEFAULT 0 COMMENT '毛利(万元)',
  `products` VARCHAR(500) COMMENT '关联产品，多个用逗号分隔',
  `stage` VARCHAR(50) COMMENT '当前阶段',
  `owner_id` VARCHAR(36) COMMENT '负责人ID',
  `expected_close_date` DATE COMMENT '预计结单日期',
  `level` ENUM('S', 'A', 'B', 'C') DEFAULT 'C' COMMENT '项目级别',
  `current_progress` TEXT COMMENT '当前进展',
  `next_plan` TEXT COMMENT '下一步计划',
  `risks` TEXT COMMENT '风险与阻碍',
  `last_progress_update` DATETIME COMMENT '最后进展更新时间',
  `crm_id` VARCHAR(100) COMMENT 'CRM系统ID',
  `status` TINYINT DEFAULT 1 COMMENT '状态 0:禁用 1:启用',
  `created_by` VARCHAR(36) COMMENT '创建人',
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX `idx_name` (`name`),
  INDEX `idx_customer` (`customer_name`),
  INDEX `idx_level` (`level`),
  INDEX `idx_stage` (`stage`),
  INDEX `idx_owner` (`owner_id`),
  INDEX `idx_status` (`status`),
  INDEX `idx_created_at` (`created_at`),
  FOREIGN KEY (`owner_id`) REFERENCES `users`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='商机表';

-- ----------------------------
-- 3. 商机进展历史表
-- ----------------------------
CREATE TABLE IF NOT EXISTS `opportunity_progress_history` (
  `id` VARCHAR(36) PRIMARY KEY,
  `opportunity_id` VARCHAR(36) NOT NULL COMMENT '商机ID',
  `field_name` VARCHAR(50) COMMENT '变更字段',
  `old_value` TEXT COMMENT '旧值',
  `new_value` TEXT COMMENT '新值',
  `operator_id` VARCHAR(36) COMMENT '操作人',
  `remark` TEXT COMMENT '备注',
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  INDEX `idx_opportunity` (`opportunity_id`),
  INDEX `idx_created_at` (`created_at`),
  FOREIGN KEY (`opportunity_id`) REFERENCES `opportunities`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='商机进展历史表';

-- ----------------------------
-- 4. 自定义字段配置表
-- ----------------------------
CREATE TABLE IF NOT EXISTS `custom_fields` (
  `id` VARCHAR(36) PRIMARY KEY,
  `field_name` VARCHAR(100) NOT NULL COMMENT '字段名称',
  `field_code` VARCHAR(50) NOT NULL UNIQUE COMMENT '字段编码',
  `field_type` ENUM('text', 'number', 'select', 'multi_select', 'date', 'person', 'rich_text') NOT NULL COMMENT '字段类型',
  `default_value` VARCHAR(500) COMMENT '默认值',
  `is_required` TINYINT DEFAULT 0 COMMENT '是否必填 0:否 1:是',
  `is_filterable` TINYINT DEFAULT 1 COMMENT '是否用于筛选 0:否 1:是',
  `is_system` TINYINT DEFAULT 0 COMMENT '是否系统字段 0:自定义 1:系统',
  `options` JSON COMMENT '选项列表(用于select/multi_select类型)',
  `display_order` INT DEFAULT 0 COMMENT '显示顺序',
  `width` INT DEFAULT 150 COMMENT '列宽',
  `status` TINYINT DEFAULT 1 COMMENT '状态 0:禁用 1:启用',
  `created_by` VARCHAR(36) COMMENT '创建人',
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX `idx_field_code` (`field_code`),
  INDEX `idx_status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='自定义字段配置表';

-- ----------------------------
-- 5. 商机自定义字段值表
-- ----------------------------
CREATE TABLE IF NOT EXISTS `opportunity_custom_field_values` (
  `id` VARCHAR(36) PRIMARY KEY,
  `opportunity_id` VARCHAR(36) NOT NULL COMMENT '商机ID',
  `field_id` VARCHAR(36) NOT NULL COMMENT '字段ID',
  `field_code` VARCHAR(50) NOT NULL COMMENT '字段编码',
  `field_type` VARCHAR(20) NOT NULL COMMENT '字段类型',
  `value` TEXT COMMENT '字段值',
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY `uk_opportunity_field` (`opportunity_id`, `field_id`),
  INDEX `idx_opportunity` (`opportunity_id`),
  INDEX `idx_field` (`field_id`),
  FOREIGN KEY (`opportunity_id`) REFERENCES `opportunities`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`field_id`) REFERENCES `custom_fields`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='商机自定义字段值表';

-- ----------------------------
-- 6. 评论表
-- ----------------------------
CREATE TABLE IF NOT EXISTS `comments` (
  `id` VARCHAR(36) PRIMARY KEY,
  `opportunity_id` VARCHAR(36) NOT NULL COMMENT '商机ID',
  `content` TEXT NOT NULL COMMENT '评论内容',
  `mentions` JSON COMMENT '@提及的用户ID列表',
  `parent_id` VARCHAR(36) COMMENT '父评论ID(回复)',
  `created_by` VARCHAR(36) NOT NULL COMMENT '评论人',
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX `idx_opportunity` (`opportunity_id`),
  INDEX `idx_parent` (`parent_id`),
  FOREIGN KEY (`opportunity_id`) REFERENCES `opportunities`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='评论表';

-- ----------------------------
-- 7. Review任务表
-- ----------------------------
CREATE TABLE IF NOT EXISTS `reviews` (
  `id` VARCHAR(36) PRIMARY KEY,
  `opportunity_id` VARCHAR(36) NOT NULL COMMENT '商机ID',
  `title` VARCHAR(200) COMMENT 'Review标题',
  `content` TEXT COMMENT 'Review内容',
  `status` ENUM('pending', 'in_progress', 'completed', 'cancelled') DEFAULT 'pending' COMMENT '状态',
  `scheduled_at` DATETIME COMMENT '计划Review时间',
  `reviewer_ids` JSON COMMENT 'Review参与人ID列表',
  `result` TEXT COMMENT 'Review结论',
  `created_by` VARCHAR(36) NOT NULL COMMENT '创建人',
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX `idx_opportunity` (`opportunity_id`),
  INDEX `idx_status` (`status`),
  FOREIGN KEY (`opportunity_id`) REFERENCES `opportunities`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Review任务表';

-- ----------------------------
-- 8. 操作日志表
-- ----------------------------
CREATE TABLE IF NOT EXISTS `operation_logs` (
  `id` VARCHAR(36) PRIMARY KEY,
  `entity_type` VARCHAR(50) NOT NULL COMMENT '实体类型',
  `entity_id` VARCHAR(36) NOT NULL COMMENT '实体ID',
  `operation` VARCHAR(20) NOT NULL COMMENT '操作类型',
  `field_name` VARCHAR(50) COMMENT '变更字段',
  `old_value` TEXT COMMENT '旧值',
  `new_value` TEXT COMMENT '新值',
  `operator_id` VARCHAR(36) COMMENT '操作人',
  `ip_address` VARCHAR(50) COMMENT 'IP地址',
  `user_agent` VARCHAR(500) COMMENT '浏览器信息',
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  INDEX `idx_entity` (`entity_type`, `entity_id`),
  INDEX `idx_operator` (`operator_id`),
  INDEX `idx_created_at` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='操作日志表';

-- ----------------------------
-- 9. 导出任务表
-- ----------------------------
CREATE TABLE IF NOT EXISTS `export_tasks` (
  `id` VARCHAR(36) PRIMARY KEY,
  `file_name` VARCHAR(200) COMMENT '导出文件名',
  `file_path` VARCHAR(500) COMMENT '文件路径',
  `status` ENUM('pending', 'processing', 'completed', 'failed') DEFAULT 'pending' COMMENT '状态',
  `total_count` INT DEFAULT 0 COMMENT '总记录数',
  `exported_count` INT DEFAULT 0 COMMENT '已导出数',
  `filter_criteria` JSON COMMENT '筛选条件',
  `error_message` TEXT COMMENT '错误信息',
  `created_by` VARCHAR(36) NOT NULL COMMENT '创建人',
  `completed_at` DATETIME COMMENT '完成时间',
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  INDEX `idx_status` (`status`),
  INDEX `idx_created_by` (`created_by`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='导出任务表';

-- ----------------------------
-- 11. 级别规则配置表
-- ----------------------------
CREATE TABLE IF NOT EXISTS `level_rules` (
  `id` VARCHAR(36) PRIMARY KEY,
  `level` ENUM('S', 'A', 'B', 'C') NOT NULL COMMENT '级别',
  `field` VARCHAR(50) NOT NULL COMMENT '判断字段',
  `operator` VARCHAR(20) NOT NULL COMMENT '运算符',
  `value` VARCHAR(100) NOT NULL COMMENT '判断值',
  `is_active` TINYINT DEFAULT 1 COMMENT '是否启用',
  `priority` INT DEFAULT 0 COMMENT '优先级',
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX `idx_level` (`level`),
  INDEX `idx_priority` (`priority`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='级别规则配置表';
