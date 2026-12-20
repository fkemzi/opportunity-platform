-- 商机管理与协同推进平台 数据库初始化脚本

-- 创建数据库
CREATE DATABASE IF NOT EXISTS opportunity_management DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

USE opportunity_management;

-- ----------------------------
-- 1. 用户表
-- ----------------------------
CREATE TABLE IF NOT EXISTS `users` (
  `id` VARCHAR(36) PRIMARY KEY,
  `employee_no` VARCHAR(50) NOT NULL COMMENT '工号',
  `password` VARCHAR(255) NOT NULL COMMENT 'bcrypt 密码哈希',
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
  UNIQUE KEY `uk_employee_no` (`employee_no`),
  INDEX `idx_status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='用户表';

-- ----------------------------
-- 2. 商机表
-- ----------------------------
CREATE TABLE IF NOT EXISTS `opportunities` (
  `id` VARCHAR(36) PRIMARY KEY,
  `name` VARCHAR(200) NOT NULL COMMENT '商机名称',
  `opportunity_code` VARCHAR(100) COMMENT '商机编号',
  `customer_name` VARCHAR(200) COMMENT '客户名称',
  `final_user` VARCHAR(200) COMMENT '最终用户',
  `region` VARCHAR(100) COMMENT '大区',
  `province` VARCHAR(100) COMMENT '省份',
  `city` VARCHAR(50) COMMENT '地市',
  `district` VARCHAR(50) COMMENT '区县',
  `predicted_amount` DECIMAL(15,2) DEFAULT 0 COMMENT '预测金额(万元)',
  `profit` DECIMAL(15,2) DEFAULT 0 COMMENT '毛利(万元)',
  `project_total_profit` DECIMAL(15,2) DEFAULT NULL COMMENT '预估项目总毛利',
  `products` VARCHAR(500) COMMENT '关联产品，多个用逗号分隔',
  `product_type` VARCHAR(100) COMMENT '产品类型',
  `stage` VARCHAR(50) COMMENT '当前阶段',
  `level` ENUM('S', 'A', 'B', 'C', '公司级', '事业部级', '大区级', '其它') DEFAULT '其它' COMMENT '项目级别',
  `type` ENUM('normal', 'key') DEFAULT 'key' COMMENT '商机类型: normal=普通商机, key=重点项目',
  `l1l2` ENUM('L1', 'L2', 'L3') DEFAULT NULL COMMENT '重点项目分类: L1-正常推进, L2-需后续跟进, L3-大额项目',
  `owner_id` VARCHAR(36) COMMENT '负责人ID',
  `owner_name` VARCHAR(100) COMMENT '负责人姓名',
  `presales_owner` VARCHAR(100) COMMENT '售前负责人',
  `solution_manager` VARCHAR(100) COMMENT '解决方案经理',
  `expected_close_date` VARCHAR(20) COMMENT '预计结单日期',
  `expected_sign_date` DATE COMMENT '预计落单时间',
  `expected_receive_date` DATE COMMENT '预计签收日期',
  `opportunity_date` DATE COMMENT '商机日期',
  `crm_follow_date` DATE COMMENT 'CRM 跟进日期',
  `create_date` DATE COMMENT '创建日期',
  `lose_date` DATE COMMENT '丢单日期',
  `opportunity_source` VARCHAR(50) COMMENT '商机途径',
  `customer_type` VARCHAR(50) COMMENT '客户类型',
  `customer_level` VARCHAR(20) COMMENT '客户级别',
  `customer_stage` VARCHAR(50) COMMENT '客户阶段',
  `company_category` VARCHAR(50) COMMENT '公司类别',
  `level1_industry` VARCHAR(50) COMMENT '一级行业',
  `org_category` VARCHAR(50) COMMENT '组织类别',
  `department` VARCHAR(50) COMMENT '部门',
  `opportunity_provider` VARCHAR(100) COMMENT '商机提供者',
  `shared_person` VARCHAR(200) COMMENT '共享人',
  `final_user_select` VARCHAR(100) COMMENT '最终用户选择',
  `current_support` VARCHAR(20) COMMENT '当前支持度',
  `operator_type` VARCHAR(50) COMMENT '运营商类型',
  `operator_project_type` VARCHAR(50) COMMENT '运营商项目类型',
  `budget_approved` VARCHAR(20) COMMENT '预算是否批复',
  `contract_method` VARCHAR(50) COMMENT '预计签约方式',
  `contract_path` VARCHAR(200) COMMENT '签约路径',
  `receive_confidence` VARCHAR(20) COMMENT '签收把握度',
  `contract_confidence` VARCHAR(20) COMMENT '签约把握度',
  `is_pure_cooperation` TINYINT DEFAULT 0 COMMENT '是否纯合作 0:否 1:是',
  `customer_won` TINYINT DEFAULT 0 COMMENT '客户是否中标 0:否 1:是',
  `is_big_deal` TINYINT DEFAULT 0 COMMENT '是否大单 0:否 1:是',
  `big_deal_stage` VARCHAR(50) COMMENT '大单阶段',
  `big_deal_progress` TEXT COMMENT '大单进展',
  `key_flag` TINYINT DEFAULT 0 COMMENT '是否重点项目标记 0:否 1:是',
  `crm_key_flag` VARCHAR(50) COMMENT 'CRM 重点项目标记',
  `key_type` VARCHAR(50) COMMENT '重点项目类型',
  `key_health` VARCHAR(50) COMMENT '重点项目健康度',
  `health_basis` TEXT COMMENT '健康度依据',
  `competitors` VARCHAR(500) COMMENT '竞争对手',
  `current_progress` TEXT COMMENT '当前进展',
  `next_plan` TEXT COMMENT '下一步计划',
  `risks` TEXT COMMENT '风险与阻碍',
  `project_risk` VARCHAR(50) COMMENT '项目风险',
  `risk_description` TEXT COMMENT '风险描述',
  `risk_measures` TEXT COMMENT '应对措施',
  `risk_reason` TEXT COMMENT '风险异常原因汇总（风险扫描回写）',
  `weekly_progress` TEXT COMMENT '本周进展',
  `requirement_scenario` TEXT COMMENT '需求场景',
  `close_reason` TEXT COMMENT '关闭/赢输单原因',
  `lose_description` TEXT COMMENT '丢单说明',
  `exclude_amount` DECIMAL(15,2) DEFAULT 0 COMMENT '剔除金额',
  `exclude_reason` VARCHAR(200) COMMENT '剔除原因',
  `unfollowed_days` INT DEFAULT 0 COMMENT '未跟进天数',
  `year_value` VARCHAR(10) COMMENT '年',
  `quarter` VARCHAR(10) COMMENT '季度',
  `month_value` VARCHAR(10) COMMENT '月',
  `last_month_stage` VARCHAR(50) COMMENT '上月阶段',
  `last_quarter_stage` VARCHAR(50) COMMENT '上季度阶段',
  `last_progress_update` DATETIME COMMENT '最后进展更新时间',
  `last_operator` VARCHAR(100) COMMENT '最后操作人员',
  `imported_at` DATETIME COMMENT '导入时间',
  `crm_id` INT COMMENT 'CRM系统ID',
  `hide_from_normal_list` TINYINT DEFAULT 0 COMMENT '是否从普通商机列表隐藏 0:否 1:是',
  `promoted_at` DATETIME DEFAULT NULL COMMENT '升级为重点项目的时间',
  `promoted_by` VARCHAR(36) DEFAULT NULL COMMENT '升级操作人',
  `promote_reason` TEXT COMMENT '自动升级原因',
  `review_batch_id` VARCHAR(36) COMMENT '来源导入批次ID',
  `review_source_id` VARCHAR(36) COMMENT '来源复核记录ID',
  `status` TINYINT DEFAULT 1 COMMENT '状态 0:禁用 1:启用',
  `created_by` VARCHAR(36) COMMENT '创建人',
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX `idx_name` (`name`),
  INDEX `idx_customer` (`customer_name`),
  INDEX `idx_level` (`level`),
  INDEX `idx_stage` (`stage`),
  INDEX `idx_owner` (`owner_id`),
  INDEX `idx_owner_name` (`owner_name`),
  INDEX `idx_status` (`status`),
  INDEX `idx_type_status` (`type`, `status`),
  INDEX `idx_l1l2` (`l1l2`),
  INDEX `idx_city` (`city`),
  INDEX `idx_product_type` (`product_type`),
  INDEX `idx_region_province` (`region`, `province`),
  INDEX `idx_review_batch` (`review_batch_id`),
  INDEX `idx_crm_id` (`crm_id`),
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
  `entity_type` VARCHAR(50) COMMENT '实体类型',
  `entity_id` VARCHAR(36) COMMENT '实体ID',
  `operation` VARCHAR(20) NOT NULL COMMENT '操作类型',
  `field_name` VARCHAR(200) COMMENT '目标名称/变更字段',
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

-- ----------------------------
-- 12. 销售品表
-- ----------------------------
CREATE TABLE IF NOT EXISTS `products` (
  `id` VARCHAR(36) PRIMARY KEY,
  `name` VARCHAR(200) NOT NULL COMMENT '产品名称',
  `sku` VARCHAR(100) NOT NULL COMMENT 'SKU 编码',
  `category` VARCHAR(100) COMMENT '类目',
  `spec` VARCHAR(200) COMMENT '规格型号',
  `unit` VARCHAR(50) COMMENT '单位',
  `price` DECIMAL(15,2) DEFAULT 0 COMMENT '售价',
  `cost` DECIMAL(15,2) DEFAULT 0 COMMENT '成本',
  `profit_rate` DECIMAL(5,2) DEFAULT 0 COMMENT '毛利率(%)',
  `description` TEXT COMMENT '产品说明',
  `status` TINYINT DEFAULT 1 COMMENT '状态 0:停用 1:启用',
  `is_main` TINYINT DEFAULT 0 COMMENT '是否主推 0:否 1:是',
  `created_by` VARCHAR(36) COMMENT '创建人',
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY `uk_sku` (`sku`),
  INDEX `idx_category` (`category`),
  INDEX `idx_status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='销售品表';

-- ----------------------------
-- 13. 待办事项表
-- ----------------------------
CREATE TABLE IF NOT EXISTS `todos` (
  `id` VARCHAR(36) PRIMARY KEY,
  `content` TEXT NOT NULL COMMENT '待办事项内容',
  `due_date` DATE COMMENT '截止日期',
  `assignee_id` VARCHAR(100) COMMENT '责任人ID或姓名',
  `assignee_user_id` VARCHAR(36) COMMENT '责任人用户ID',
  `status` ENUM('pending', 'in_progress', 'completed', 'cancelled') DEFAULT 'pending' COMMENT '待办状态',
  `priority` ENUM('low', 'medium', 'high', 'urgent') DEFAULT 'medium' COMMENT '优先级',
  `opportunity_id` VARCHAR(36) COMMENT '关联商机ID',
  `type` ENUM('risk', 'followup', 'other') DEFAULT 'other' COMMENT '待办类型',
  `risk_level` ENUM('high', 'medium', 'low') DEFAULT NULL COMMENT '风险等级',
  `source` VARCHAR(20) DEFAULT 'manual' COMMENT '来源 manual/risk_scan/cron',
  `source_rule_id` INT COMMENT '来源规则ID',
  `rule_id` INT COMMENT '触发规则ID',
  `rule_name` VARCHAR(100) COMMENT '触发规则名称',
  `archive_id` INT COMMENT '关联周存档ID',
  `week_number` VARCHAR(10) COMMENT '所属周 如 2026-W27',
  `remark` TEXT COMMENT '备注',
  `created_by` VARCHAR(36) COMMENT '创建人（系统任务可能为空）',
  `completed_at` DATETIME COMMENT '完成时间',
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX `idx_opportunity` (`opportunity_id`),
  INDEX `idx_status` (`status`),
  INDEX `idx_assignee_status` (`assignee_id`, `status`),
  INDEX `idx_assignee_user` (`assignee_user_id`),
  INDEX `idx_type` (`type`),
  INDEX `idx_risk_level` (`risk_level`),
  INDEX `idx_source` (`source`),
  INDEX `idx_due_date` (`due_date`),
  INDEX `idx_week_number` (`week_number`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='待办事项表';

-- ----------------------------
-- 14. 待办跟进记录表
-- ----------------------------
CREATE TABLE IF NOT EXISTS `todo_followups` (
  `id` VARCHAR(36) PRIMARY KEY,
  `todo_id` VARCHAR(36) NOT NULL COMMENT '所属待办ID',
  `type` ENUM('progress', 'issue', 'measure', 'result', 'other') DEFAULT 'progress' COMMENT '跟进类型',
  `content` TEXT NOT NULL COMMENT '跟进内容',
  `progress_status` VARCHAR(50) COMMENT '当前进展状态',
  `next_progress` TEXT COMMENT '跟进后最新进展',
  `next_plan` TEXT COMMENT '下一步计划',
  `week_number` VARCHAR(10) COMMENT '所属周 如 2026-W27',
  `followup_at` DATETIME COMMENT '跟进时间',
  `created_by` VARCHAR(36) COMMENT '创建人',
  `opportunity_id` VARCHAR(36) COMMENT '关联商机ID（冗余便于查询）',
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX `idx_todo` (`todo_id`),
  INDEX `idx_opportunity` (`opportunity_id`),
  INDEX `idx_created_by` (`created_by`),
  INDEX `idx_followup_at` (`followup_at`),
  CONSTRAINT `fk_todo_followups_todo` FOREIGN KEY (`todo_id`) REFERENCES `todos`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='待办跟进记录表';

-- ----------------------------
-- 15. 重点商机待办表（与 todos 隔离）
-- ----------------------------
CREATE TABLE IF NOT EXISTS `key_todos` (
  `id` VARCHAR(36) PRIMARY KEY,
  `content` TEXT NOT NULL COMMENT '待办事项内容',
  `due_date` DATE COMMENT '截止日期',
  `assignee_id` VARCHAR(100) COMMENT '责任人ID或姓名',
  `assignee_user_id` VARCHAR(36) COMMENT '责任人用户ID',
  `status` ENUM('pending', 'in_progress', 'completed', 'cancelled') DEFAULT 'pending' COMMENT '待办状态',
  `priority` ENUM('low', 'medium', 'high', 'urgent') DEFAULT 'medium' COMMENT '优先级',
  `opportunity_id` VARCHAR(36) COMMENT '关联商机ID',
  `type` ENUM('risk', 'followup', 'other') DEFAULT 'other' COMMENT '待办类型',
  `risk_level` ENUM('high', 'medium', 'low') DEFAULT NULL COMMENT '风险等级',
  `source` VARCHAR(20) DEFAULT 'manual' COMMENT '来源 manual/risk_scan/cron',
  `source_rule_id` INT COMMENT '来源规则ID',
  `rule_id` INT COMMENT '触发规则ID',
  `rule_name` VARCHAR(100) COMMENT '触发规则名称',
  `archive_id` INT COMMENT '关联周存档ID',
  `week_number` VARCHAR(10) COMMENT '所属周 如 2026-W27',
  `remark` TEXT COMMENT '备注',
  `created_by` VARCHAR(36) COMMENT '创建人（系统任务可能为空）',
  `completed_at` DATETIME COMMENT '完成时间',
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX `idx_opportunity` (`opportunity_id`),
  INDEX `idx_status` (`status`),
  INDEX `idx_assignee_status` (`assignee_id`, `status`),
  INDEX `idx_assignee_user` (`assignee_user_id`),
  INDEX `idx_type` (`type`),
  INDEX `idx_risk_level` (`risk_level`),
  INDEX `idx_source` (`source`),
  INDEX `idx_due_date` (`due_date`),
  INDEX `idx_week_number` (`week_number`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='重点商机待办表';

-- ----------------------------
-- 16. 重点商机待办跟进记录表
-- ----------------------------
CREATE TABLE IF NOT EXISTS `key_todo_followups` (
  `id` VARCHAR(36) PRIMARY KEY,
  `todo_id` VARCHAR(36) NOT NULL COMMENT '所属待办ID',
  `type` ENUM('progress', 'issue', 'measure', 'result', 'other') DEFAULT 'progress' COMMENT '跟进类型',
  `content` TEXT NOT NULL COMMENT '跟进内容',
  `progress_status` VARCHAR(50) COMMENT '当前进展状态',
  `next_progress` TEXT COMMENT '跟进后最新进展',
  `next_plan` TEXT COMMENT '下一步计划',
  `week_number` VARCHAR(10) COMMENT '所属周 如 2026-W27',
  `followup_at` DATETIME COMMENT '跟进时间',
  `created_by` VARCHAR(36) COMMENT '创建人',
  `opportunity_id` VARCHAR(36) COMMENT '关联商机ID（冗余便于查询）',
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX `idx_todo` (`todo_id`),
  INDEX `idx_opportunity` (`opportunity_id`),
  INDEX `idx_created_by` (`created_by`),
  INDEX `idx_followup_at` (`followup_at`),
  CONSTRAINT `fk_key_todo_followups_todo` FOREIGN KEY (`todo_id`) REFERENCES `key_todos`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='重点商机待办跟进记录表';

-- ----------------------------
-- 17. AI 分析报告表
-- ----------------------------
CREATE TABLE IF NOT EXISTS `ai_reports` (
  `id` VARCHAR(36) PRIMARY KEY,
  `opportunity_id` VARCHAR(36) COMMENT '关联商机ID（可空：整周/全局报告）',
  `opportunity_type` ENUM('key', 'normal') DEFAULT 'key' COMMENT '商机类型',
  `report_type` ENUM('analysis', 'risk', 'weekly', 'custom') DEFAULT 'analysis' COMMENT '报告类型',
  `title` VARCHAR(200) NOT NULL COMMENT '报告标题',
  `summary` TEXT COMMENT '摘要',
  `html_content` LONGTEXT COMMENT '报告 HTML 内容',
  `score` INT DEFAULT 0 COMMENT '评分',
  `opinion` TEXT COMMENT '售前专家结论性意见',
  `prompt_tokens` INT DEFAULT 0 COMMENT '消耗 Token 数',
  `model` VARCHAR(50) COMMENT '模型名称',
  `source` VARCHAR(20) COMMENT '来源 openclaw/cloud/rules',
  `status` ENUM('generating', 'completed', 'failed') DEFAULT 'generating' COMMENT '生成状态',
  `error_message` TEXT COMMENT '失败原因',
  `created_by` VARCHAR(50) COMMENT '创建人',
  `deleted_at` DATETIME DEFAULT NULL COMMENT '软删除时间',
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX `idx_opportunity` (`opportunity_id`),
  INDEX `idx_status` (`status`),
  INDEX `idx_report_type` (`report_type`),
  INDEX `idx_created_at` (`created_at`),
  CONSTRAINT `fk_ai_reports_opportunity` FOREIGN KEY (`opportunity_id`) REFERENCES `opportunities`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='AI 分析报告表';

-- ----------------------------
-- 18. AI 配置表
-- ----------------------------
CREATE TABLE IF NOT EXISTS `ai_settings` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `setting_key` VARCHAR(50) NOT NULL COMMENT '配置键',
  `setting_value` TEXT COMMENT '配置值（密钥类为密文/明文，由 is_secret 标记）',
  `is_secret` TINYINT DEFAULT 0 COMMENT '是否敏感配置 0:否 1:是',
  `description` VARCHAR(200) COMMENT '配置说明',
  `updated_by` VARCHAR(50) COMMENT '最后修改人',
  `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY `uk_setting_key` (`setting_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='AI 配置表';

-- ----------------------------
-- 19. 商机升级日志表
-- ----------------------------
CREATE TABLE IF NOT EXISTS `promotion_logs` (
  `id` VARCHAR(36) PRIMARY KEY,
  `opportunity_id` VARCHAR(36) NOT NULL COMMENT '商机ID',
  `opportunity_name` VARCHAR(200) NOT NULL COMMENT '商机名称（升级时快照）',
  `customer_name` VARCHAR(200) COMMENT '客户名称',
  `operator_id` VARCHAR(36) COMMENT '操作人ID',
  `operator_name` VARCHAR(100) COMMENT '操作人姓名',
  `promoted_at` DATETIME NOT NULL COMMENT '升级时间',
  `remarks` TEXT COMMENT '备注',
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  INDEX `idx_opportunity_id` (`opportunity_id`),
  INDEX `idx_operator_id` (`operator_id`),
  INDEX `idx_promoted_at` (`promoted_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='商机升级日志表';

-- ----------------------------
-- 20. 重点商机判定规则表
-- ----------------------------
CREATE TABLE IF NOT EXISTS `key_opportunity_rules` (
  `id` INT AUTO_INCREMENT PRIMARY KEY COMMENT '规则ID',
  `name` VARCHAR(200) NOT NULL COMMENT '规则名称',
  `field` VARCHAR(100) NOT NULL COMMENT '判定字段',
  `operator` VARCHAR(50) NOT NULL COMMENT '操作符: >=, <=, >, <, =, !=, in, notIn, contains, notContains',
  `value` VARCHAR(500) NOT NULL COMMENT '判定值，多值用逗号分隔',
  `logic` VARCHAR(20) DEFAULT 'AND' COMMENT '与上一条规则的关系: AND, OR',
  `priority` INT DEFAULT 0 COMMENT '优先级，数字越大优先级越高',
  `enabled` TINYINT(1) DEFAULT 1 COMMENT '是否启用 0:禁用 1:启用',
  `remark` TEXT COMMENT '规则说明',
  `created_by` VARCHAR(50) DEFAULT NULL COMMENT '创建人',
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX `idx_enabled` (`enabled`),
  INDEX `idx_priority` (`priority`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='重点商机判定规则表';

-- ----------------------------
-- 21. 风险判定规则表
-- ----------------------------
CREATE TABLE IF NOT EXISTS `risk_rules` (
  `id` INT AUTO_INCREMENT PRIMARY KEY COMMENT '规则ID',
  `name` VARCHAR(200) NOT NULL COMMENT '规则名称',
  `type` VARCHAR(50) NOT NULL COMMENT '风险类型，取值见 server/src/routes/risk.js 顶部说明',
  `field` VARCHAR(100) DEFAULT NULL COMMENT '判定字段',
  `operator` VARCHAR(50) DEFAULT NULL COMMENT '操作符',
  `value` VARCHAR(500) DEFAULT NULL COMMENT '判定值',
  `params` JSON COMMENT '额外参数，如天数、百分比等',
  `level` VARCHAR(20) DEFAULT 'medium' COMMENT '风险等级: high, medium, low',
  `enabled` TINYINT(1) DEFAULT 1 COMMENT '是否启用 0:禁用 1:启用',
  `remark` TEXT COMMENT '规则说明',
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX `idx_enabled` (`enabled`),
  INDEX `idx_type` (`type`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='风险判定规则表';

-- ----------------------------
-- 22. 商机周快照表（早期按周快照设计，当前业务未使用，保留表结构备用）
-- ----------------------------
CREATE TABLE IF NOT EXISTS `opportunity_snapshots` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `opportunity_id` VARCHAR(36) NOT NULL COMMENT '原商机ID（opportunities.id）',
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

-- ----------------------------
-- 23. 重点商机按周存档表
-- 每周对 status=1 且 type=key 的商机做一次全字段快照，便于回溯与历史对比
-- ----------------------------
CREATE TABLE IF NOT EXISTS `key_opportunity_archives` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `opportunity_id` VARCHAR(36) NOT NULL COMMENT '原商机ID（opportunities.id）',
  `week_number` VARCHAR(10) NOT NULL COMMENT 'ISO 周次，例如 2025-W28',
  `snapshot_date` DATE NOT NULL COMMENT '快照日期（周日）',
  `name` VARCHAR(200) NOT NULL COMMENT '商机名称',
  `customer_name` VARCHAR(200) DEFAULT NULL COMMENT '客户名称',
  `region` VARCHAR(100) DEFAULT NULL COMMENT '大区',
  `province` VARCHAR(100) DEFAULT NULL COMMENT '省份',
  `level` VARCHAR(10) DEFAULT NULL COMMENT '级别',
  `stage` VARCHAR(50) DEFAULT NULL COMMENT '项目阶段',
  `predicted_amount` DECIMAL(15,2) DEFAULT 0 COMMENT '预计签约金额',
  `profit` DECIMAL(15,2) DEFAULT 0 COMMENT '预计毛利',
  `owner_id` VARCHAR(100) DEFAULT NULL COMMENT '所属人（姓名或用户ID）',
  `presales_owner` VARCHAR(100) DEFAULT NULL COMMENT '主责售前',
  `expected_close_date` VARCHAR(20) DEFAULT NULL COMMENT '签单预测',
  `project_risk` VARCHAR(50) DEFAULT NULL COMMENT '项目风险',
  `current_progress` TEXT COMMENT '最新进展',
  `next_plan` TEXT COMMENT '下步计划',
  `risk_description` TEXT COMMENT '风险描述',
  `risk_measures` TEXT COMMENT '风险应对措施',
  `snapshot` JSON NOT NULL COMMENT '完整快照数据',
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY `uk_opp_week` (`opportunity_id`, `week_number`),
  INDEX `idx_week` (`week_number`),
  INDEX `idx_snapshot_date` (`snapshot_date`),
  INDEX `idx_level` (`level`),
  INDEX `idx_region` (`region`),
  INDEX `idx_owner` (`owner_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='重点商机按周存档表';

-- ----------------------------
-- 24. 风险扫描执行日志表
-- ----------------------------
CREATE TABLE IF NOT EXISTS `risk_scan_logs` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `scan_date` DATETIME NOT NULL COMMENT '扫描时间',
  `scanned_count` INT DEFAULT 0 COMMENT '扫描商机数',
  `matched_count` INT DEFAULT 0 COMMENT '命中规则数',
  `created_todo_count` INT DEFAULT 0 COMMENT '生成的待办数',
  `details` JSON COMMENT '命中详情 JSON',
  `trigger_type` VARCHAR(50) DEFAULT 'cron' COMMENT '触发方式: cron / manual',
  `operator_id` VARCHAR(36) DEFAULT NULL COMMENT '操作人ID',
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  INDEX `idx_scan_date` (`scan_date`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='风险扫描执行日志表';

-- ----------------------------
-- 25. 商机回收站表（关闭/输单时写入独立快照，见 server/src/routes/opportunity.js）
-- ----------------------------
CREATE TABLE IF NOT EXISTS `opportunity_recycle_bin` (
  `id` VARCHAR(36) PRIMARY KEY,
  `opportunity_id` VARCHAR(36) NOT NULL COMMENT '原商机ID',
  `name` VARCHAR(200) NOT NULL COMMENT '商机名称（关闭时快照）',
  `customer_name` VARCHAR(200) COMMENT '客户名称',
  `owner_name` VARCHAR(100) COMMENT '负责人',
  `type` VARCHAR(20) DEFAULT 'key' COMMENT '商机类型 key/normal',
  `close_reason` TEXT COMMENT '关闭/输单原因',
  `closed_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '关闭时间',
  `closed_by` VARCHAR(36) COMMENT '操作人ID',
  `closed_by_name` VARCHAR(100) COMMENT '操作人姓名',
  `snapshot` JSON NOT NULL COMMENT '商机完整数据快照',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY `uk_opportunity_id` (`opportunity_id`),
  INDEX `idx_type` (`type`),
  INDEX `idx_closed_at` (`closed_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='商机回收站表';

-- ----------------------------
-- 26. 赢单商机表（阶段为赢单时写入独立快照，见 server/src/routes/opportunity.js）
-- ----------------------------
CREATE TABLE IF NOT EXISTS `opportunity_won` (
  `id` VARCHAR(36) PRIMARY KEY,
  `opportunity_id` VARCHAR(36) NOT NULL COMMENT '原商机ID',
  `name` VARCHAR(200) NOT NULL COMMENT '商机名称（赢单时快照）',
  `customer_name` VARCHAR(200) COMMENT '客户名称',
  `owner_name` VARCHAR(100) COMMENT '负责人',
  `type` VARCHAR(20) DEFAULT 'key' COMMENT '商机类型 key/normal',
  `won_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '赢单时间',
  `snapshot` JSON NOT NULL COMMENT '商机完整数据快照',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY `uk_opportunity_id` (`opportunity_id`),
  INDEX `idx_type` (`type`),
  INDEX `idx_won_at` (`won_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='赢单商机表';

-- ----------------------------
-- 27. 导入批次表（对应模型 ImportBatch）
-- ----------------------------
CREATE TABLE IF NOT EXISTS `import_batches` (
  `id` VARCHAR(36) PRIMARY KEY,
  `batch_name` VARCHAR(200) NOT NULL COMMENT '批次名称',
  `total_count` INT DEFAULT 0 COMMENT '导入总条数',
  `success_count` INT DEFAULT 0 COMMENT '成功导入条数',
  `duplicate_count` INT DEFAULT 0 COMMENT '去重过滤条数',
  `key_duplicate_count` INT DEFAULT 0 COMMENT '已在重点商机中的条数',
  `file_name` VARCHAR(500) COMMENT '原始文件名',
  `file_path` VARCHAR(500) COMMENT '备份文件路径',
  `status` ENUM('importing', 'completed', 'cancelled') DEFAULT 'importing' COMMENT '批次状态',
  `imported_by` VARCHAR(36) COMMENT '导入人 UUID',
  `imported_at` DATETIME COMMENT '导入时间',
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='导入批次表';

-- ----------------------------
-- 28. 复核商机表（导入/自动升级的待复核商机，对应模型 ReviewOpportunity）
-- 说明：列按 models/index.js 中 ReviewOpportunity 全量对齐（含 V2.0 补全字段与 review_type）
-- ----------------------------
CREATE TABLE IF NOT EXISTS `review_opportunities` (
  `id` VARCHAR(36) PRIMARY KEY,
  `batch_id` VARCHAR(36) NOT NULL COMMENT '所属批次ID',
  `name` VARCHAR(200) NOT NULL COMMENT '商机名称',
  `customer_name` VARCHAR(200) COMMENT '客户名称',
  `region` VARCHAR(100) COMMENT '大区',
  `province` VARCHAR(100) COMMENT '省份',
  `city` VARCHAR(50) COMMENT '城市',
  `predicted_amount` DECIMAL(15,2) DEFAULT 0 COMMENT '预测金额',
  `profit` DECIMAL(15,2) DEFAULT 0 COMMENT '毛利',
  `project_total_profit` DECIMAL(15,2) DEFAULT 0 COMMENT '项目总毛利',
  `products` VARCHAR(500) COMMENT '关联产品',
  `product_type` VARCHAR(100) COMMENT '产品类型',
  `stage` VARCHAR(50) COMMENT '项目阶段',
  `level` VARCHAR(50) COMMENT '项目级别',
  `owner_name` VARCHAR(100) COMMENT '负责人',
  `presales_owner` VARCHAR(100) COMMENT '主责售前',
  `expected_close_date` VARCHAR(20) COMMENT '预计签单日期',
  `expected_sign_date` VARCHAR(20) COMMENT '预计签约日期',
  `solution_manager` VARCHAR(100) COMMENT '解决方案经理',
  `competitors` VARCHAR(500) COMMENT '竞争对手',
  `current_progress` TEXT COMMENT '当前进展',
  `next_plan` TEXT COMMENT '下一步计划',
  `risks` TEXT COMMENT '风险与阻碍',
  `project_risk` VARCHAR(50) COMMENT '项目风险',
  `requirement_scenario` TEXT COMMENT '需求场景',
  `customer_type` VARCHAR(50) COMMENT '客户类型',
  `customer_level` VARCHAR(20) COMMENT '客户级别',
  `company_category` VARCHAR(50) COMMENT '单位类别',
  `level1_industry` VARCHAR(50) COMMENT '一级行业',
  `opportunity_source` VARCHAR(50) COMMENT '商机来源',
  `department` VARCHAR(50) COMMENT '部门',
  `opportunity_date` VARCHAR(20) COMMENT '商机日期',
  `crm_follow_date` VARCHAR(20) COMMENT 'CRM 跟进日期',
  `receive_confidence` VARCHAR(20) COMMENT '回款把握',
  `contract_confidence` VARCHAR(20) COMMENT '签约把握',
  `operator_project_type` VARCHAR(50) COMMENT '运营商项目类型',
  `is_big_deal` TINYINT DEFAULT 0 COMMENT '是否大单 0:否 1:是',
  `big_deal_stage` VARCHAR(50) COMMENT '大单阶段',
  `contract_path` VARCHAR(200) COMMENT '合同路径',
  `l1l2` VARCHAR(10) COMMENT 'L1/L2 分类',
  `crm_id` INT COMMENT 'CRM 系统ID',
  `opportunity_code` VARCHAR(100) COMMENT '商机编号',
  `district` VARCHAR(50) COMMENT '区县',
  `final_user` VARCHAR(200) COMMENT '最终用户',
  `shared_person` VARCHAR(200) COMMENT '共享人员',
  `big_deal_progress` TEXT COMMENT '大单进展',
  `budget_approved` VARCHAR(20) COMMENT '预算是否批复',
  `customer_won` TINYINT DEFAULT 0 COMMENT '客户是否已中标 0:否 1:是',
  `is_contracted` TINYINT DEFAULT 0 COMMENT '是否已签约 0:否 1:是',
  `is_pure_cooperation` TINYINT DEFAULT 0 COMMENT '是否纯合作 0:否 1:是',
  `opportunity_provider` VARCHAR(100) COMMENT '商机提供方',
  `current_support` VARCHAR(20) COMMENT '当前支撑情况',
  `org_category` VARCHAR(50) COMMENT '组织类别',
  `key_flag` TINYINT DEFAULT 0 COMMENT '是否标记为重点 0:否 1:是',
  `crm_key_flag` VARCHAR(50) COMMENT 'CRM 重点标识',
  `key_health` VARCHAR(50) COMMENT '重点健康度',
  `health_basis` TEXT COMMENT '健康度依据',
  `key_type` VARCHAR(50) COMMENT '重点类型',
  `lose_description` TEXT COMMENT '输单说明',
  `lose_date` VARCHAR(20) COMMENT '输单日期',
  `create_date` VARCHAR(20) COMMENT '创建日期',
  `month_value` VARCHAR(10) COMMENT '月份值',
  `year_value` VARCHAR(10) COMMENT '年份值',
  `quarter` VARCHAR(10) COMMENT '季度',
  `unfollowed_days` INT DEFAULT 0 COMMENT '未跟进天数',
  `crm_status` VARCHAR(50) COMMENT 'CRM 状态',
  `last_month_stage` VARCHAR(50) COMMENT '上月阶段',
  `last_quarter_stage` VARCHAR(50) COMMENT '上季度阶段',
  `customer_stage` VARCHAR(50) COMMENT '客户阶段',
  `review_type` VARCHAR(20) DEFAULT '待复核' COMMENT '复核类型：待复核/已复核',
  `review_status` ENUM('pending', 'selected', 'approved', 'rejected') DEFAULT 'pending' COMMENT '复核状态',
  `reviewer_id` VARCHAR(36) COMMENT '复核人 UUID',
  `reviewer_name` VARCHAR(100) COMMENT '复核人姓名',
  `review_notes` TEXT COMMENT '复核备注',
  `reviewed_at` DATETIME COMMENT '复核时间',
  `approved_at` DATETIME COMMENT '审批通过时间',
  `promoted_to_id` VARCHAR(36) COMMENT '写入重点商机后的 ID',
  `duplicate_hash` VARCHAR(64) COMMENT '全字段 MD5 哈希',
  `is_duplicate` TINYINT DEFAULT 0 COMMENT '批次内是否重复',
  `duplicate_in_key` TINYINT DEFAULT 0 COMMENT '是否已在重点商机中',
  `key_match_id` VARCHAR(36) COMMENT '匹配到的重点商机 ID',
  `created_by` VARCHAR(36) COMMENT '创建人 UUID',
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX `idx_batch_id` (`batch_id`),
  INDEX `idx_review_status` (`review_status`),
  INDEX `idx_duplicate_hash` (`duplicate_hash`),
  INDEX `idx_promoted_to_id` (`promoted_to_id`),
  INDEX `idx_batch_status` (`batch_id`, `review_status`),
  INDEX `idx_hash_batch` (`duplicate_hash`, `batch_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='复核商机表';

-- ----------------------------
-- 29. 默认判定规则（按规则名称判重，重复执行 init.sql 不会重复插入）
-- 说明：仅初始化 server/src/routes/risk.js 已实现的风险类型
-- ----------------------------
INSERT INTO `key_opportunity_rules` (`name`, `field`, `operator`, `value`, `logic`, `priority`, `enabled`, `remark`)
SELECT '金额>=100万', 'predictedAmount', '>=', '100', 'AND', 100, 1, '预测签约金额大于等于100万元'
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `key_opportunity_rules` WHERE `name` = '金额>=100万');

INSERT INTO `key_opportunity_rules` (`name`, `field`, `operator`, `value`, `logic`, `priority`, `enabled`, `remark`)
SELECT '级别S/A', 'level', 'in', 'S,A', 'AND', 90, 1, '商机级别为S或A'
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `key_opportunity_rules` WHERE `name` = '级别S/A');

INSERT INTO `key_opportunity_rules` (`name`, `field`, `operator`, `value`, `logic`, `priority`, `enabled`, `remark`)
SELECT '非终态', 'stage', 'notIn', '赢单,输单', 'AND', 80, 1, '商机尚未结束'
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `key_opportunity_rules` WHERE `name` = '非终态');

INSERT INTO `risk_rules` (`name`, `type`, `field`, `operator`, `value`, `params`, `level`, `enabled`, `remark`)
SELECT '阶段停滞', 'stage_stagnant', 'stageUpdateDate', '<', 'NOW', '{"days": 14}', 'high', 1, '阶段超过14天未更新'
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `risk_rules` WHERE `name` = '阶段停滞');

INSERT INTO `risk_rules` (`name`, `type`, `field`, `operator`, `value`, `params`, `level`, `enabled`, `remark`)
SELECT '未跟进', 'no_followup', 'lastFollowUpDate', '<', 'NOW', '{"days": 7}', 'medium', 1, '超过7天未跟进'
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `risk_rules` WHERE `name` = '未跟进');

INSERT INTO `risk_rules` (`name`, `type`, `field`, `operator`, `value`, `params`, `level`, `enabled`, `remark`)
SELECT '大额商机', 'amount_large', 'predictedAmount', '>=', '5000000', '{"minAmount": 5000000}', 'medium', 1, '预测签约金额不低于500万元（minAmount 单位为元）'
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `risk_rules` WHERE `name` = '大额商机');

INSERT INTO `risk_rules` (`name`, `type`, `field`, `operator`, `value`, `params`, `level`, `enabled`, `remark`)
SELECT '预估毛利率偏低', 'gross_margin_rate_low', 'grossMarginRate', '<=', '15', NULL, 'medium', 1, '税前预估毛利率（profit/predictedAmount）不高于15%，阈值由 risk.js 固定'
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `risk_rules` WHERE `name` = '预估毛利率偏低');
