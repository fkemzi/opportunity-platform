// 风险判定 + 上报待办 路由
// 1) 复用既有 risk_rules 表（与现有 rules 路由保持一致）
// 2) 对 type=key 的商机做风险扫描，命中规则后向 todos 表写入一条 type=risk 的待办
// 3) 提供手动扫描、扫描日志、规则查询等接口
//
// 风险类型（rule.type）支持：
//   no_followup                  - 未跟进天数超过阈值（params.days）
//   level_high                   - 级别为 S/A 且最新进展超过阈值未更新（params.days）
//   stage_stagnant               - 项目阶段停滞超过阈值天数（params.days）
//   due_date_passed              - 预计签约日期已过且未赢/输单
//   amount_missing               - 预测金额/毛利/签单预测 缺失
//   project_risk                 - 项目风险字段为"高风险"或"中风险"且超过阈值未更新（params.days）
//   sign_receive_date_anomaly    - 签约与签收日期间隔异常（<20 天）
//   expected_date_passed         - 预计签约/签收时间早于当前时间
//   sign_receive_interval_short  - 预计签约与签收日期间隔≤3天（params.maxDays）
//   amount_large                 - 商机金额≥阈值（params.minAmount，默认500万）
//   stage_low_old                - 阶段<4且商机建立>150天（params.maxStage, params.creationDays）
//   budget_not_approved          - 客户预算未批复且阶段≥4（params.minStage）
//   amount_zero                  - 商机金额≤0元
//   profit_zero                  - 毛利金额≤0元
//   gross_margin_rate_low        - 预估毛利≤15%（税前预估毛利率 = profit / predictedAmount * 100）
//   gross_margin_rate_high       - 预估毛利≥60%（税前预估毛利率 = profit / predictedAmount * 100）
//   project_profit_le_profit     - 项目总毛利≤项目税后总毛利
//
// 命中规则后：
//   - 向 todos 表写入一条记录（type='risk', riskLevel 来自 rule.level）
//   - 通过 (opportunity_id, content) 去重：同一条商机 + 同一条待办内容只生成一次，已存在（不限状态）则不再重复生成
//   - 已存在记录不会被修改，保留之前数据里的状态（pending/in_progress/completed/cancelled 均保留）
//   - 责任人默认取商机 ownerId

import express from 'express'
import mysql from 'mysql2/promise'
import { v4 as uuidv4 } from 'uuid'
import { Opportunity } from '../models/index.js'
import { logOperation } from './operationLog.js'
import dayjs from 'dayjs'
import { RISK_TYPE_LABEL } from '@project/shared/constants'
import { requireEditPermission } from '../middlewares/auth.js'

// 高级别集合（兼容历史 SABC 与新中文值）
const HIGH_LEVELS = ['S', 'A', '公司级', '事业部级']
const MID_LEVELS = ['S', 'A', 'B', '公司级', '事业部级', '大区级']

// 提取阶段编号（1-7），赢单/输单按高分处理
function getStageNumber(stage) {
  if (!stage) return 0
  const match = String(stage).match(/^(\d+)-/)
  if (match) return parseInt(match[1])
  if (['赢单', '输单'].includes(stage)) return 99
  return 0
}

const router = express.Router()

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

// 取一个商机 ownerId 对应的 User.id（找不到则 null）
async function resolveAssigneeUserId(ownerIdLike) {
  if (!ownerIdLike) return null
  // ownerId 现在存的是姓名（自由文本），所以按姓名找用户
  const [rows] = await pool.query('SELECT id FROM users WHERE name = ? LIMIT 1', [String(ownerIdLike)])
  return rows[0]?.id || null
}

// 计算"距今天数"工具
const daysBetween = d => {
  if (!d) return Infinity
  const t = new Date(d).getTime()
  if (Number.isNaN(t)) return Infinity
  const now = Date.now()
  return Math.floor((now - t) / (24 * 60 * 60 * 1000))
}

