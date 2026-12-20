-- L1/L2 重点项目分析迁移

-- 添加 L1/L2 分类字段
ALTER TABLE opportunities ADD COLUMN l1l2 ENUM('L1', 'L2', 'L3') DEFAULT NULL COMMENT '重点项目分类: L1-正常推进, L2-需后续跟进, L3-大额项目(400w及以上)';

-- 添加其他分析相关字段
ALTER TABLE opportunities ADD COLUMN city VARCHAR(50) DEFAULT NULL COMMENT '地市';
ALTER TABLE opportunities ADD COLUMN district VARCHAR(50) DEFAULT NULL COMMENT '区县';
ALTER TABLE opportunities ADD COLUMN product_type VARCHAR(100) DEFAULT NULL COMMENT '产品类型';
ALTER TABLE opportunities ADD COLUMN contract_method VARCHAR(50) DEFAULT NULL COMMENT '预计签约方式';
ALTER TABLE opportunities ADD COLUMN opportunity_source VARCHAR(50) DEFAULT NULL COMMENT '商机途径';
ALTER TABLE opportunities ADD COLUMN solution_manager VARCHAR(100) DEFAULT NULL COMMENT '解决方案经理';
ALTER TABLE opportunities ADD COLUMN expected_sign_date DATE DEFAULT NULL COMMENT '预计落单时间';
ALTER TABLE opportunities ADD COLUMN department VARCHAR(50) DEFAULT NULL COMMENT '部门';
ALTER TABLE opportunities ADD COLUMN customer_type VARCHAR(50) DEFAULT NULL COMMENT '客户类型';
ALTER TABLE opportunities ADD COLUMN customer_level VARCHAR(20) DEFAULT NULL COMMENT '客户级别';
ALTER TABLE opportunities ADD COLUMN company_category VARCHAR(50) DEFAULT NULL COMMENT '公司类别';
ALTER TABLE opportunities ADD COLUMN customer_stage VARCHAR(50) DEFAULT NULL COMMENT '客户阶段';
ALTER TABLE opportunities ADD COLUMN opportunity_provider VARCHAR(100) DEFAULT NULL COMMENT '商机提供者';
ALTER TABLE opportunities ADD COLUMN current_support VARCHAR(20) DEFAULT NULL COMMENT '当前支持度';
ALTER TABLE opportunities ADD COLUMN org_category VARCHAR(50) DEFAULT NULL COMMENT '组织类别';
ALTER TABLE opportunities ADD COLUMN expected_receive_date DATE DEFAULT NULL COMMENT '预计签收日期';
ALTER TABLE opportunities ADD COLUMN receive_confidence VARCHAR(20) DEFAULT NULL COMMENT '签收把握度';
ALTER TABLE opportunities ADD COLUMN project_total_profit DECIMAL(15,2) DEFAULT NULL COMMENT '预估项目总毛利';
ALTER TABLE opportunities ADD COLUMN operator_type VARCHAR(50) DEFAULT NULL COMMENT '运营商项目类型';
ALTER TABLE opportunities ADD COLUMN final_user_select VARCHAR(100) DEFAULT NULL COMMENT '最终用户选择';
ALTER TABLE opportunities ADD COLUMN contract_confidence VARCHAR(20) DEFAULT NULL COMMENT '签约把握度';
ALTER TABLE opportunities ADD COLUMN level1_industry VARCHAR(50) DEFAULT NULL COMMENT '一级行业';
ALTER TABLE opportunities ADD COLUMN last_month_stage VARCHAR(50) DEFAULT NULL COMMENT '上月阶段';
ALTER TABLE opportunities ADD COLUMN last_quarter_stage VARCHAR(50) DEFAULT NULL COMMENT '上季度阶段';
ALTER TABLE opportunities ADD COLUMN unfollowed_days INT DEFAULT 0 COMMENT '未跟进天数';
ALTER TABLE opportunities ADD COLUMN weekly_progress TEXT DEFAULT NULL COMMENT '本周进展';
ALTER TABLE opportunities ADD COLUMN exclude_amount DECIMAL(15,2) DEFAULT 0 COMMENT '剔除金额';
ALTER TABLE opportunities ADD COLUMN exclude_reason VARCHAR(200) DEFAULT NULL COMMENT '剔除原因';

-- 添加索引
ALTER TABLE opportunities ADD INDEX idx_l1l2 (l1l2);
ALTER TABLE opportunities ADD INDEX idx_city (city);
ALTER TABLE opportunities ADD INDEX idx_product_type (product_type);
