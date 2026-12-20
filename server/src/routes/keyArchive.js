// 重点商机按周存档路由
// 负责：
//   1) 对当前 type=key 且 status=1 的商机做一次周快照
//   2) 提供周存档的查询（按周/按商机列表）
//   3) 提供"手动归档"接口
// 设计上不修改原 opportunities 表，避免与运营数据冲突

import express from 'express'
import mysql from 'mysql2/promise'
import { Opportunity } from '../models/index.js'
import { logOperation } from './operationLog.js'
import dayjs from 'dayjs'
import isoWeek from 'dayjs/plugin/isoWeek.js'
import advancedFormat from 'dayjs/plugin/advancedFormat.js'

dayjs.extend(isoWeek)
dayjs.extend(advancedFormat)

const router = express.Router()

// 复用 rules.js 里的连接池。避免每条路由都创建连接。
const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '3306'),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'opportunity_management',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
})

// 计算给定日期所在 ISO 周次（如 2025-W28）
// 之前用 dayjs.format('GGGG-[W]WW') 在某些环境会输出未替换的 token
// 改为基于 isoWeek() / isoWeekYear() API 手工拼装，更可靠
function getISOWeek(date = new Date()) {
  const d = dayjs(date)
  const year = d.isoWeekYear()
  const week = String(d.isoWeek()).padStart(2, '0')
  return `${year}-W${week}`
}

// 计算本周日（作为 snapshot_date）
function getWeekEndDate(date = new Date()) {
  // isoWeek 把周一视为一周开始
  const d = dayjs(date)
  const day = d.isoWeekday() // 1=Mon ... 7=Sun
  return d.add(7 - day, 'day').format('YYYY-MM-DD')
}

