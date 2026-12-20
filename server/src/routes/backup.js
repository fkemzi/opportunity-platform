import { Router } from 'express'
import mysql from 'mysql2/promise'
import { exec } from 'child_process'
import fs from 'fs'
import path from 'path'
import { authMiddleware } from '../middlewares/auth.js'

const router = Router()

// 数据库连接配置（从环境变量读取）
const dbConfig = {
  host: process.env.DB_HOST || '127.0.0.1',
  port: parseInt(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'opportunity_management',
}

const BACKUP_DIR = process.env.BACKUP_DIR || '/tmp/db_backups'

/**
 * POST /api/backup/full - 全平台数据库备份
 * 导出所有表的 CREATE TABLE + INSERT 语句，生成 .sql 文件并下载
 */
router.post('/full', authMiddleware, async (req, res) => {
  try {
    // 确保备份目录存在
    if (!fs.existsSync(BACKUP_DIR)) {
      fs.mkdirSync(BACKUP_DIR, { recursive: true })
    }

    const timestamp = new Date().toISOString().replace(/[:.]/g, '-')
    const fileName = `backup_${timestamp}.sql`
    const filePath = path.join(BACKUP_DIR, fileName)

    // 尝试使用 mysqldump（更高效）
    const { password, user, host, port, database } = dbConfig
    // 空密码时不能传 -p，否则 mysqldump 会尝试交互式密码输入导致挂起
    const passArg = password ? `-p"${password}"` : '--skip-password'
    const cmd = `mysqldump -u${user} ${passArg} -h${host} -P${port} --single-transaction --routines --triggers --events --hex-blob --skip-lock-tables ${database} > "${filePath}"`

    exec(cmd, { timeout: 120000 }, async (error, stdout, stderr) => {
      try {
        // mysqldump 不可用（未安装、无权限等）或超时被杀时，回退到手动导出
        if (error) {
          console.log(`mysqldump failed (${error.killed ? 'timeout' : error.code || 'unknown'}), using manual export`)
          await manualExport(filePath, res, fileName)
          return
        }

        // mysqldump 成功：检查输出文件是否有效
        if (fs.existsSync(filePath) && fs.statSync(filePath).size > 0) {
          sendBackupFile(filePath, fileName, res)
        } else {
          // 输出文件为空，回退到手动导出
          console.log('mysqldump produced empty file, using manual export')
          await manualExport(filePath, res, fileName)
        }
      } catch (fallbackError) {
        console.error('Backup fallback error:', fallbackError)
        if (!res.headersSent) {
          res.status(500).json({ code: 500, message: '备份失败：' + fallbackError.message })
        }
      }
    })
  } catch (error) {
    console.error('Backup error:', error)
    res.status(500).json({ code: 500, message: '备份失败：' + error.message })
  }
})

/**
 * GET /api/backup/history - 获取备份文件列表
 */
router.get('/history', authMiddleware, async (req, res) => {
  try {
    if (!fs.existsSync(BACKUP_DIR)) {
      return res.json({ code: 200, data: [] })
    }

    const files = fs.readdirSync(BACKUP_DIR)
      .filter(f => f.endsWith('.sql'))
      .map(f => {
        const filePath = path.join(BACKUP_DIR, f)
        const stat = fs.statSync(filePath)
        return {
          name: f,
          size: stat.size,
          sizeDisplay: formatSize(stat.size),
          createdAt: stat.birthtime.toISOString(),
        }
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 20)

    res.json({ code: 200, data: files })
  } catch (error) {
    res.status(500).json({ code: 500, message: '获取备份列表失败' })
  }
})

/**
 * GET /api/backup/download/:name - 下载指定备份文件
 */
router.get('/download/:name', authMiddleware, async (req, res) => {
  try {
    const fileName = req.params.name
    // 安全检查：防止路径遍历
    if (fileName.includes('..') || fileName.includes('/')) {
      return res.status(400).json({ code: 400, message: '无效的文件名' })
    }
    const filePath = path.join(BACKUP_DIR, fileName)
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ code: 404, message: '备份文件不存在' })
    }
    sendBackupFile(filePath, fileName, res)
  } catch (error) {
    res.status(500).json({ code: 500, message: '下载失败' })
  }
})

/**
 * DELETE /api/backup/:name - 删除指定备份文件
 */
