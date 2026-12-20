-- ============================================================
-- 重点项目分析字段迁移（历史脚本，用于升级旧版数据库）
-- ------------------------------------------------------------
-- 说明：
--   1. 新库直接执行 init.sql 即可（已包含全部商机字段与索引），无需再执行本文件
--   2. 旧库升级顺序：migrate_add_type_column.sql -> migrate_l1l2.sql
--   3. 其余追溯字段由应用启动迁移补齐：
--        review_batch_id / review_source_id  （server/src/migrations/002_review_pipeline.js）
--        risk_reason / promote_reason        （server/src/migrations/fix_deploy.mjs）
--   4. 本脚本按“字段不存在”前提编写，请勿在已升级的库上重复执行
-- ============================================================

USE opportunity_management;

-- ============================================================
-- 一、L1/L2 分类与商圈/签约方式等分析字段
-- ============================================================
ALTER TABLE opportunities ADD COLUMN l1l2 ENUM('L1', 'L2', 'L3') DEFAULT NULL COMMENT '重点项目分类: L1-正常推进, L2-需后续跟进, L3-大额项目(400w及以上)';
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
ALTER TABLE opportunities ADD COLUMN operator_type VARCHAR(50) DEFAULT NULL COMMENT '运营商类型';
ALTER TABLE opportunities ADD COLUMN final_user_select VARCHAR(100) DEFAULT NULL COMMENT '最终用户选择';
ALTER TABLE opportunities ADD COLUMN contract_confidence VARCHAR(20) DEFAULT NULL COMMENT '签约把握度';
ALTER TABLE opportunities ADD COLUMN level1_industry VARCHAR(50) DEFAULT NULL COMMENT '一级行业';
ALTER TABLE opportunities ADD COLUMN last_month_stage VARCHAR(50) DEFAULT NULL COMMENT '上月阶段';
ALTER TABLE opportunities ADD COLUMN last_quarter_stage VARCHAR(50) DEFAULT NULL COMMENT '上季度阶段';
ALTER TABLE opportunities ADD COLUMN unfollowed_days INT DEFAULT 0 COMMENT '未跟进天数';
ALTER TABLE opportunities ADD COLUMN weekly_progress TEXT DEFAULT NULL COMMENT '本周进展';
ALTER TABLE opportunities ADD COLUMN exclude_amount DECIMAL(15,2) DEFAULT 0 COMMENT '剔除金额';
ALTER TABLE opportunities ADD COLUMN exclude_reason VARCHAR(200) DEFAULT NULL COMMENT '剔除原因';