// 核心：执行一次周快照，把 type=key 且 status=1 的商机写入 key_opportunity_archives
async function runWeeklySnapshot({ weekNumber, snapshotDate, source = 'cron' } = {}) {
  const week = weekNumber || getISOWeek()
  const snapDate = snapshotDate || getWeekEndDate()

  // 1. 取出所有 key 商机
  const opportunities = await Opportunity.findAll({
    where: { type: 'key', status: 1 },
  })

  if (opportunities.length === 0) {
    return { weekNumber: week, snapshotDate: snapDate, total: 0, inserted: 0 }
  }

  // 2. 批量 UPSERT（依赖 uk_opp_week 唯一键，重复写入会被跳过）
  const values = []
  const params = []
  let inserted = 0
  // skipped 保留字段：未来 ON DUPLICATE 时统计已存在记录

  for (const opp of opportunities) {
    const o = opp.toJSON()
    // 完整快照数据
    const snapshot = JSON.stringify(o)
    values.push('(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
    const row = [
      o.id,
      week,
      snapDate,
      o.name || '',
      o.customerName == null ? null : String(o.customerName),
      o.region == null ? null : String(o.region),
      o.province == null ? null : String(o.province),
      o.level == null ? null : String(o.level),
      o.stage == null ? null : String(o.stage),
      Number(o.predictedAmount) || 0,
      Number(o.profit) || 0,
      o.ownerId == null ? null : String(o.ownerId),
      o.presalesOwner == null ? null : String(o.presalesOwner),
      o.expectedCloseDate == null ? null : String(o.expectedCloseDate),
      o.projectRisk == null ? null : String(o.projectRisk),
      o.currentProgress == null ? null : String(o.currentProgress),
      o.nextPlan == null ? null : String(o.nextPlan),
      o.riskDescription == null ? null : String(o.riskDescription),
      o.riskMeasures == null ? null : String(o.riskMeasures),
      snapshot,
    ]
    params.push(...row)
  }

  // 用 INSERT ... ON DUPLICATE KEY UPDATE 保证 (opportunity_id, week_number) 已存在时刷新快照
  const insertSql = `
    INSERT INTO key_opportunity_archives
      (opportunity_id, week_number, snapshot_date, name, customer_name, region, province, level, stage,
       predicted_amount, profit, owner_id, presales_owner, expected_close_date, project_risk,
       current_progress, next_plan, risk_description, risk_measures, snapshot)
    VALUES ${values.join(', ')}
    ON DUPLICATE KEY UPDATE
      snapshot_date = VALUES(snapshot_date),
      name = VALUES(name),
      customer_name = VALUES(customer_name),
      region = VALUES(region),
      province = VALUES(province),
      level = VALUES(level),
      stage = VALUES(stage),
      predicted_amount = VALUES(predicted_amount),
      profit = VALUES(profit),
      owner_id = VALUES(owner_id),
      presales_owner = VALUES(presales_owner),
      expected_close_date = VALUES(expected_close_date),
      project_risk = VALUES(project_risk),
      current_progress = VALUES(current_progress),
      next_plan = VALUES(next_plan),
      risk_description = VALUES(risk_description),
      risk_measures = VALUES(risk_measures),
      snapshot = VALUES(snapshot)
  `

  await pool.query(insertSql, params)
  // MySQL: ON DUPLICATE KEY UPDATE 时 affectedRows = 1 (update) + 1 (insert) * n
  // 我们用更直观的方式：upserted = total
  inserted = opportunities.length

  // 同步写一份操作日志（cron 触发时 req 不存在，try-catch 兜底）
  try {
    if (source === 'manual') {
      // manual 触发时由调用方写入
    }
  } catch (e) {
    // ignore
  }

  return {
    weekNumber: week,
    snapshotDate: snapDate,
    total: opportunities.length,
    inserted,
    skipped: 0,
    source,
  }
}

// 手动触发本周快照（管理员）
router.post('/snapshot', async (req, res) => {
  try {
    if (req.user?.role !== 'admin') {
      return res.status(403).json({ code: 403, message: '需要管理员权限' })
    }

    const { weekNumber, snapshotDate } = req.body || {}
    const result = await runWeeklySnapshot({ weekNumber, snapshotDate, source: 'manual' })

    await logOperation(
      req.user?.userId,
      req.user?.name,
      'create',
      'key_opportunity_archive',
      null,
      `手动快照 ${result.weekNumber} 共 ${result.inserted} 条`,
      JSON.stringify(result),
      req.ip
    )

    res.json({ code: 0, message: '快照完成', data: result })
  } catch (error) {
    console.error('Manual snapshot error:', error)
    res.status(500).json({ code: 500, message: '快照失败: ' + error.message })
  }
})

// 列出周存档（按周汇总）
router.get('/', async (req, res) => {
  try {
    const { page = 1, pageSize = 20, weekNumber, region, level, ownerId, keyword } = req.query
    const where = []

    if (weekNumber) where.push(`week_number = '${String(weekNumber).replace(/'/g, '')}'`)
    if (region) where.push(`region = '${String(region).replace(/'/g, '')}'`)
    if (level) where.push(`level = '${String(level).replace(/'/g, '')}'`)
    if (ownerId) where.push(`owner_id = '${String(ownerId).replace(/'/g, '')}'`)
    if (keyword) {
      const safe = String(keyword).replace(/'/g, '')
      where.push(`(name LIKE '%${safe}%' OR customer_name LIKE '%${safe}%')`)
    }

    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : ''

    // 1) 周次汇总列表
    // 过滤历史脏数据：仅显示符合 YYYY-WNN 格式的周次
    const baseWhere = where.length ? `${whereSql} AND ` : 'WHERE '
    const formatFilter = `week_number REGEXP '^[0-9]{4}-W[0-9]{1,2}$'`

    const [weeks] = await pool.query(
      `SELECT
         week_number AS weekNumber,
         MIN(snapshot_date) AS snapshotDate,
         COUNT(*) AS total,
         SUM(CASE WHEN level IN ('S','A') THEN 1 ELSE 0 END) AS keyLevelCount,
         SUM(predicted_amount) AS totalAmount,
         SUM(profit) AS totalProfit
       FROM key_opportunity_archives
       ${baseWhere}${formatFilter}
       GROUP BY week_number
       ORDER BY week_number DESC
       LIMIT ? OFFSET ?`,
      [parseInt(pageSize), (parseInt(page) - 1) * parseInt(pageSize)]
    )

    const [countRows] = await pool.query(
      `SELECT COUNT(DISTINCT week_number) AS total FROM key_opportunity_archives ${baseWhere}${formatFilter}`
    )

    res.json({
      code: 0,
      message: 'success',
      data: {
        list: weeks,
        total: countRows[0]?.total || 0,
        page: parseInt(page),
        pageSize: parseInt(pageSize),
      },
    })
  } catch (error) {
    console.error('List archives error:', error)
    res.status(500).json({ code: 500, message: '获取存档列表失败' })
  }
})

// 列出指定周次的商机明细
router.get('/week/:weekNumber', async (req, res) => {
  try {
    const { weekNumber } = req.params
    const { page = 1, pageSize = 50, region, level, ownerId } = req.query
    const where = [`week_number = ?`]
    const params = [String(weekNumber)]

    if (region) {
      where.push('region = ?')
      params.push(String(region))
    }
    if (level) {
      where.push('level = ?')
      params.push(String(level))
    }
    if (ownerId) {
      where.push('owner_id = ?')
      params.push(String(ownerId))
    }

    const [rows] = await pool.query(
      `SELECT
         id, opportunity_id AS opportunityId, week_number AS weekNumber, snapshot_date AS snapshotDate,
         name, customer_name AS customerName, region, province, level, stage,
         predicted_amount AS predictedAmount, profit, owner_id AS ownerId, presales_owner AS presalesOwner,
         expected_close_date AS expectedCloseDate, project_risk AS projectRisk,
         current_progress AS currentProgress, next_plan AS nextPlan,
         risk_description AS riskDescription, risk_measures AS riskMeasures, snapshot
       FROM key_opportunity_archives
       WHERE ${where.join(' AND ')}
       ORDER BY level, predicted_amount DESC
       LIMIT ? OFFSET ?`,
      [...params, parseInt(pageSize), (parseInt(page) - 1) * parseInt(pageSize)]
    )

    const [countRows] = await pool.query(
      `SELECT COUNT(*) AS total FROM key_opportunity_archives WHERE ${where.join(' AND ')}`,
      params
    )

    res.json({
      code: 0,
      message: 'success',
      data: {
        list: rows,
        total: countRows[0]?.total || 0,
        page: parseInt(page),
        pageSize: parseInt(pageSize),
      },
    })
  } catch (error) {
    console.error('List week archives error:', error)
    res.status(500).json({ code: 500, message: '获取周存档明细失败' })
  }
})

// ============================================================
// 周存档对比 API（环比上周 + 同比去年同周 + 商机级变化）
// ============================================================

// 解析 ISO 周次 "2026-W28" → { year: 2026, week: 28 }
// 兼容历史脏数据: "GGGG-WWW" (未替换的 dayjs token)
function parseISOWeek(weekStr) {
  const s = String(weekStr)
  const m = s.match(/^(\d{4})-W(\d{1,2})$/i)
  if (m) return { year: parseInt(m[1]), week: parseInt(m[2]) }
  // 脏数据兜底: 返回 null，调用方走 400 错误
  return null
}

// 获取前一周末的 ISO 周次
function prevWeek(weekStr) {
  const p = parseISOWeek(weekStr)
  if (!p) return null
  if (p.week > 1) {
    const w = p.week - 1
    return `${p.year}-W${String(w).padStart(2, '0')}`
  }
  // 跨年：取上一年最后一周（ISO 周最多 53）
  return `${p.year - 1}-W53`
}

// 获取去年同周的 ISO 周次
function sameWeekLastYear(weekStr) {
  const p = parseISOWeek(weekStr)
  if (!p) return null
  return `${p.year - 1}-W${String(p.week).padStart(2, '0')}`
}

// 取一条周汇总
async function getWeekSummary(weekNumber) {
  if (!weekNumber) return null
  const [rows] = await pool.query(
    `SELECT
       week_number AS weekNumber,
       MIN(snapshot_date) AS snapshotDate,
       COUNT(*) AS total,
       SUM(CASE WHEN level IN ('S','A') THEN 1 ELSE 0 END) AS keyLevelCount,
       SUM(predicted_amount) AS totalAmount,
       SUM(profit) AS totalProfit
     FROM key_opportunity_archives
     WHERE week_number = ?
     GROUP BY week_number`,
    [String(weekNumber)]
  )
  return rows[0] || null
}

// 取一条周的全部商机明细
async function getWeekItems(weekNumber) {
  if (!weekNumber) return []
  const [rows] = await pool.query(
    `SELECT
       opportunity_id AS opportunityId, name, level, stage,
       predicted_amount AS predictedAmount, profit, project_risk AS projectRisk,
       customer_name AS customerName, region, province, owner_id AS ownerId,
       presales_owner AS presalesOwner, expected_close_date AS expectedCloseDate,
       current_progress AS currentProgress
     FROM key_opportunity_archives
     WHERE week_number = ?`,
    [String(weekNumber)]
  )
  return rows
}

// 对比 API
router.get('/compare/:weekNumber', async (req, res) => {
  try {
    const { weekNumber } = req.params
    if (!parseISOWeek(weekNumber)) {
      return res.status(400).json({ code: 400, message: '周次格式无效，应为 YYYY-WNN' })
    }

    const curSummary = await getWeekSummary(weekNumber)
    if (!curSummary) {
      return res.status(404).json({ code: 404, message: `周次 ${weekNumber} 无存档数据` })
    }

    const prevWeekNumber = prevWeek(weekNumber)
    const prevSummary = await getWeekSummary(prevWeekNumber)

    const yoyWeekNumber = sameWeekLastYear(weekNumber)
    let yoySummary = null
    if (yoyWeekNumber !== weekNumber) {
      yoySummary = await getWeekSummary(yoyWeekNumber)
    }

    // 商机级变化：当前周和上周的商机集合做 diff
    const curItems = await getWeekItems(weekNumber)
    const prevItems = prevSummary ? await getWeekItems(prevWeekNumber) : []

    const curMap = new Map(curItems.map(i => [i.opportunityId, i]))
    const prevMap = new Map(prevItems.map(i => [i.opportunityId, i]))

    const added = []
    const removed = []
    const levelChanged = []
    const stageChanged = []
    const amountChanged = []
    const riskChanged = []

    // 找新增和变化的
    for (const cur of curItems) {
      const prev = prevMap.get(cur.opportunityId)
      if (!prev) {
        added.push(cur)
        continue
      }
      if (prev.level !== cur.level)
        levelChanged.push({
          opportunityId: cur.opportunityId,
          name: cur.name,
          prevField: prev.level,
          curField: cur.level,
          field: 'level',
        })
      if (prev.stage !== cur.stage)
        stageChanged.push({
          opportunityId: cur.opportunityId,
          name: cur.name,
          prevField: prev.stage,
          curField: cur.stage,
          field: 'stage',
        })
      if (Number(prev.predictedAmount) !== Number(cur.predictedAmount))
        amountChanged.push({
          opportunityId: cur.opportunityId,
          name: cur.name,
          prevField: Number(prev.predictedAmount),
          curField: Number(cur.predictedAmount),
          field: 'predictedAmount',
        })
      if (prev.projectRisk !== cur.projectRisk)
        riskChanged.push({
          opportunityId: cur.opportunityId,
          name: cur.name,
          prevField: prev.projectRisk,
          curField: cur.projectRisk,
          field: 'projectRisk',
        })
    }

    // 找减少的
    for (const prev of prevItems) {
      if (!curMap.has(prev.opportunityId)) {
        removed.push(prev)
      }
    }

    res.json({
      code: 0,
      message: 'success',
      data: {
        current: curSummary,
        prevWeek: prevSummary,
        sameWeekLastYear: yoySummary,
        changes: {
          added,
          removed,
          levelChanged,
          stageChanged,
          amountChanged,
          riskChanged,
        },
      },
    })
  } catch (error) {
    console.error('Compare archives error:', error)
    res.status(500).json({ code: 500, message: '对比失败: ' + error.message })
  }
})

// 查询单条商机的历史快照
router.get('/opportunity/:opportunityId', async (req, res) => {
  try {
    const { opportunityId } = req.params
    const [rows] = await pool.query(
      `SELECT
         id, opportunity_id AS opportunityId, week_number AS weekNumber, snapshot_date AS snapshotDate,
         name, customer_name AS customerName, region, province, level, stage,
         predicted_amount AS predictedAmount, profit, owner_id AS ownerId, presales_owner AS presalesOwner,
         expected_close_date AS expectedCloseDate, project_risk AS projectRisk,
         current_progress AS currentProgress, next_plan AS nextPlan,
         risk_description AS riskDescription, risk_measures AS riskMeasures
       FROM key_opportunity_archives
       WHERE opportunity_id = ?
       ORDER BY week_number DESC`,
      [String(opportunityId)]
    )
    res.json({ code: 0, message: 'success', data: rows })
  } catch (error) {
    console.error('List opportunity history error:', error)
    res.status(500).json({ code: 500, message: '获取商机历史快照失败' })
  }
})

export default router
// 把内部函数也导出，供 jobs/index.js 调用
export { runWeeklySnapshot, getISOWeek, getWeekEndDate }
