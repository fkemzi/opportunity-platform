/**
 * V2.0 复核管线迁移
 * 用法: node src/migrations/002_review_pipeline.js
 *
 * 包含:
 * 1. 新建 import_batches 表
 * 2. 新建 review_opportunities 表
 * 3. opportunities 增加 review_batch_id / review_source_id 字段
 * 4. 将现有 type='normal' 且未升级的商机迁移到 review_opportunities
 */
import mysql from 'mysql2/promise'
import dotenv from 'dotenv'
import path from 'path'
import { fileURLToPath } from 'url'
import crypto from 'crypto'
import { v4 as uuidv4 } from 'uuid'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
dotenv.config({ path: path.resolve(__dirname, '../../.env') })

const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '3306'),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'opportunity_management',
  multipleStatements: true,
})

async function run() {
  console.log('========================================')
  console.log('V2.0 复核管线迁移开始')
  console.log('========================================')
  console.log('连接数据库...')
  await pool.query('SELECT 1')
  console.log('数据库连接成功。\n')

  // ========== 1. 新建 import_batches 表 ==========
  console.log('[1/5] 创建 import_batches 表...')
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS import_batches (
        id VARCHAR(36) PRIMARY KEY,
        batch_name VARCHAR(200) NOT NULL COMMENT '批次名称',
        total_count INT DEFAULT 0 COMMENT '导入总条数',
        success_count INT DEFAULT 0 COMMENT '成功导入条数',
        duplicate_count INT DEFAULT 0 COMMENT '去重过滤条数',
        key_duplicate_count INT DEFAULT 0 COMMENT '已在重点商机中的条数',
        file_name VARCHAR(500) COMMENT '原始文件名',
        file_path VARCHAR(500) COMMENT '备份文件路径',
        status ENUM('importing','completed','cancelled') DEFAULT 'importing',
        imported_by VARCHAR(36) COMMENT '导入人 UUID',
        imported_at DATETIME COMMENT '导入时间',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `)
    console.log('  OK: import_batches 表创建成功')
  } catch (e) {
    console.error('  FAIL: import_batches 表创建失败:', e.message)
  }

  // ========== 2. 新建 review_opportunities 表 ==========
  console.log('[2/5] 创建 review_opportunities 表...')
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS review_opportunities (
        id VARCHAR(36) PRIMARY KEY,
        batch_id VARCHAR(36) NOT NULL COMMENT '所属批次',

        -- 商机核心字段
        name VARCHAR(200) NOT NULL,
        customer_name VARCHAR(200),
        region VARCHAR(100) COMMENT '大区',
        province VARCHAR(100) COMMENT '省份',
        city VARCHAR(50),
        predicted_amount DECIMAL(15,2) DEFAULT 0,
        profit DECIMAL(15,2) DEFAULT 0,
        project_total_profit DECIMAL(15,2) DEFAULT 0,
        products VARCHAR(500),
        product_type VARCHAR(100),
        stage VARCHAR(50),
        level VARCHAR(50),
        owner_name VARCHAR(100),
        presales_owner VARCHAR(100),
        expected_close_date VARCHAR(20),
        expected_sign_date DATE,
        solution_manager VARCHAR(100),
        competitors VARCHAR(500),
        current_progress TEXT,
        next_plan TEXT,
        risks TEXT,
        project_risk VARCHAR(50),
        requirement_scenario TEXT,
        customer_type VARCHAR(50),
        customer_level VARCHAR(20),
        company_category VARCHAR(50),
        level1_industry VARCHAR(50),
        opportunity_source VARCHAR(50),
        department VARCHAR(50),
        opportunity_date DATE,
        crm_follow_date DATE,
        receive_confidence VARCHAR(20),
        contract_confidence VARCHAR(20),
        operator_project_type VARCHAR(50),
        is_big_deal TINYINT DEFAULT 0,
        big_deal_stage VARCHAR(50),
        contract_path VARCHAR(200),
        l1l2 VARCHAR(10),
        crm_id INT,
        opportunity_code VARCHAR(100),

        -- 复核流程字段
        review_status ENUM('pending','selected','approved','rejected') DEFAULT 'pending',
        reviewer_id VARCHAR(36) COMMENT '复核人 UUID',
        reviewer_name VARCHAR(100) COMMENT '复核人姓名',
        review_notes TEXT COMMENT '复核备注',
        reviewed_at DATETIME COMMENT '复核时间',
        approved_at DATETIME COMMENT '审批通过时间',
        promoted_to_id VARCHAR(36) COMMENT '写入重点商机后的 ID',

        -- 去重字段
        duplicate_hash VARCHAR(64) COMMENT '全字段 MD5 哈希',
        is_duplicate TINYINT DEFAULT 0 COMMENT '批次内是否重复',
        duplicate_in_key TINYINT DEFAULT 0 COMMENT '是否已在重点商机中',
        key_match_id VARCHAR(36) COMMENT '匹配到的重点商机 ID',

        -- 审计字段
        created_by VARCHAR(36),
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

        INDEX idx_batch_id (batch_id),
        INDEX idx_review_status (review_status),
        INDEX idx_duplicate_hash (duplicate_hash),
        INDEX idx_promoted_to_id (promoted_to_id),
        INDEX idx_batch_status (batch_id, review_status),
        INDEX idx_hash_batch (duplicate_hash, batch_id)

      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `)
    console.log('  OK: review_opportunities 表创建成功')
  } catch (e) {
    console.error('  FAIL: review_opportunities 表创建失败:', e.message)
  }

  // ========== 3. opportunities 增加追溯字段 ==========
  console.log('[3/5] opportunities 增加 review_batch_id / review_source_id...')
  try {
    await pool.query(
      "ALTER TABLE opportunities ADD COLUMN review_batch_id VARCHAR(36) NULL COMMENT '来源批次ID' AFTER is_big_deal"
    )
    console.log('  OK: opportunities.review_batch_id 添加成功')
  } catch (e) {
    if (e.message.includes('Duplicate column')) {
      console.log('  SKIP: review_batch_id 已存在')
    } else {
      console.error('  FAIL: review_batch_id 添加失败:', e.message)
    }
  }

  try {
    await pool.query(
      "ALTER TABLE opportunities ADD COLUMN review_source_id VARCHAR(36) NULL COMMENT '来源复核记录ID' AFTER review_batch_id"
    )
    console.log('  OK: opportunities.review_source_id 添加成功')
  } catch (e) {
    if (e.message.includes('Duplicate column')) {
      console.log('  SKIP: review_source_id 已存在')
    } else {
      console.error('  FAIL: review_source_id 添加失败:', e.message)
    }
  }

  // ========== 4. opportunities 添加索引 ==========
  console.log('[4/5] 添加索引...')
  try {
    await pool.query('CREATE INDEX idx_opp_review_batch ON opportunities(review_batch_id)')
    console.log('  OK: idx_opp_review_batch 创建成功')
  } catch (e) {
    if (e.message.includes('Duplicate')) {
      console.log('  SKIP: idx_opp_review_batch 已存在')
    } else {
      console.warn('  WARN: idx_opp_review_batch 创建失败:', e.message)
    }
  }

  // ========== 5. 迁移现有 type='normal' 商机 ==========
  console.log('[5/5] 迁移现有 type="normal" 商机数据...')
  try {
    // 查询所有未升级的 normal 商机（status=1 活跃，type=normal，无 promoted_at 表示未升级）
    const [normalOpps] = await pool.query(
      `SELECT id, name, customer_name, region, province, city,
              predicted_amount, profit, project_total_profit, products, product_type,
              stage, level, owner_name, presales_owner, expected_close_date,
              expected_sign_date, solution_manager, competitors,
              current_progress, next_plan, risks, project_risk,
              requirement_scenario, customer_type, customer_level, company_category,
              level1_industry, opportunity_source, department, opportunity_date,
              crm_follow_date, receive_confidence, contract_confidence,
              operator_project_type, is_big_deal, big_deal_stage, contract_path, l1l2,
              crm_id, opportunity_code, created_by
       FROM opportunities
       WHERE type = 'normal' AND status = 1`
    )

    if (normalOpps.length === 0) {
      console.log('  无待迁移的 normal 商机，跳过')
    } else {
      console.log(`  发现 ${normalOpps.length} 条 normal 商机待迁移`)

      // 创建迁移批次
      const migrationBatchId = uuidv4()
      const now = new Date().toISOString().slice(0, 19).replace('T', ' ')
      await pool.query(
        `INSERT INTO import_batches (id, batch_name, total_count, status, imported_at, created_at, updated_at)
         VALUES (?, ?, ?, 'completed', ?, ?, ?)`,
        [migrationBatchId, `V1.0数据迁移_${now.slice(0, 10)}`, normalOpps.length, now, now, now]
      )
      console.log(`  迁移批次创建: ${migrationBatchId}`)

      let migratedCount = 0
      for (const opp of normalOpps) {
        const reviewId = uuidv4()
        // 计算 MD5 去重哈希
        const hashSource = [
          opp.name, opp.customer_name, opp.region, opp.province, opp.city,
          opp.predicted_amount, opp.profit, opp.stage, opp.level, opp.presales_owner,
          opp.products, opp.competitors,
        ]
          .map(v => (v === null || v === undefined ? '' : String(v)))
          .join('|')
        const hash = crypto.createHash('md5').update(hashSource).digest('hex')

        await pool.query(
          `INSERT INTO review_opportunities
           (id, batch_id, name, customer_name, region, province, city,
            predicted_amount, profit, project_total_profit, products, product_type,
            stage, level, owner_name, presales_owner, expected_close_date,
            expected_sign_date, solution_manager, competitors,
            current_progress, next_plan, risks, project_risk,
            requirement_scenario, customer_type, customer_level, company_category,
            level1_industry, opportunity_source, department, opportunity_date,
            crm_follow_date, receive_confidence, contract_confidence,
            operator_project_type, is_big_deal, big_deal_stage, contract_path, l1l2,
            crm_id, opportunity_code,
            review_status, duplicate_hash, created_by, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?)`,
          [
            reviewId, migrationBatchId,
            opp.name, opp.customer_name, opp.region, opp.province, opp.city,
            opp.predicted_amount, opp.profit, opp.project_total_profit, opp.products, opp.product_type,
            opp.stage, opp.level, opp.owner_name, opp.presales_owner, opp.expected_close_date,
            opp.expected_sign_date, opp.solution_manager, opp.competitors,
            opp.current_progress, opp.next_plan, opp.risks, opp.project_risk,
            opp.requirement_scenario, opp.customer_type, opp.customer_level, opp.company_category,
            opp.level1_industry, opp.opportunity_source, opp.department, opp.opportunity_date,
            opp.crm_follow_date, opp.receive_confidence, opp.contract_confidence,
            opp.operator_project_type, opp.is_big_deal, opp.big_deal_stage, opp.contract_path, opp.l1l2,
            opp.crm_id, opp.opportunity_code,
            hash, opp.created_by, now, now,
          ]
        )
        migratedCount++
      }

      // 删除已迁移的 normal 商机
      const [delResult] = await pool.query(
        `DELETE FROM opportunities WHERE type = 'normal' AND status = 1`
      )
      console.log(`  迁移完成: ${migratedCount} 条写入复核池, ${delResult.affectedRows} 条从商机表移除`)
    }
  } catch (e) {
    console.error('  FAIL: 商机数据迁移失败:', e.message)
    console.error('  详情:', e.stack)
  }

  await pool.end()
  console.log('\n========================================')
  console.log('V2.0 复核管线迁移完成')
  console.log('========================================')
}

run().catch(e => {
  console.error('迁移失败:', e)
  process.exit(1)
})