// 单条风险规则判定：返回 { matched, content, reason, priority, dueDate, level }
function evaluateRiskRule(opportunity, rule) {
  const params = rule.params || {}
  const type = rule.type

  // 1. 未跟进天数超过阈值
  if (type === 'no_followup') {
    const days = Number(params.days) || 7
    // 优先用 lastProgressUpdate，其次 updatedAt
    const last = opportunity.lastProgressUpdate || opportunity.updatedAt
    const lastDays = daysBetween(last)
    if (lastDays >= days) {
      return {
        matched: true,
        reason: `商机"${opportunity.name}"已 ${lastDays} 天未更新最新进展（阈值 ${days} 天）`,
        priority: rule.level,
        dueDate: dayjs().add(2, 'day').format('YYYY-MM-DD'),
      }
    }
    return { matched: false }
  }

  // 2. S/A 级商机最新进展停滞
  if (type === 'level_high') {
    const days = Number(params.days) || 7
    if (!HIGH_LEVELS.includes(opportunity.level)) return { matched: false }
    const last = opportunity.lastProgressUpdate || opportunity.updatedAt
    const lastDays = daysBetween(last)
    if (lastDays >= days) {
      return {
        matched: true,
        reason: `${opportunity.level}级商机"${opportunity.name}"已 ${lastDays} 天未更新最新进展（阈值 ${days} 天）`,
        priority: rule.level,
        dueDate: dayjs().add(1, 'day').format('YYYY-MM-DD'),
      }
    }
    return { matched: false }
  }

  // 3. 项目阶段停滞
  if (type === 'stage_stagnant') {
    const days = Number(params.days) || 14
    const last = opportunity.lastProgressUpdate || opportunity.updatedAt
    const lastDays = daysBetween(last)
    const inProgress = !['赢单', '输单', '已关闭'].includes(opportunity.stage)
    if (inProgress && lastDays >= days) {
      return {
        matched: true,
        reason: `商机"${opportunity.name}"当前阶段"${opportunity.stage || '未知'}"已 ${lastDays} 天未推进（阈值 ${days} 天）`,
        priority: rule.level,
        dueDate: dayjs().add(3, 'day').format('YYYY-MM-DD'),
      }
    }
    return { matched: false }
  }

  // 4. 预计签约日期已过且未结单
  if (type === 'due_date_passed') {
    const expected = opportunity.expectedSignDate
    if (!expected) return { matched: false }
    const days = Number(params.days) || 0
    const passedDays = -daysBetween(expected) // 负值表示未到
    if (passedDays >= days && !['赢单', '输单', '已关闭'].includes(opportunity.stage)) {
      return {
        matched: true,
        reason: `商机"${opportunity.name}"预计签约日期已过期 ${passedDays} 天，阶段仍为"${opportunity.stage || '未知'}"`,
        priority: rule.level,
        dueDate: dayjs().add(1, 'day').format('YYYY-MM-DD'),
      }
    }
    return { matched: false }
  }

  // 5. 关键字段缺失
  if (type === 'amount_missing') {
    const missing = []
    if (!opportunity.predictedAmount || Number(opportunity.predictedAmount) === 0) missing.push('预测金额')
    if (!opportunity.profit || Number(opportunity.profit) === 0) missing.push('预计毛利')
    if (!opportunity.expectedCloseDate) missing.push('签单预测')
    if (missing.length > 0 && MID_LEVELS.includes(opportunity.level)) {
      return {
        matched: true,
        reason: `商机"${opportunity.name}"（${opportunity.level}级）缺少关键字段：${missing.join('、')}`,
        priority: rule.level,
        dueDate: dayjs().add(2, 'day').format('YYYY-MM-DD'),
      }
    }
    return { matched: false }
  }

  // 6. 项目风险字段为高/中风险且超过阈值未更新
  if (type === 'project_risk') {
    const days = Number(params.days) || 5
    if (!['高风险', '中风险'].includes(opportunity.projectRisk)) return { matched: false }
    const last = opportunity.lastProgressUpdate || opportunity.updatedAt
    const lastDays = daysBetween(last)
    if (lastDays >= days) {
      return {
        matched: true,
        reason: `商机"${opportunity.name}"标记为"${opportunity.projectRisk}"且已 ${lastDays} 天未更新风险应对措施（阈值 ${days} 天）`,
        priority: rule.level,
        dueDate: dayjs().add(1, 'day').format('YYYY-MM-DD'),
      }
    }
    return { matched: false }
  }

  // 7. 签约与签收日期间隔异常（不得同日或间隔≤3天，须至少间隔20天）
  if (type === 'sign_receive_date_anomaly') {
    const expectedClose = opportunity.expectedCloseDate // 预计签约日期
    const expectedReceive = opportunity.expectedReceiveDate // 预计签收日期

    // 两个日期都必须存在才校验
    if (!expectedClose || !expectedReceive) return { matched: false }

    const closeT = new Date(expectedClose).getTime()
    const receiveT = new Date(expectedReceive).getTime()
    if (Number.isNaN(closeT) || Number.isNaN(receiveT)) return { matched: false }

    // 间隔天数（签收 - 签约），向上取整表示自然日跨度
    const diffDays = Math.ceil((receiveT - closeT) / (24 * 60 * 60 * 1000))

    const minDays = Number(params.minDays) || 20 // 至少间隔天数
    const sameDayMaxDays = Number(params.sameDayMaxDays) || 3 // 同日/≤3 天阈值

    let issue = ''
    if (diffDays <= sameDayMaxDays) {
      issue = `签约日期与签收日期间隔仅 ${diffDays} 天（≤${sameDayMaxDays} 天），需调整为非同月同日`
    } else if (diffDays < minDays) {
      issue = `签约日期与签收日期间隔 ${diffDays} 天（要求 ≥${minDays} 天），疑似异常填写`
    }

    if (issue) {
      return {
        matched: true,
        reason: `商机"${opportunity.name}"${issue}（预计签约 ${expectedClose}、预计签收 ${expectedReceive}）`,
        priority: rule.level,
        dueDate: dayjs().add(2, 'day').format('YYYY-MM-DD'),
      }
    }
    return { matched: false }
  }

  // ========== 新增风险类型 ==========

  // 8. 预计签约/签收时间早于当前时间
  if (type === 'expected_date_passed') {
    const todayStr = dayjs().format('YYYY-MM-DD')
    const issues = []
    if (opportunity.expectedSignDate && opportunity.expectedSignDate < todayStr) {
      issues.push(`预计签约时间 ${opportunity.expectedSignDate} 已早于当前日期`)
    }
    if (opportunity.expectedReceiveDate && opportunity.expectedReceiveDate < todayStr) {
      issues.push(`预计签收时间 ${opportunity.expectedReceiveDate} 已早于当前日期`)
    }
    if (issues.length > 0) {
      return {
        matched: true,
        reason: `商机"${opportunity.name}"${issues.join('；')}`,
        priority: rule.level,
        dueDate: dayjs().add(1, 'day').format('YYYY-MM-DD'),
      }
    }
    return { matched: false }
  }

  // 9. 预计签约与签收日期间隔过短（≤3天）
  if (type === 'sign_receive_interval_short') {
    const expectedClose = opportunity.expectedCloseDate
    const expectedReceive = opportunity.expectedReceiveDate
    if (!expectedClose || !expectedReceive) return { matched: false }

    const closeT = new Date(expectedClose).getTime()
    const receiveT = new Date(expectedReceive).getTime()
    if (Number.isNaN(closeT) || Number.isNaN(receiveT)) return { matched: false }

    const diffDays = Math.abs(Math.ceil((receiveT - closeT) / (24 * 60 * 60 * 1000)))
    const maxDays = Number(params.maxDays) || 3

    if (diffDays <= maxDays) {
      return {
        matched: true,
        reason: `商机"${opportunity.name}"预计签约(${expectedClose})与签收(${expectedReceive})间隔仅 ${diffDays} 天（要求超过 ${maxDays} 天）`,
        priority: rule.level,
        dueDate: dayjs().add(2, 'day').format('YYYY-MM-DD'),
      }
    }
    return { matched: false }
  }

  // 10. 商机金额超过阈值
  if (type === 'amount_large') {
    const minAmount = Number(params.minAmount) || 5000000
    const amount = Number(opportunity.predictedAmount) || 0
    if (amount >= minAmount) {
      const amountWan = (amount / 10000).toFixed(0)
      const thresholdWan = (minAmount / 10000).toFixed(0)
      return {
        matched: true,
        reason: `商机"${opportunity.name}"金额 ${amountWan} 万元（≥${thresholdWan}万），需重点关注`,
        priority: rule.level,
        dueDate: dayjs().add(3, 'day').format('YYYY-MM-DD'),
      }
    }
    return { matched: false }
  }

  // 11. 商机阶段过低且建立时间过长
  if (type === 'stage_low_old') {
    const stageNum = getStageNumber(opportunity.stage)
    const maxStage = Number(params.maxStage) || 4
    const creationDays = Number(params.creationDays) || 150

    if (stageNum < maxStage && stageNum > 0) {
      const createDate = opportunity.createDate || opportunity.createdAt
      const createDays = daysBetween(createDate)
      if (createDays > creationDays) {
        return {
          matched: true,
          reason: `商机"${opportunity.name}"当前阶段"${opportunity.stage}"（<${maxStage}阶段）且建立已 ${createDays} 天（>${creationDays}天），推进异常缓慢`,
          priority: rule.level,
          dueDate: dayjs().add(2, 'day').format('YYYY-MM-DD'),
        }
      }
      return { matched: false }
    }
    return { matched: false }
  }

  // 12. 客户预算未批复且阶段偏高
  if (type === 'budget_not_approved') {
    const stageNum = getStageNumber(opportunity.stage)
    const minStage = Number(params.minStage) || 4
    const budget = String(opportunity.budgetApproved || '').trim()

    if (budget === '否' && stageNum >= minStage) {
      return {
        matched: true,
        reason: `商机"${opportunity.name}"客户预算未批复，但已处于"${opportunity.stage}"（≥${minStage}阶段），存在预算风险`,
        priority: rule.level,
        dueDate: dayjs().add(2, 'day').format('YYYY-MM-DD'),
      }
    }
    return { matched: false }
  }

  // 13. 商机金额≤0元
  if (type === 'amount_zero') {
    const amount = parseFloat(opportunity.predictedAmount) || 0
    if (amount <= 0) {
      return {
        matched: true,
        reason: `商机金额为${amount}元，小于等于0元`,
        priority: rule.level,
        dueDate: dayjs().add(3, 'day').format('YYYY-MM-DD'),
      }
    }
    return { matched: false }
  }

  // 14. 毛利金额≤0元
  if (type === 'profit_zero') {
    const profit = parseFloat(opportunity.profit) || 0
    if (profit <= 0) {
      return {
        matched: true,
        reason: `毛利金额为${profit}元，小于等于0元`,
        priority: rule.level,
        dueDate: dayjs().add(3, 'day').format('YYYY-MM-DD'),
      }
    }
    return { matched: false }
  }

  // 15. 预估毛利≤15%（税前预估毛利率 = profit / predictedAmount * 100）
  if (type === 'gross_margin_rate_low') {
    const amount = parseFloat(opportunity.predictedAmount) || 0
    const profit = parseFloat(opportunity.profit) || 0
    const rate = amount > 0 ? parseFloat((profit / amount * 100).toFixed(1)) : null
    if (rate !== null && rate <= 15) {
      return {
        matched: true,
        reason: `税前预估毛利率为${rate}%（金额=${amount}元，毛利=${profit}元），低于等于15%`,
        priority: rule.level,
        dueDate: dayjs().add(3, 'day').format('YYYY-MM-DD'),
      }
    }
    return { matched: false }
  }

  // 16. 预估毛利≥60%（税前预估毛利率 = profit / predictedAmount * 100）
  if (type === 'gross_margin_rate_high') {
    const amount = parseFloat(opportunity.predictedAmount) || 0
    const profit = parseFloat(opportunity.profit) || 0
    const rate = amount > 0 ? parseFloat((profit / amount * 100).toFixed(1)) : null
    if (rate !== null && rate >= 60) {
      return {
        matched: true,
        reason: `税前预估毛利率为${rate}%（金额=${amount}元，毛利=${profit}元），高于等于60%`,
        priority: rule.level,
        dueDate: dayjs().add(3, 'day').format('YYYY-MM-DD'),
      }
    }
    return { matched: false }
  }

  // 未知类型17. 项目总毛利≤项目税后总毛利
  if (type === 'project_profit_le_profit') {
    const projectTotalProfit = parseFloat(opportunity.projectTotalProfit) || 0
    const profit = parseFloat(opportunity.profit) || 0
    if (projectTotalProfit <= profit) {
      return {
        matched: true,
        reason: `预估项目总毛利为${projectTotalProfit}元，小于等于项目税后总毛利${profit}元`,
        priority: rule.level,
        dueDate: dayjs().add(3, 'day').format('YYYY-MM-DD'),
      }
    }
    return { matched: false }
  }

  return { matched: false }
}

