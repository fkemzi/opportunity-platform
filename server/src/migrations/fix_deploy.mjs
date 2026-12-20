/**
 * 旧库部署缺陷修复迁移（仅用于升级旧库时手动执行一次）
 * 新库直接执行 database/init.sql 即包含完整结构，无需运行本脚本；服务启动时不会自动执行
 * 用法: cd server && node src/migrations/fix_deploy.mjs
 */
import mysql from 'mysql2/promise'
import dotenv from 'dotenv'
import path from 'path'
import fs from 'fs'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
dotenv.config({ path: path.resolve(__dirname, '../../.env') })

const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '3306'),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'opportunity_management',
})

async function run() {
  console.log('Connecting to DB...')
  await pool.query('SELECT 1')
  console.log('Connected.')

  // 1. risk_reason
  try {
    await pool.query("ALTER TABLE opportunities ADD COLUMN risk_reason TEXT NULL COMMENT '风险异常原因汇总' AFTER is_big_deal")
    console.log('OK: ALTER TABLE ADD risk_reason')
  } catch (e) {
    if (e.message.includes('Duplicate column')) {
      console.log('SKIP: risk_reason already exists')
    } else {
      console.error('FAIL: ALTER TABLE ADD risk_reason:', e.message)
    }
  }

  // 2. level ENUM
  try {
    await pool.query("ALTER TABLE opportunities MODIFY level enum('S','A','B','C','公司级','事业部级','大区级','其它') DEFAULT 'C' COMMENT '项目级别'")
    console.log('OK: ALTER TABLE MODIFY level ENUM')
  } catch (e) {
    console.error('FAIL: ALTER TABLE MODIFY level ENUM:', e.message)
  }

  // 3. promote_reason (自动升级原因)
  try {
    await pool.query("ALTER TABLE opportunities ADD COLUMN promote_reason TEXT NULL COMMENT '自动升级原因' AFTER promoted_by")
    console.log('OK: ALTER TABLE ADD promote_reason')
  } catch (e) {
    if (e.message.includes('Duplicate column')) {
      console.log('SKIP: promote_reason already exists')
    } else {
      console.error('FAIL: ALTER TABLE ADD promote_reason:', e.message)
    }
  }

  // 4. review_opportunities.review_type
  try {
    await pool.query("ALTER TABLE review_opportunities ADD COLUMN review_type VARCHAR(20) DEFAULT '待复核' COMMENT '复核类型：待复核/已复核'")
    console.log('OK: ALTER TABLE review_opportunities ADD review_type')
  } catch (e) {
    if (e.message.includes('Duplicate column')) {
      console.log('SKIP: review_type already exists')
    } else {
      console.error('FAIL: ALTER TABLE review_opportunities ADD review_type:', e.message)
    }
  }

  // 5. todos.rule_id
  try {
    await pool.query("ALTER TABLE todos ADD COLUMN rule_id INT NULL COMMENT '关联规则ID' AFTER opportunity_id")
    console.log('OK: ALTER TABLE todos ADD rule_id')
  } catch (e) {
    if (e.message.includes('Duplicate column')) {
      console.log('SKIP: todos.rule_id already exists')
    } else {
      console.error('FAIL: ALTER TABLE todos ADD rule_id:', e.message)
    }
  }

  // 6. todos.rule_name
  try {
    await pool.query("ALTER TABLE todos ADD COLUMN rule_name VARCHAR(100) NULL COMMENT '关联规则名称' AFTER rule_id")
    console.log('OK: ALTER TABLE todos ADD rule_name')
  } catch (e) {
    if (e.message.includes('Duplicate column')) {
      console.log('SKIP: todos.rule_name already exists')
    } else {
      console.error('FAIL: ALTER TABLE todos ADD rule_name:', e.message)
    }
  }

  // 7. todos.risk_level
  try {
    await pool.query("ALTER TABLE todos ADD COLUMN risk_level ENUM('high','medium','low') NULL COMMENT '风险等级' AFTER rule_name")
    console.log('OK: ALTER TABLE todos ADD risk_level')
  } catch (e) {
    if (e.message.includes('Duplicate column')) {
      console.log('SKIP: todos.risk_level already exists')
    } else {
      console.error('FAIL: ALTER TABLE todos ADD risk_level:', e.message)
    }
  }

  // 8. todos.source_rule_id
  try {
    await pool.query("ALTER TABLE todos ADD COLUMN source_rule_id INT NULL COMMENT '来源规则ID' AFTER risk_level")
    console.log('OK: ALTER TABLE todos ADD source_rule_id')
  } catch (e) {
    if (e.message.includes('Duplicate column')) {
      console.log('SKIP: todos.source_rule_id already exists')
    } else {
      console.error('FAIL: ALTER TABLE todos ADD source_rule_id:', e.message)
    }
  }

  // 9. todos.archive_id
  try {
    await pool.query("ALTER TABLE todos ADD COLUMN archive_id INT NULL COMMENT '归档ID' AFTER source_rule_id")
    console.log('OK: ALTER TABLE todos ADD archive_id')
  } catch (e) {
    if (e.message.includes('Duplicate column')) {
      console.log('SKIP: todos.archive_id already exists')
    } else {
      console.error('FAIL: ALTER TABLE todos ADD archive_id:', e.message)
    }
  }

  // 10. todos.week_number
  try {
    await pool.query("ALTER TABLE todos ADD COLUMN week_number VARCHAR(10) NULL COMMENT '周数' AFTER archive_id")
    console.log('OK: ALTER TABLE todos ADD week_number')
  } catch (e) {
    if (e.message.includes('Duplicate column')) {
      console.log('SKIP: todos.week_number already exists')
    } else {
      console.error('FAIL: ALTER TABLE todos ADD week_number:', e.message)
    }
  }

  // 11. todos.assignee_user_id
  try {
    await pool.query("ALTER TABLE todos ADD COLUMN assignee_user_id CHAR(36) NULL COMMENT '责任人用户ID' AFTER week_number")
    console.log('OK: ALTER TABLE todos ADD assignee_user_id')
  } catch (e) {
    if (e.message.includes('Duplicate column')) {
      console.log('SKIP: todos.assignee_user_id already exists')
    } else {
      console.error('FAIL: ALTER TABLE todos ADD assignee_user_id:', e.message)
    }
  }

  // 12. todos.completed_at
  try {
    await pool.query("ALTER TABLE todos ADD COLUMN completed_at DATETIME NULL COMMENT '完成时间' AFTER assignee_user_id")
    console.log('OK: ALTER TABLE todos ADD completed_at')
  } catch (e) {
    if (e.message.includes('Duplicate column')) {
      console.log('SKIP: todos.completed_at already exists')
    } else {
      console.error('FAIL: ALTER TABLE todos ADD completed_at:', e.message)
    }
  }

  // 13. todos.source
  try {
    await pool.query("ALTER TABLE todos ADD COLUMN source VARCHAR(20) DEFAULT 'manual' NULL COMMENT '触发来源' AFTER completed_at")
    console.log('OK: ALTER TABLE todos ADD source')
  } catch (e) {
    if (e.message.includes('Duplicate column')) {
      console.log('SKIP: todos.source already exists')
    } else {
      console.error('FAIL: ALTER TABLE todos ADD source:', e.message)
    }
  }

  // 14. key_opportunity_rules table
  try {
    await pool.query(
      `CREATE TABLE IF NOT EXISTS key_opportunity_rules (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(200) NOT NULL,
        field VARCHAR(100) NOT NULL,
        operator VARCHAR(50) NOT NULL,
        value VARCHAR(500) NOT NULL,
        logic VARCHAR(20) DEFAULT 'AND',
        priority INT DEFAULT 0,
        remark TEXT,
        enabled TINYINT DEFAULT 1,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`
    )
    console.log('OK: CREATE TABLE key_opportunity_rules')
  } catch (e) {
    console.error('FAIL: CREATE TABLE key_opportunity_rules:', e.message)
  }

  // 15. risk_rules table
  try {
    await pool.query(
      `CREATE TABLE IF NOT EXISTS risk_rules (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(200) NOT NULL,
        type VARCHAR(50) NOT NULL,
        field VARCHAR(100),
        operator VARCHAR(50),
        value VARCHAR(500),
        params JSON,
        level VARCHAR(20) DEFAULT 'medium',
        enabled TINYINT DEFAULT 1,
        remark TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`
    )
    console.log('OK: CREATE TABLE risk_rules')
  } catch (e) {
    console.error('FAIL: CREATE TABLE risk_rules:', e.message)
  }

  // 16. todos.type
  try {
    await pool.query("ALTER TABLE todos ADD COLUMN type ENUM('risk','followup','other') DEFAULT 'other' AFTER remark")
    console.log('OK: ALTER TABLE todos ADD type')
  } catch (e) {
    if (e.message.includes('Duplicate column')) {
      console.log('SKIP: todos.type already exists')
    } else {
      console.error('FAIL: ALTER TABLE todos ADD type:', e.message)
    }
  }

  // 17. risk_scan_logs table
  try {
    await pool.query(
      `CREATE TABLE IF NOT EXISTS risk_scan_logs (
        id INT AUTO_INCREMENT PRIMARY KEY,
        scan_date DATETIME NOT NULL,
        scanned_count INT DEFAULT 0,
        matched_count INT DEFAULT 0,
        created_todo_count INT DEFAULT 0,
        details JSON,
        trigger_type VARCHAR(50) DEFAULT 'cron',
        operator_id CHAR(36),
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`
    )
    console.log('OK: CREATE TABLE risk_scan_logs')
  } catch (e) {
    console.error('FAIL: CREATE TABLE risk_scan_logs:', e.message)
  }

  await pool.end()
  console.log('Migration complete.')
}

run().catch(e => {
  console.error('Migration failed:', e)
  process.exit(1)
})
