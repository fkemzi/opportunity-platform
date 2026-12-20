import express from 'express'
import { User } from '../models/index.js'
import { sequelize } from '../config/database.js'
import { QueryTypes } from 'sequelize'
import { v4 as uuidv4 } from 'uuid'

const router = express.Router()

// 确保表存在（启动时调用一次即可）
let _tableReady = false
async function ensureTableExists() {
  if (_tableReady) return true
  try {
    await sequelize.query(`
      CREATE TABLE IF NOT EXISTS operation_logs (
        id VARCHAR(36) PRIMARY KEY,
        entity_type VARCHAR(50),
        entity_id VARCHAR(36),
        operation VARCHAR(50),
        field_name VARCHAR(100),
        old_value TEXT,
        new_value TEXT,
        operator_id VARCHAR(36),
        ip_address VARCHAR(50),
        user_agent VARCHAR(500),
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_operator_id (operator_id),
        INDEX idx_operation (operation),
        INDEX idx_entity_type (entity_type),
        INDEX idx_created_at (created_at)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `)
    _tableReady = true
    console.log('Operation logs table ready')
    return true
  } catch (error) {
    console.error('Failed to ensure operation_logs table exists:', error.message)
    return false
  }
}

// 记录操作日志
export async function logOperation(userId, userName, action, targetType, targetId, targetName, details, ipAddress) {
  try {
    await ensureTableExists()
    const id = uuidv4()
    await sequelize.query(
      `
      INSERT INTO operation_logs (
        id, entity_type, entity_id, operation, field_name, old_value, new_value, operator_id, ip_address, created_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())
    `,
      {
        replacements: [
          id,
          targetType || null,   // entity_type
          targetId || null,     // entity_id
          action || null,       // operation
          targetName || null,   // field_name
          null,                 // old_value
          details || null,      // new_value
          userId || null,       // operator_id
          ipAddress || null,    // ip_address
        ],
      }
    )
  } catch (error) {
    console.error('Failed to log operation:', error.message, error.stack)
  }
}

// 获取操作日志列表（仅管理员）
router.get('/', async (req, res) => {
  try {
    const tableReady = await ensureTableExists()
    if (!tableReady) {
      return res.json({
        code: 0,
        message: 'success',
        data: {
          list: [],
          total: 0,
          page: 1,
          pageSize: 50,
        },
      })
    }
    if (req.user?.role !== 'admin') {
      return res.status(403).json({ code: 403, message: '需要管理员权限' })
    }

    const { page = 1, pageSize = 50, userId, action, startDate, endDate, targetType } = req.query

    let sql = `
      SELECT
        ol.*,
        u.name AS user_name,
        ol.field_name AS target_name,
        ol.new_value AS details,
        ol.entity_type AS target_type,
        ol.entity_id AS target_id
      FROM operation_logs ol
      LEFT JOIN users u ON ol.operator_id = u.id
      WHERE 1=1`
    const params = []

    if (targetType) {
      sql += ` AND ol.entity_type = ?`
      params.push(targetType)
    }
    if (userId) {
      sql += ` AND ol.operator_id = ?`
      params.push(userId)
    }
    if (action) {
      sql += ` AND ol.operation = ?`
      params.push(action)
    }
    if (startDate) {
      sql += ` AND ol.created_at >= ?`
      params.push(new Date(startDate))
    }
    if (endDate) {
      sql += ` AND ol.created_at <= ?`
      params.push(new Date(endDate + ' 23:59:59'))
    }

    sql += ` ORDER BY ol.created_at DESC LIMIT ${parseInt(pageSize)} OFFSET ${(parseInt(page) - 1) * parseInt(pageSize)}`

    console.log('Executing sql:', sql, 'with params:', params)
    const rows = await sequelize.query(sql, { replacements: params, type: QueryTypes.SELECT })
    console.log('Query result:', rows)

    let countSql = `SELECT COUNT(*) as total FROM operation_logs WHERE 1=1`
    const countParams = []
    if (targetType) {
      countSql += ` AND entity_type = ?`
      countParams.push(targetType)
    }
    if (userId) {
      countSql += ` AND operator_id = ?`
      countParams.push(userId)
    }
    if (action) {
      countSql += ` AND operation = ?`
      countParams.push(action)
    }
    if (startDate) {
      countSql += ` AND created_at >= ?`
      countParams.push(new Date(startDate))
    }
    if (endDate) {
      countSql += ` AND created_at <= ?`
      countParams.push(new Date(endDate + ' 23:59:59'))
    }

    const [countResult] = await sequelize.query(countSql, { replacements: countParams, type: QueryTypes.SELECT })
    const count = countResult?.total || 0

    res.json({
      code: 0,
      message: 'success',
      data: {
        list: rows,
        total: count,
        page: parseInt(page),
        pageSize: parseInt(pageSize),
      },
    })
  } catch (error) {
    console.error('Get operation logs error:', error)
    res.status(500).json({ code: 500, message: '获取操作日志失败' })
  }
})

// 获取当前用户的操作日志
router.get('/my', async (req, res) => {
  try {
    const tableReady = await ensureTableExists()
    console.log('Table ready:', tableReady)
    if (!tableReady) {
      return res.json({
        code: 0,
        message: 'success',
        data: {
          list: [],
          total: 0,
          page: 1,
          pageSize: 50,
        },
      })
    }
    const { page = 1, pageSize = 50, action, startDate, endDate } = req.query

    const userId = req.user.userId
    let sql = `SELECT * FROM operation_logs WHERE operator_id = ?`
    const params = [userId]

    if (action) {
      sql += ` AND operation = ?`
      params.push(action)
    }
    if (startDate) {
      sql += ` AND created_at >= ?`
      params.push(new Date(startDate))
    }
    if (endDate) {
      sql += ` AND created_at <= ?`
      params.push(new Date(endDate + ' 23:59:59'))
    }

    sql += ` ORDER BY created_at DESC LIMIT ${parseInt(pageSize)} OFFSET ${(parseInt(page) - 1) * parseInt(pageSize)}`

    console.log('Executing sql:', sql, 'with params:', params)
    const rows = await sequelize.query(sql, { replacements: params, type: QueryTypes.SELECT })
    console.log('Query result:', rows)

    const countSql = `SELECT COUNT(*) as total FROM operation_logs WHERE operator_id = ?`
    const [countResult] = await sequelize.query(countSql, { replacements: [userId], type: QueryTypes.SELECT })
    const count = countResult?.total || 0

    res.json({
      code: 0,
      message: 'success',
      data: {
        list: rows,
        total: count,
        page: parseInt(page),
        pageSize: parseInt(pageSize),
      },
    })
  } catch (error) {
    console.error('Get my operation logs error:', error.message, error.stack)
    res.status(500).json({ code: 500, message: '获取操作日志失败: ' + error.message })
  }
})

// 获取所有用户列表（用于筛选）
router.get('/users', async (req, res) => {
  try {
    await ensureTableExists()
    if (req.user?.role !== 'admin') {
      return res.status(403).json({ code: 403, message: '需要管理员权限' })
    }

    const users = await User.findAll({
      attributes: ['id', 'name', 'employeeId'],
      where: { status: 1 },
      order: [['name', 'ASC']],
    })

    res.json({ code: 0, message: 'success', data: users })
  } catch (error) {
    console.error('Get users error:', error)
    res.status(500).json({ code: 500, message: '获取用户列表失败' })
  }
})

export { ensureTableExists }

export default router