// 已存在的（opportunity_id, content）待办，用于去重
// 去重维度：关联商机 + 待办内容；不限状态（pending/in_progress/completed/cancelled 均视为已存在）
// 已存在的记录不会被重复插入，也不会被修改状态，保留原数据里的状态
// 限定 source='risk'，避免误伤人工录入的待办
async function findExistingTodoMap(opportunityIds) {
  if (!opportunityIds.length) return new Map()
  const oppPlaceholders = opportunityIds.map(() => '?').join(',')
  const [rows] = await pool.query(
    `SELECT id, opportunity_id AS opportunityId, content
     FROM todos
     WHERE source = 'risk'
       AND opportunity_id IN (${oppPlaceholders})`,
    opportunityIds
  )
  const map = new Map()
  for (const t of rows) {
    map.set(`${t.opportunityId}__${t.content}`, t.id)
  }
  return map
}

// 核心：执行一次扫描，返回 { scanned, matched, created, details }
async function runRiskScan({ triggerType = 'cron', operatorId = null, weekNumber = null } = {}) {
  // 1. 取出启用的风险规则
  const [rules] = await pool.query('SELECT * FROM risk_rules WHERE enabled = 1 ORDER BY id ASC')

  // 2. 取出所有 type=key 的商机
  const opportunities = await Opportunity.findAll({
    where: { type: 'key', status: 1 },
  })

  if (rules.length === 0 || opportunities.length === 0) {
    await pool.query(
      `INSERT INTO risk_scan_logs
        (scan_date, scanned_count, matched_count, created_todo_count, details, trigger_type, operator_id)
       VALUES (NOW(), ?, 0, 0, ?, ?, ?)`,
      [
        opportunities.length,
        JSON.stringify({ rules: rules.length, opportunities: opportunities.length, items: [] }),
        triggerType,
        operatorId,
      ]
    )
    return { scanned: opportunities.length, matched: 0, created: 0, rules: rules.length, details: [] }
  }

  const oppIds = opportunities.map(o => o.id)
  // 去重维度：关联商机 + 待办内容；不限状态，已存在的（含 completed/cancelled）均不再重复生成
  const existingMap = await findExistingTodoMap(oppIds)

  const details = []
  const todoRows = []

  for (const opp of opportunities) {
    const oppData = opp.toJSON()
    for (const rule of rules) {
      const res = evaluateRiskRule(oppData, rule)
      if (!res.matched) continue

      // 去重 key：关联商机 + 待办内容（与写入 todos.content 的格式保持一致）
      const todoContent = `[风险上报] ${res.reason}`
      const key = `${oppData.id}__${todoContent}`
      const existed = existingMap.has(key)

      details.push({
        opportunityId: oppData.id,
        opportunityName: oppData.name,
        ruleId: rule.id,
        ruleName: rule.name,
        level: rule.level,
        reason: res.reason,
        dueDate: res.dueDate,
        priority: res.priority,
        isNew: !existed,
        todoId: null,
      })

      // 已存在（不论原状态如何）则跳过，不插入新记录，也不更新原记录的 status，保留之前数据里的状态
      if (existed) continue

      // 准备写入 todo
      const assigneeUserId = await resolveAssigneeUserId(oppData.ownerId)
      const todoId = uuidv4()
      details[details.length - 1].todoId = todoId
      todoRows.push({
        id: todoId,
        content: todoContent,
        due_date: res.dueDate,
        // assigneeId 字段约定存责任人姓名（与 todo.js 一致），方便模糊查询
        assignee_id: oppData.ownerId || null,
        assignee_user_id: assigneeUserId,
        status: 'pending',
        priority: res.priority || 'medium',
        opportunity_id: oppData.id,
        type: 'risk',
        risk_level: rule.level,
        rule_id: rule.id,
        rule_name: rule.name,
        source: 'risk',
        week_number: weekNumber,
        remark: res.reason,
        created_by: operatorId || null,
      })
    }
  }

  // 3. 批量插入去重后的 todo
  if (todoRows.length > 0) {
    // 一次最多 100 条一批，避免 SQL 过长
    const batchSize = 100
    for (let i = 0; i < todoRows.length; i += batchSize) {
      const batch = todoRows.slice(i, i + batchSize)
      const placeholders = batch.map(() => '(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').join(',')
      const params = []
      for (const t of batch) {
        params.push(
          t.id,
          t.content,
          t.due_date,
          t.assignee_id,
          t.assignee_user_id,
          t.status,
          t.priority,
          t.opportunity_id,
          t.type,
          t.risk_level,
          t.rule_id,
          t.rule_name,
          t.source,
          t.week_number,
          t.remark,
          t.created_by,
          new Date()
        )
      }
      await pool.query(
        `INSERT INTO todos
          (id, content, due_date, assignee_id, assignee_user_id, status, priority,
           opportunity_id, type, risk_level, rule_id, rule_name, source,
           week_number, remark, created_by, created_at)
         VALUES ${placeholders}`,
        params
      )
    }
  }

  // 3.5 回写 risk_reason 到 opportunities 表
  // 先清空所有被扫描商机的旧异常原因
  if (oppIds.length > 0) {
    const oppPlaceholders = oppIds.map(() => '?').join(',')
    await pool.query(
      `UPDATE opportunities SET risk_reason = NULL WHERE id IN (${oppPlaceholders})`,
      oppIds
    )
  }
  // 按商机聚合所有命中的异常原因
  const oppReasons = {}
  for (const d of details) {
    if (!oppReasons[d.opportunityId]) oppReasons[d.opportunityId] = []
    // 提取简洁原因（去掉"商机"XXX""前缀）
    const shortReason = d.reason.replace(/^商机"[^"]*"/, '').trim()
    oppReasons[d.opportunityId].push(shortReason)
  }
  // 批量更新有异常的商机
  for (const [oppId, reasons] of Object.entries(oppReasons)) {
    await pool.query(
      `UPDATE opportunities SET risk_reason = ? WHERE id = ?`,
      [reasons.join('；'), oppId]
    )
  }

  // 4. 写扫描日志
  const [logResult] = await pool.query(
    `INSERT INTO risk_scan_logs
      (scan_date, scanned_count, matched_count, created_todo_count, details, trigger_type, operator_id)
     VALUES (NOW(), ?, ?, ?, ?, ?, ?)`,
    [
      opportunities.length,
      details.length,
      todoRows.length,
      JSON.stringify({ rules: rules.length, created: todoRows.length, details: details.slice(0, 200) }),
      triggerType,
      operatorId,
    ]
  )

  return {
    scanned: opportunities.length,
    matched: details.length,
    created: todoRows.length,
    rules: rules.length,
    logId: logResult.insertId,
    details,
  }
}