router.delete('/:name', authMiddleware, async (req, res) => {
  try {
    const fileName = req.params.name
    if (fileName.includes('..') || fileName.includes('/')) {
      return res.status(400).json({ code: 400, message: '无效的文件名' })
    }
    const filePath = path.join(BACKUP_DIR, fileName)
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath)
    }
    res.json({ code: 200, message: '备份文件已删除' })
  } catch (error) {
    res.status(500).json({ code: 500, message: '删除失败' })
  }
})

/**
 * 手动导出数据库（不依赖 mysqldump）
 */
async function manualExport(filePath, res, fileName) {
  let connection
  try {
    connection = await mysql.createConnection({
      ...dbConfig,
      multipleStatements: true,
    })

    let sql = `-- 全平台数据库备份\n`
    sql += `-- 数据库: ${dbConfig.database}\n`
    sql += `-- 生成时间: ${new Date().toISOString()}\n`
    sql += `-- 导出方式: 手动导出\n\n`
    sql += `SET NAMES utf8mb4;\n`
    sql += `SET FOREIGN_KEY_CHECKS = 0;\n\n`

    // 导出所有表
    const [tables] = await connection.query('SHOW TABLES')
    const dbName = dbConfig.database

    for (const row of tables) {
      const tableName = row[`Tables_in_${dbName}`]
      console.log(`  Exporting table: ${tableName}`)

      // CREATE TABLE
      const [createResult] = await connection.query(`SHOW CREATE TABLE \`${tableName}\``)
      if (createResult.length > 0) {
        sql += `\n-- ----------------------------\n`
        sql += `-- Table: ${tableName}\n`
        sql += `-- ----------------------------\n`
        sql += `DROP TABLE IF EXISTS \`${tableName}\`;\n`
        sql += createResult[0]['Create Table'] + `;\n\n`
      }

      // INSERT 数据（分批读取避免内存溢出）
      const [countResult] = await connection.query(`SELECT COUNT(*) as cnt FROM \`${tableName}\``)
      const totalRows = countResult[0].cnt
      if (totalRows === 0) continue

      sql += `-- Data for ${tableName} (${totalRows} rows)\n`
      sql += `LOCK TABLES \`${tableName}\` WRITE;\n`
      sql += `/*!40000 ALTER TABLE \`${tableName}\` DISABLE KEYS */;\n`

      const batchSize = 500
      const totalBatches = Math.ceil(totalRows / batchSize)

      for (let offset = 0; offset < totalRows; offset += batchSize) {
        const [rows] = await connection.query(`SELECT * FROM \`${tableName}\` LIMIT ${batchSize} OFFSET ${offset}`)
        if (rows.length > 0) {
          const columns = Object.keys(rows[0])
          const values = rows.map(r => {
            const vals = columns.map(col => escapeValue(r[col]))
            return `(${vals.join(', ')})`
          }).join(',\n')
          sql += `INSERT INTO \`${tableName}\` (\`${columns.join('`, `')}\`) VALUES\n${values};\n`
        }
      }

      sql += `/*!40000 ALTER TABLE \`${tableName}\` ENABLE KEYS */;\n`
      sql += `UNLOCK TABLES;\n\n`
    }

    sql += `SET FOREIGN_KEY_CHECKS = 1;\n`
    sql += `-- 备份完成\n`

    fs.writeFileSync(filePath, sql, 'utf-8')
    sendBackupFile(filePath, fileName, res)
  } catch (error) {
    console.error('Manual export error:', error)
    if (fs.existsSync(filePath)) {
      sendBackupFile(filePath, fileName, res)
    } else {
      res.status(500).json({ code: 500, message: '手动备份失败：' + error.message })
    }
  } finally {
    if (connection) await connection.end()
  }
}

/**
 * 转义 SQL 值
 */
function escapeValue(val) {
  if (val === null || val === undefined) return 'NULL'
  if (typeof val === 'number') return String(val)
  if (val instanceof Date) return `'${val.toISOString().slice(0, 19).replace('T', ' ')}'`
  if (typeof val === 'boolean') return val ? '1' : '0'
  if (Buffer.isBuffer(val)) return `0x${val.toString('hex')}`
  const str = String(val).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n').replace(/\r/g, '\\r')
  return `'${str}'`
}

/**
 * 发送备份文件
 */
function sendBackupFile(filePath, fileName, res) {
  const stat = fs.statSync(filePath)
  res.setHeader('Content-Type', 'application/sql')
  res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`)
  res.setHeader('Content-Length', stat.size)
  const stream = fs.createReadStream(filePath)
  stream.pipe(res)
}

function formatSize(bytes) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

export default router