-- ============================================================
-- 二、CRM 导出 / V2.0 补全字段（商机编号、区域、负责人、风险与健康度等）
-- ============================================================
ALTER TABLE opportunities ADD COLUMN opportunity_code VARCHAR(100) DEFAULT NULL COMMENT '商机编号';
ALTER TABLE opportunities ADD COLUMN final_user VARCHAR(200) DEFAULT NULL COMMENT '最终用户';
ALTER TABLE opportunities ADD COLUMN region VARCHAR(100) DEFAULT NULL COMMENT '大区';
ALTER TABLE opportunities ADD COLUMN province VARCHAR(100) DEFAULT NULL COMMENT '省份';
ALTER TABLE opportunities ADD COLUMN owner_name VARCHAR(100) DEFAULT NULL COMMENT '负责人姓名';
ALTER TABLE opportunities ADD COLUMN presales_owner VARCHAR(100) DEFAULT NULL COMMENT '售前负责人';
ALTER TABLE opportunities ADD COLUMN project_risk VARCHAR(50) DEFAULT NULL COMMENT '项目风险';
ALTER TABLE opportunities ADD COLUMN risk_description TEXT DEFAULT NULL COMMENT '风险描述';
ALTER TABLE opportunities ADD COLUMN risk_measures TEXT DEFAULT NULL COMMENT '应对措施';
ALTER TABLE opportunities ADD COLUMN requirement_scenario TEXT DEFAULT NULL COMMENT '需求场景';
ALTER TABLE opportunities ADD COLUMN contract_path VARCHAR(200) DEFAULT NULL COMMENT '签约路径';
ALTER TABLE opportunities ADD COLUMN close_reason TEXT DEFAULT NULL COMMENT '关闭/赢输单原因';
ALTER TABLE opportunities ADD COLUMN lose_description TEXT DEFAULT NULL COMMENT '丢单说明';
ALTER TABLE opportunities ADD COLUMN lose_date DATE DEFAULT NULL COMMENT '丢单日期';
ALTER TABLE opportunities ADD COLUMN competitors VARCHAR(500) DEFAULT NULL COMMENT '竞争对手';
ALTER TABLE opportunities ADD COLUMN shared_person VARCHAR(200) DEFAULT NULL COMMENT '共享人';
ALTER TABLE opportunities ADD COLUMN budget_approved VARCHAR(20) DEFAULT NULL COMMENT '预算是否批复';
ALTER TABLE opportunities ADD COLUMN is_pure_cooperation TINYINT DEFAULT 0 COMMENT '是否纯合作 0:否 1:是';
ALTER TABLE opportunities ADD COLUMN customer_won TINYINT DEFAULT 0 COMMENT '客户是否中标 0:否 1:是';
ALTER TABLE opportunities ADD COLUMN big_deal_stage VARCHAR(50) DEFAULT NULL COMMENT '大单阶段';
ALTER TABLE opportunities ADD COLUMN big_deal_progress TEXT DEFAULT NULL COMMENT '大单进展';
ALTER TABLE opportunities ADD COLUMN is_big_deal TINYINT DEFAULT 0 COMMENT '是否大单 0:否 1:是';
ALTER TABLE opportunities ADD COLUMN operator_project_type VARCHAR(50) DEFAULT NULL COMMENT '运营商项目类型';
ALTER TABLE opportunities ADD COLUMN key_flag TINYINT DEFAULT 0 COMMENT '是否重点项目标记 0:否 1:是';
ALTER TABLE opportunities ADD COLUMN crm_key_flag VARCHAR(50) DEFAULT NULL COMMENT 'CRM 重点项目标记';
ALTER TABLE opportunities ADD COLUMN key_type VARCHAR(50) DEFAULT NULL COMMENT '重点项目类型';
ALTER TABLE opportunities ADD COLUMN key_health VARCHAR(50) DEFAULT NULL COMMENT '重点项目健康度';
ALTER TABLE opportunities ADD COLUMN health_basis TEXT DEFAULT NULL COMMENT '健康度依据';
ALTER TABLE opportunities ADD COLUMN hide_from_normal_list TINYINT DEFAULT 0 COMMENT '是否从普通商机列表隐藏 0:否 1:是';
ALTER TABLE opportunities ADD COLUMN last_operator VARCHAR(100) DEFAULT NULL COMMENT '最后操作人员';
ALTER TABLE opportunities ADD COLUMN imported_at DATETIME DEFAULT NULL COMMENT '导入时间';
ALTER TABLE opportunities ADD COLUMN crm_follow_date DATE DEFAULT NULL COMMENT 'CRM 跟进日期';
ALTER TABLE opportunities ADD COLUMN opportunity_date DATE DEFAULT NULL COMMENT '商机日期';
ALTER TABLE opportunities ADD COLUMN create_date DATE DEFAULT NULL COMMENT '创建日期';
ALTER TABLE opportunities ADD COLUMN year_value VARCHAR(10) DEFAULT NULL COMMENT '年';
ALTER TABLE opportunities ADD COLUMN quarter VARCHAR(10) DEFAULT NULL COMMENT '季度';
ALTER TABLE opportunities ADD COLUMN month_value VARCHAR(10) DEFAULT NULL COMMENT '月';

-- ============================================================
-- 三、索引
-- ============================================================
ALTER TABLE opportunities ADD INDEX idx_l1l2 (l1l2);
ALTER TABLE opportunities ADD INDEX idx_city (city);
ALTER TABLE opportunities ADD INDEX idx_product_type (product_type);
ALTER TABLE opportunities ADD INDEX idx_region_province (region, province);
ALTER TABLE opportunities ADD INDEX idx_owner_name (owner_name);
ALTER TABLE opportunities ADD INDEX idx_crm_id (crm_id);