// ========== 路由 ==========

// 手动触发一次扫描（管理员）
router.post('/scan', requireEditPermission, async (req, res) => {
  try {
    if (req.user?.role !== 'admin') {
      return res.status(403).json({ code: 403, message: '需要管理员权限' })
    }
    const result = await runRiskScan({
      triggerType: 'manual',
      operatorId: req.user?.userId,
      operatorName: req.user?.name,
    })
    await logOperation(
      req.user?.userId,
      req.user?.name,
      'create',
      'risk_scan',
      null,
      `手动风险扫描：扫描${result.scanned}条，命中${result.matched}条，新增待办${result.created}条`,
      JSON.stringify({ logId: result.logId }),
      req.ip
    )
    res.json({ code: 0, message: '扫描完成', data: result })
  } catch (error) {
    console.error('Manual risk scan error:', error)
    res.status(500).json({ code: 500, message: '风险扫描失败: ' + error.message })
  }
})

// 扫描日志
router.get('/scan-logs', async (req, res) => {
  try {
    const { page = 1, pageSize = 20 } = req.query
    const offset = (parseInt(page) - 1) * parseInt(pageSize)
    const [rows] = await pool.query(
      `SELECT id, scan_date AS scanDate, scanned_count AS scannedCount,
              matched_count AS matchedCount, created_todo_count AS createdTodoCount,
              trigger_type AS triggerType, operator_id AS operatorId, created_at AS createdAt
       FROM risk_scan_logs
       ORDER BY scan_date DESC
       LIMIT ? OFFSET ?`,
      [parseInt(pageSize), offset]
    )
    const [countRows] = await pool.query('SELECT COUNT(*) AS total FROM risk_scan_logs')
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
    console.error('List scan logs error:', error)
    res.status(500).json({ code: 500, message: '获取扫描日志失败' })
  }
})

// 扫描日志详情
router.get('/scan-logs/:id', async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT id, scan_date AS scanDate, scanned_count AS scannedCount,
              matched_count AS matchedCount, created_todo_count AS createdTodoCount,
              details, trigger_type AS triggerType, operator_id AS operatorId
       FROM risk_scan_logs WHERE id = ?`,
      [req.params.id]
    )
    if (rows.length === 0) {
      return res.status(404).json({ code: 404, message: '日志不存在' })
    }
    res.json({ code: 0, message: 'success', data: rows[0] })
  } catch (error) {
    console.error('Get scan log detail error:', error)
    res.status(500).json({ code: 500, message: '获取扫描日志详情失败' })
  }
})

// 查询当前命中的风险（即"由风险规则产生的、当前未关闭的待办"的归并）
router.get('/active', async (req, res) => {
  try {
    const { page = 1, pageSize = 50, level, ruleId, opportunityId } = req.query
    const conditions = ["source = 'risk'", "status NOT IN ('completed','cancelled')"]
    const params = []
    if (level) {
      conditions.push('risk_level = ?')
      params.push(String(level))
    }
    if (ruleId) {
      conditions.push('rule_id = ?')
      params.push(parseInt(String(ruleId)))
    }
    if (opportunityId) {
      conditions.push('opportunity_id = ?')
      params.push(String(opportunityId))
    }
    const offset = (parseInt(String(page)) - 1) * parseInt(String(pageSize))
    const whereSql = `WHERE ${conditions.join(' AND ')}`
    const [rows] = await pool.query(
      `SELECT id, content, due_date AS dueDate, assignee_id AS assigneeId, status, priority,
              opportunity_id AS opportunityId, risk_level AS riskLevel, rule_id AS ruleId,
              rule_name AS ruleName, source, week_number AS weekNumber, remark,
              created_at AS createdAt, completed_at AS completedAt
       FROM todos
       ${whereSql}
       ORDER BY created_at DESC
       LIMIT ? OFFSET ?`,
      [...params, parseInt(String(pageSize)), offset]
    )
    const [countRows] = await pool.query(`SELECT COUNT(*) AS total FROM todos ${whereSql}`, params)
    res.json({
      code: 0,
      message: 'success',
      data: {
        list: rows,
        total: countRows[0]?.total || 0,
        page: parseInt(String(page)),
        pageSize: parseInt(String(pageSize)),
      },
    })
  } catch (error) {
    console.error('List active risks error:', error)
    res.status(500).json({ code: 500, message: '获取活跃风险失败' })
  }
})

// ========== 统计接口（用于风险规则页顶部图表） ==========

// 按风险等级聚合（高/中/低风险各多少条规则；命中的待办数；最近 30 天扫描次数）
router.get('/stats/level', async (req, res) => {
  try {
    // 1. 规则等级分布
    const [levelRows] = await pool.query(
      `SELECT level, COUNT(*) AS ruleCount
       FROM risk_rules
       WHERE enabled = 1
       GROUP BY level`
    )
    const byLevel = { high: 0, medium: 0, low: 0 }
    for (const r of levelRows) {
      byLevel[r.level] = Number(r.ruleCount) || 0
    }

    // 2. 当前未关闭的风险待办按等级聚合（todos.source='risk'）
    const [todoLevelRows] = await pool.query(
      `SELECT risk_level AS level, COUNT(*) AS todoCount
       FROM todos
       WHERE source = 'risk' AND status NOT IN ('completed','cancelled')
       GROUP BY risk_level`
    )
    const todosByLevel = { high: 0, medium: 0, low: 0, none: 0 }
    for (const r of todoLevelRows) {
      const k = r.level || 'none'
      todosByLevel[k] = Number(r.todoCount) || 0
    }

    // 3. 最近 30 天扫描次数与命中
    const [scanAgg] = await pool.query(
      `SELECT COUNT(*) AS scanCount,
              IFNULL(SUM(matched_count),0) AS matchedTotal,
              IFNULL(SUM(created_todo_count),0) AS createdTotal
       FROM risk_scan_logs
       WHERE scan_date >= DATE_SUB(NOW(), INTERVAL 30 DAY)`
    )

    res.json({
      code: 0,
      message: 'success',
      data: {
        rulesByLevel: byLevel,
        activeTodosByLevel: todosByLevel,
        last30Days: {
          scanCount: Number(scanAgg[0]?.scanCount) || 0,
          matchedTotal: Number(scanAgg[0]?.matchedTotal) || 0,
          createdTotal: Number(scanAgg[0]?.createdTotal) || 0,
        },
      },
    })
  } catch (error) {
    console.error('Stats by level error:', error)
    res.status(500).json({ code: 500, message: '获取风险等级统计失败' })
  }
})

// 按风险类型聚合（每个 type 命中的次数 + 触发的待办数）
// 命中次数从 risk_scan_logs.details.details JSON 聚合
router.get('/stats/type', async (req, res) => {
  try {
    // 1. 规则数（按 type）
    const [ruleTypeRows] = await pool.query(
      `SELECT type, COUNT(*) AS ruleCount
       FROM risk_rules
       WHERE enabled = 1
       GROUP BY type`
    )
    const rulesByType = {}
    for (const r of ruleTypeRows) {
      rulesByType[r.type] = Number(r.ruleCount) || 0
    }

    // 2. 命中的 detail（按 ruleId 聚合），从最近 30 天的 details.details 解析
    //    details 字段为 JSON 形如 { rules: 6, created: 0, details: [{ruleId, level, ...}, ...] }
    const [scanRows] = await pool.query(
      `SELECT details
       FROM risk_scan_logs
       WHERE scan_date >= DATE_SUB(NOW(), INTERVAL 30 DAY)
         AND details IS NOT NULL`
    )
    const matchedByType = {} // 每个 type 命中次数
    const createdTodoByType = {} // 每个 type 生成的待办数（按 (opportunityId, ruleId) 去重后）
    // 用于去重：每条 (opportunityId+ruleId) 只算一次
    const seen = new Set()

    for (const row of scanRows) {
      let payload
      try {
        payload = typeof row.details === 'string' ? JSON.parse(row.details) : row.details
      } catch {
        continue
      }
      const items = (payload && payload.details) || []
      for (const it of items) {
        // 命中次数直接累加
        const matchedKey = String(it.ruleId ?? 'unknown')
        matchedByType[matchedKey] = (matchedByType[matchedKey] || 0) + 1
        // 生成待办数按 (oppId, ruleId) 去重
        if (it.isNew) {
          const dedupKey = `${it.opportunityId}__${it.ruleId}`
          if (!seen.has(dedupKey)) {
            seen.add(dedupKey)
            createdTodoByType[matchedKey] = (createdTodoByType[matchedKey] || 0) + 1
          }
        }
      }
    }

    // 合并：返回 [{ type, typeLabel, ruleCount, matchedCount, createdCount }]
    // 还需要把 ruleId 映射回 type：用 risk_rules 表
    const [ruleMapRows] = await pool.query(`SELECT id, type, name FROM risk_rules`)
    const ruleMap = {}
    for (const r of ruleMapRows) ruleMap[r.id] = r

    const byRuleId = {}
    for (const id of Object.keys(matchedByType)) {
      const rule = ruleMap[Number(id)] || ruleMap[id]
      const t = rule ? rule.type : 'unknown'
      if (!byRuleId[t]) {
        byRuleId[t] = {
          type: t,
          typeLabel: riskTypeLabel(t),
          ruleCount: rulesByType[t] || 0,
          matchedCount: 0,
          createdCount: 0,
        }
      }
      byRuleId[t].matchedCount += matchedByType[id] || 0
      byRuleId[t].createdCount += createdTodoByType[id] || 0
    }
    // 补全：仅有 ruleCount 但 0 命中的
    for (const t of Object.keys(rulesByType)) {
      if (!byRuleId[t])
        byRuleId[t] = {
          type: t,
          typeLabel: riskTypeLabel(t),
          ruleCount: rulesByType[t],
          matchedCount: 0,
          createdCount: 0,
        }
    }

    const list = Object.values(byRuleId).sort((a, b) => b.matchedCount - a.matchedCount)

    res.json({
      code: 0,
      message: 'success',
      data: { list },
    })
  } catch (error) {
    console.error('Stats by type error:', error)
    res.status(500).json({ code: 500, message: '获取风险类型统计失败' })
  }
})

// 把 risk type 翻译成中文 label（数据源来自 @project/shared）
function riskTypeLabel(t) {
  return RISK_TYPE_LABEL[t] || t
}

// 扫描趋势：近 N 天每天的扫描次数/命中总数/生成待办总数
router.get('/stats/trend', async (req, res) => {
  try {
    const days = Math.max(1, Math.min(90, parseInt(String(req.query.days || '30'))))
    const [rows] = await pool.query(
      `SELECT DATE(scan_date) AS date,
              COUNT(*) AS scanCount,
              IFNULL(SUM(matched_count),0) AS matchedCount,
              IFNULL(SUM(created_todo_count),0) AS createdCount
       FROM risk_scan_logs
       WHERE scan_date >= DATE_SUB(CURDATE(), INTERVAL ? DAY)
       GROUP BY DATE(scan_date)
       ORDER BY DATE(scan_date) ASC`,
      [days]
    )

    // 把缺日期补 0，让前端折线图连续
    const today = new Date()
    const trend = []
    const rowMap = {}
    for (const r of rows) {
      const d = r.date instanceof Date ? r.date.toISOString().slice(0, 10) : String(r.date).slice(0, 10)
      rowMap[d] = {
        date: d,
        scanCount: Number(r.scanCount) || 0,
        matchedCount: Number(r.matchedCount) || 0,
        createdCount: Number(r.createdCount) || 0,
      }
    }
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(today)
      d.setDate(today.getDate() - i)
      const key = d.toISOString().slice(0, 10)
      trend.push(rowMap[key] || { date: key, scanCount: 0, matchedCount: 0, createdCount: 0 })
    }

    res.json({ code: 0, message: 'success', data: { trend, days } })
  } catch (error) {
    console.error('Stats trend error:', error)
    res.status(500).json({ code: 500, message: '获取扫描趋势失败' })
  }
})

export default router
export { runRiskScan }
