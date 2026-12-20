import express from 'express'
import { v4 as uuidv4 } from 'uuid'
import { Todo, TodoFollowup, User, Opportunity, KeyTodo } from '../models/index.js'
import { authMiddleware, requireEditPermission } from '../middlewares/auth.js'
import { sequelize } from '../config/database.js'
import { Op } from 'sequelize'
import dayjs from 'dayjs'
import ExcelJS from 'exceljs'

// 风险类型中文标签映射（与前端 RiskRulesPage 的 W 对象一致，key 对应 risk_rules.type）
const RISK_TYPE_LABEL_MAP = {
  no_followup: '未跟进超 45 天',
  level_high: 'S/A 级停滞',
  stage_stagnant: '阶段停滞',
  due_date_passed: '签约日已过',
  amount_missing: '关键字段缺失',
  project_risk: '中高风险未更新',
  sign_receive_date_anomaly: '签约签收间隔异常',
  expected_date_passed: '预计时间已过',
  sign_receive_interval_short: '签约签收间隔≤3天',
  amount_large: '商机金额≥500万',
  stage_low_old: '阶段低且建立超150天',
  budget_not_approved: '预算未批复且阶段高',
  amount_zero: '商机金额≤0元',
  profit_zero: '毛利金额≤0元',
  gross_margin_rate_low: '预估毛利≤15%',
  gross_margin_rate_high: '预估毛利≥60%',
  project_profit_le_profit: '项目总毛利≤项目税后总毛利',
}

const router = express.Router()

// 共享筛选函数：构建 Todo 查询的 where 条件（列表和导出共用）
async function buildTodoWhereClause(query, user) {
  const { status, priority, assigneeId, opportunityId, type, opportunityName, oppName, riskType, region, province, ownerName, presalesOwner } = query
  const searchName = oppName || opportunityName  // 兼容前端传 oppName 和 opportunityName
  const where = {}
  const isAdmin = user.role === 'admin'

  // 异常数据清洗模块仅展示风险自动数据
  where.type = 'risk'

  // 非管理员只能看到自己创建的（创建人匹配）或分配给自己的（责任人匹配）的待办
  if (!isAdmin) {
    const permissionOr = [
      { createdBy: user.userId }, // 创建人ID匹配
      { assigneeId: user.name }, // 责任人姓名匹配（assigneeId存的是姓名）
    ]
    // 避免覆盖 scope filter 已设置的 Op.or，用 Op.and 组合两个条件
    if (where[Op.or]) {
      where[Op.and] = [
        { [Op.or]: where[Op.or] },
        { [Op.or]: permissionOr },
      ]
      delete where[Op.or]
    } else {
      where[Op.or] = permissionOr
    }
  }

  if (status) where.status = status
  if (priority) where.priority = priority
  if (assigneeId) where.assigneeId = assigneeId
  if (opportunityId) where.opportunityId = opportunityId
  if (searchName) where['$opportunity.name$'] = { [Op.like]: `%${searchName}%` }

  // 大区筛选（搜索输入，模糊匹配）
  if (region) where['$opportunity.region$'] = { [Op.like]: `%${region}%` }
  // 省份筛选（搜索输入，模糊匹配）
  if (province) where['$opportunity.province$'] = { [Op.like]: `%${province}%` }
  // 销售筛选（搜索输入，模糊匹配）
  if (ownerName) where['$opportunity.owner_name$'] = { [Op.like]: `%${ownerName}%` }
  // 主责售前筛选（精确匹配关联商机表）
  if (presalesOwner) where['$opportunity.presales_owner$'] = presalesOwner

  // 风险类型筛选：通过 ruleId 关联 risk_rules 表，筛选 type 匹配的记录
  if (riskType) {
    const [matchingRules] = await sequelize.query(
      'SELECT id FROM risk_rules WHERE type = :riskType',
      { replacements: { riskType } }
    )
    const matchingRuleIds = matchingRules.map(r => r.id)
    if (matchingRuleIds.length > 0) {
      where.ruleId = { [Op.in]: matchingRuleIds }
    } else {
      where.ruleId = -1 // 没有匹配的规则，返回空结果
    }
  }

  return where
}

// 获取当前用户的待办列表（重点商机待办 - 重点商机关联 + 全部可看）
router.get('/', authMiddleware, async (req, res) => {
  try {
    const { page = 1, pageSize = 50 } = req.query
    const where = await buildTodoWhereClause(req.query, req.user)

    const offset = (parseInt(page) - 1) * parseInt(pageSize)
    const { count, rows } = await Todo.findAndCountAll({
      where,
      include: [
        { model: User, as: 'creator', attributes: ['id', 'name', 'avatar'] },
        { model: Opportunity, as: 'opportunity', attributes: ['id', 'name', 'type', 'region', 'province', 'ownerName', 'presalesOwner'] },
      ],
      order: [
        ['priority', 'DESC'], // 紧急 > 高 > 中 > 低
        ['dueDate', 'ASC'], // 截止日期早的在前
        ['createdAt', 'DESC'], // 新创建的在前
      ],
      limit: parseInt(pageSize),
      offset,
    })

    // 添加逾期标记 + 跟进次数
    const today = new Date().toISOString().split('T')[0]
    const todoIds = rows.map(t => t.id)
    const followupCounts = todoIds.length > 0
      ? await TodoFollowup.findAll({
          attributes: ['todoId', [sequelize.fn('COUNT', sequelize.col('id')), 'count']],
          where: { todoId: { [Op.in]: todoIds } },
          group: ['todoId'],
          raw: true,
        })
      : []
    const countMap = new Map(followupCounts.map(f => [f.todoId, Number(f.count)]))

    // 查询风险类型（通过 ruleId 关联 risk_rules 表获取 type，再转为中文标签）
    const ruleIds = [...new Set(rows.map(t => t.ruleId).filter(Boolean))]
    let riskTypeMap = new Map()
    if (ruleIds.length > 0) {
      const [ruleRows] = await sequelize.query(
        'SELECT id, type FROM risk_rules WHERE id IN (:ruleIds)',
        { replacements: { ruleIds } }
      )
      riskTypeMap = new Map(ruleRows.map(r => [r.id, { type: r.type, label: RISK_TYPE_LABEL_MAP[r.type] || r.type || '' }]))
    }

    const listWithOverdue = rows.map(todo => {
      const todoData = todo.toJSON()
      todoData.isOverdue =
        todo.dueDate && todo.status !== 'completed' && todo.status !== 'cancelled' && todo.dueDate < today
      todoData.followupCount = countMap.get(todo.id) || 0
      const rtInfo = todo.ruleId ? (riskTypeMap.get(todo.ruleId) || {}) : {}
      todoData.riskType = rtInfo.type || ''
      todoData.riskTypeLabel = rtInfo.label || ''
      return todoData
    })

    res.json({
      code: 0,
      message: 'success',
      data: {
        list: listWithOverdue,
        total: count,
        page: parseInt(page),
        pageSize: parseInt(pageSize),
      },
    })
  } catch (error) {
    console.error('获取待办列表失败:', error)
    res.status(500).json({ code: 500, message: '获取待办列表失败' })
  }
})

// 获取待办统计
router.get('/statistics', authMiddleware, async (req, res) => {
  try {
    const { oppName, opportunityName } = req.query
    const searchName = oppName || opportunityName
    const isAdmin = req.user.role === 'admin'

    // 构建查询条件（确保权限过滤）
    const conditions = [{ type: 'risk' }]

    // 非管理员只能看自己相关待办
    if (!isAdmin) {
      conditions.push({
        [Op.or]: [{ createdBy: req.user.userId }, { assigneeId: req.user.name }],
      })
    }

    // 商机名称搜索：先查出匹配的商机ID，避免 $association.field$ 与 GROUP BY 冲突
    if (searchName) {
      const matchedOpps = await Opportunity.findAll({
        where: { name: { [Op.like]: `%${searchName}%` } },
        attributes: ['id'],
        raw: true,
      })
      const oppIds = matchedOpps.map(o => o.id)
      if (oppIds.length > 0) {
        conditions.push({ opportunityId: { [Op.in]: oppIds } })
      } else {
        // 没有匹配的商机，返回空统计
        return res.json({
          code: 0, message: 'success',
          data: { total: 0, pending: 0, inProgress: 0, completed: 0, cancelled: 0, overdue: 0, todayDue: 0, byType: { risk: 0, followup: 0, other: 0 }, byRiskLevel: { high: 0, medium: 0, low: 0 } },
        })
      }
    }

    const where = conditions.length === 0
      ? {}
      : conditions.length === 1
        ? conditions[0]
        : { [Op.and]: conditions }

    const today = new Date().toISOString().split('T')[0]

    // 按状态统计
    const statusStats = await Todo.findAll({
      where,
      attributes: ['status', [sequelize.fn('COUNT', sequelize.col('id')), 'count']],
      group: ['status'],
      raw: true,
    })

    // 按类型统计
    const typeStats = await Todo.findAll({
      where: { ...where, status: { [Op.ne]: 'completed' } },
      attributes: ['type', [sequelize.fn('COUNT', sequelize.col('id')), 'count']],
      group: ['type'],
      raw: true,
    })

    // 按风险等级统计
    const riskStats = await Todo.findAll({
      where: { ...where, type: 'risk', status: { [Op.ne]: 'completed' } },
      attributes: ['riskLevel', [sequelize.fn('COUNT', sequelize.col('id')), 'count']],
      group: ['riskLevel'],
      raw: true,
    })

    // 逾期统计
    const overdueCount = await Todo.count({
      where: {
        ...where,
        dueDate: { [Op.lt]: today },
        status: { [Op.notIn]: ['completed', 'cancelled'] },
      },
    })

    // 今日到期统计
    const todayDueCount = await Todo.count({
      where: {
        ...where,
        dueDate: today,
        status: { [Op.notIn]: ['completed', 'cancelled'] },
      },
    })

    const stats = {
      total: 0,
      pending: 0,
      inProgress: 0,
      completed: 0,
      cancelled: 0,
      overdue: overdueCount,
      todayDue: todayDueCount,
      byType: { risk: 0, followup: 0, other: 0 },
      byRiskLevel: { high: 0, medium: 0, low: 0 },
    }

    statusStats.forEach(s => {
      const count = Number(s.count) || 0
      stats.total += count
      if (s.status === 'pending') stats.pending = count
      else if (s.status === 'in_progress') stats.inProgress = count
      else if (s.status === 'completed') stats.completed = count
      else if (s.status === 'cancelled') stats.cancelled = count
    })

    typeStats.forEach(s => {
      const count = Number(s.count) || 0
      if (s.type === 'risk') stats.byType.risk = count
      else if (s.type === 'followup') stats.byType.followup = count
      else if (s.type === 'other') stats.byType.other = count
    })

    riskStats.forEach(s => {
      const count = Number(s.count) || 0
      if (s.riskLevel === 'high') stats.byRiskLevel.high = count
      else if (s.riskLevel === 'medium') stats.byRiskLevel.medium = count
      else if (s.riskLevel === 'low') stats.byRiskLevel.low = count
    })

    res.json({ code: 0, message: 'success', data: stats })
  } catch (error) {
    console.error('获取待办统计失败:', error)
    res.status(500).json({ code: 500, message: '获取待办统计失败' })
  }
})

// 创建待办
router.post('/', authMiddleware, requireEditPermission, async (req, res) => {
  try {
    const { content, dueDate, assigneeId, priority, opportunityId, remark, type = 'other', riskLevel } = req.body

    if (!content) {
      return res.status(400).json({ code: 400, message: '请填写待办事项内容' })
    }

    const todoId = uuidv4()
    const todo = await Todo.create({
      id: todoId,
      content,
      dueDate,
      assigneeId,
      priority,
      opportunityId,
      remark,
      type,
      riskLevel,
      createdBy: req.user.userId,
    })

    const fullTodo = await Todo.findByPk(todo.id, {
      include: [
        { model: User, as: 'creator', attributes: ['id', 'name', 'avatar'] },
        { model: Opportunity, as: 'opportunity', attributes: ['id', 'name'] },
      ],
    })

    res.json({ code: 0, message: '创建成功', data: fullTodo })
  } catch (error) {
    console.error('创建待办失败:', error)
    res.status(500).json({ code: 500, message: '创建待办失败: ' + error.message })
  }
})

// 更新待办
router.put('/:id', authMiddleware, requireEditPermission, async (req, res) => {
  try {
    const { id } = req.params
    const { content, dueDate, assigneeId, status, priority, opportunityId, remark, type, riskLevel } = req.body

    const todo = await Todo.findByPk(id)
    if (!todo) {
      return res.status(404).json({ code: 404, message: '待办不存在' })
    }

    // 检查权限：只有创建人、负责人或管理员可以更新
    const isAdmin = req.user.role === 'admin'
    const isCreator = todo.createdBy === req.user.userId
    const isAssignee = todo.assigneeId === req.user.userId || todo.assigneeId === req.user.name

    if (!isAdmin && !isCreator && !isAssignee) {
      return res.status(403).json({ code: 403, message: '没有权限更新此待办' })
    }

    const originalContent = todo.content
    const originalType = todo.type
    const originalOpportunityId = todo.opportunityId

    const updateData = {
      content: content ?? todo.content,
      dueDate: dueDate ?? todo.dueDate,
      assigneeId: assigneeId ?? todo.assigneeId,
      status: status ?? todo.status,
      priority: priority ?? todo.priority,
      opportunityId: opportunityId ?? todo.opportunityId,
      remark: remark ?? todo.remark,
      type: type ?? todo.type,
      riskLevel: riskLevel ?? todo.riskLevel,
    }

    // 如果状态变为已完成，设置完成时间
    if (status === 'completed' && todo.status !== 'completed') {
      updateData.completedAt = new Date()
    }

    await todo.update(updateData)

    // 反向同步到 key_todos 表，确保【重点商机待办】模块数据保持一致
    try {
      await KeyTodo.update(updateData, { where: { id } })
    } catch (syncErr) {
      console.warn('反向同步到 key_todos 失败:', syncErr.message)
    }

    // 反向同步到【重点商机跟进】中对应的"问题待办"跟进记录
    if (originalType === 'followup' && originalOpportunityId) {
      if (updateData.type === 'followup') {
        try {
          await TodoFollowup.update(
            { content: updateData.content },
            { where: { opportunityId: originalOpportunityId, type: 'issue', content: originalContent } }
          )
        } catch (syncErr) {
          console.warn('同步更新跟进记录失败:', syncErr.message)
        }
      } else {
        try {
          await TodoFollowup.destroy({
            where: { opportunityId: originalOpportunityId, type: 'issue', content: originalContent },
          })
        } catch (syncErr) {
          console.warn('同步删除跟进记录失败:', syncErr.message)
        }
      }
    }

    const updatedTodo = await Todo.findByPk(id, {
      include: [
        { model: User, as: 'creator', attributes: ['id', 'name', 'avatar'] },
        { model: Opportunity, as: 'opportunity', attributes: ['id', 'name'] },
      ],
    })

    res.json({ code: 0, message: '更新成功', data: updatedTodo })
  } catch (error) {
    console.error('更新待办失败:', error)
    res.status(500).json({ code: 500, message: '更新待办失败' })
  }
})

// 删除待办
router.delete(
  '/:id([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})',
  authMiddleware,
  requireEditPermission,
  async (req, res) => {
    try {
      const { id } = req.params
      const todo = await Todo.findByPk(id)

      if (!todo) {
        return res.status(404).json({ code: 404, message: '待办不存在' })
      }

      // 只有创建人或管理员可以删除
      const isAdmin = req.user.role === 'admin'
      const isCreator = todo.createdBy === req.user.userId

      if (!isAdmin && !isCreator) {
        return res.status(403).json({ code: 403, message: '没有权限删除此待办' })
      }

      // 同步删除【重点商机跟进】中对应的"问题待办"跟进记录
      if (todo.type === 'followup' && todo.opportunityId) {
        try {
          await TodoFollowup.destroy({
            where: { opportunityId: todo.opportunityId, type: 'issue', content: todo.content },
          })
        } catch (syncErr) {
          console.warn('同步删除跟进记录失败:', syncErr.message)
        }
      }

      // 同步删除 key_todos 表中对应的记录，确保【重点商机待办】模块数据一致
      try {
        await KeyTodo.destroy({ where: { id } })
      } catch (syncErr) {
        console.warn('同步删除 key_todos 失败:', syncErr.message)
      }

      await todo.destroy()

      res.json({ code: 0, message: '删除成功' })
    } catch (error) {
      console.error('删除待办失败:', error)
      res.status(500).json({ code: 500, message: '删除待办失败' })
    }
  }
)

// 批量更新状态
router.put('/batch/status', authMiddleware, requireEditPermission, async (req, res) => {
  try {
    const { ids, status } = req.body

    if (!ids || !Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ code: 400, message: '请提供待办ID列表' })
    }

    const updateData = { status }
    if (status === 'completed') {
      updateData.completedAt = new Date()
    }

    await Todo.update(updateData, {
      where: { id: { [Op.in]: ids } },
    })

    // 批量状态变更同步到 key_todos 表，确保【重点商机待办】模块数据一致
    try {
      await KeyTodo.update(updateData, {
        where: { id: { [Op.in]: ids } },
      })
    } catch (syncErr) {
      console.warn('批量同步状态到 key_todos 失败:', syncErr.message)
    }

    res.json({ code: 0, message: '批量更新成功' })
  } catch (error) {
    console.error('批量更新失败:', error)
    res.status(500).json({ code: 500, message: '批量更新失败' })
  }
})

// 获取所有用户（用于选择责任人）
router.get('/users', authMiddleware, async (req, res) => {
  try {
    const users = await User.findAll({
      where: { status: 1 },
      attributes: ['id', 'name', 'avatar', 'role'],
      order: [['name', 'ASC']],
    })
    res.json({ code: 0, message: 'success', data: users })
  } catch (error) {
    console.error('获取用户列表失败:', error)
    res.status(500).json({ code: 500, message: '获取用户列表失败' })
  }
})

// 获取商机列表（用于关联）
router.get('/opportunities', authMiddleware, async (req, res) => {
  try {
    const opportunities = await Opportunity.findAll({
      where: { status: 1 },
      attributes: ['id', 'name'],
      order: [['createdAt', 'DESC']],
      limit: 100,
    })
    res.json({ code: 0, message: 'success', data: opportunities })
  } catch (error) {
    console.error('获取商机列表失败:', error)
    res.status(500).json({ code: 500, message: '获取商机列表失败' })
  }
})

// ========== 跟进记录接口 ==========

// 获取某条待办的所有跟进记录
router.get('/:id/followups', authMiddleware, async (req, res) => {
  try {
    const { id } = req.params
    const followups = await TodoFollowup.findAll({
      where: { todoId: id },
      include: [
        { model: User, as: 'creator', attributes: ['id', 'name', 'avatar'] },
        { model: Opportunity, as: 'opportunity', attributes: ['id', 'name'] },
      ],
      order: [['followupAt', 'DESC']],
    })
    res.json({ code: 0, message: 'success', data: followups })
  } catch (error) {
    console.error('获取跟进记录失败:', error)
    res.status(500).json({ code: 500, message: '获取跟进记录失败' })
  }
})

// 新增一条跟进记录
router.post('/:id/followups', authMiddleware, requireEditPermission, async (req, res) => {
  try {
    const { id } = req.params
    const { userId, userName } = req.user || {}
    const { type = 'progress', content, progressStatus, nextProgress, nextPlan, followupAt } = req.body || {}

    if (!content || !content.trim()) {
      return res.status(400).json({ code: 400, message: '跟进内容不能为空' })
    }

    // 查询待办以获取 opportunityId
    const todo = await Todo.findByPk(id)
    if (!todo) {
      return res.status(404).json({ code: 404, message: '待办不存在' })
    }

    const followupAtValue = followupAt ? new Date(followupAt) : new Date()
    const weekNumber = getWeekNumber(followupAtValue)

    const followupId = uuidv4()
    const record = await TodoFollowup.create({
      id: followupId,
      todoId: id,
      type,
      content: content.trim(),
      progressStatus: progressStatus || null,
      nextProgress: nextProgress || null,
      nextPlan: nextPlan || null,
      weekNumber,
      followupAt: followupAtValue,
      createdBy: userId || 'system',
      opportunityId: todo.opportunityId || null,
    })

    res.json({ code: 0, message: '跟进记录已添加', data: record })
  } catch (error) {
    console.error('添加跟进记录失败:', error)
    res.status(500).json({ code: 500, message: '添加跟进记录失败: ' + error.message })
  }
})

// 删除一条跟进记录
router.delete('/:todoId/followups/:followupId', authMiddleware, requireEditPermission, async (req, res) => {
  try {
    const { followupId } = req.params
    const deleted = await TodoFollowup.destroy({ where: { id: followupId } })
    if (!deleted) {
      return res.status(404).json({ code: 404, message: '跟进记录不存在' })
    }

    res.json({ code: 0, message: '已删除' })
  } catch (error) {
    console.error('删除跟进记录失败:', error)
    res.status(500).json({ code: 500, message: '删除跟进记录失败' })
  }
})

// 计算周编号 (ISO 周: 2026-W27)
function getWeekNumber(date) {
  const d = new Date(date)
  const target = new Date(d.valueOf())
  const dayNr = (d.getDay() + 6) % 7
  target.setDate(target.getDate() - dayNr + 3)
  const firstThursday = target.valueOf()
  target.setMonth(0, 1)
  if (target.getDay() !== 4) {
    const offset = (4 - target.getDay() + 7) % 7
    target.setDate(target.getDate() + offset)
  }
  const weekNum = 1 + Math.ceil((firstThursday - target) / (7 * 24 * 3600 * 1000))
  return `${d.getFullYear()}-W${String(weekNum).padStart(2, '0')}`
}

// 导出当前筛选条件下的全量待办为 Excel
router.get('/export', authMiddleware, async (req, res) => {
  try {
    // 使用与列表相同的筛选条件（支持 scope/status/priority/assigneeId/opportunityId/type/riskType/oppName 等）
    const where = await buildTodoWhereClause(req.query, req.user)

    const rows = await Todo.findAll({
      where,
      include: [
        { model: User, as: 'creator', attributes: ['name'] },
        { model: User, as: 'assignee', attributes: ['name'] },
        { model: Opportunity, as: 'opportunity', attributes: ['name', 'type', 'region', 'province', 'ownerName', 'presalesOwner'] },
      ],
      order: [['priority', 'DESC'], ['dueDate', 'ASC'], ['createdAt', 'DESC']],
    })

    const PRIORITY_LABELS = { urgent: '紧急', high: '高', medium: '中', low: '低' }
    const STATUS_LABELS = { pending: '待办', in_progress: '进行中', completed: '已完成', cancelled: '已取消' }
    const TYPE_LABELS = { risk: '风险自动', followup: '跟进', other: '其他' }

    const workbook = new ExcelJS.Workbook()
    const sheet = workbook.addWorksheet('重点商机待办')

    sheet.columns = [
      { header: '序号', key: 'index', width: 6 },
      { header: '待办内容', key: 'content', width: 40 },
      { header: '截止日期', key: 'dueDate', width: 14 },
      { header: '状态', key: 'status', width: 10 },
      { header: '优先级', key: 'priority', width: 8 },
      { header: '类型', key: 'type', width: 10 },
      { header: '大区', key: 'region', width: 12 },
      { header: '省份', key: 'province', width: 10 },
      { header: '销售', key: 'ownerName', width: 12 },
      { header: '关联商机', key: 'opportunity', width: 28 },
      { header: '创建人', key: 'creator', width: 12 },
      { header: '备注', key: 'remark', width: 30 },
      { header: '创建时间', key: 'createdAt', width: 18 },
      { header: '完成时间', key: 'completedAt', width: 18 },
    ]

    const headerRow = sheet.getRow(1)
    headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 }
    headerRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1A5C9E' } }
    headerRow.alignment = { vertical: 'middle', horizontal: 'center' }
    headerRow.height = 22

    rows.forEach((row, i) => {
      sheet.addRow({
        index: i + 1,
        content: row.content || '',
        dueDate: row.dueDate || '',
        status: STATUS_LABELS[row.status] || row.status,
        priority: PRIORITY_LABELS[row.priority] || row.priority,
        type: TYPE_LABELS[row.type] || row.type,
        region: row.opportunity?.region || '',
        province: row.opportunity?.province || '',
        ownerName: row.opportunity?.ownerName || '',
        opportunity: row.opportunity?.name || '',
        creator: row.creator?.name || '',
        remark: row.remark || '',
        createdAt: row.createdAt ? dayjs(row.createdAt).format('YYYY-MM-DD HH:mm') : '',
        completedAt: row.completedAt ? dayjs(row.completedAt).format('YYYY-MM-DD HH:mm') : '',
      })
    })

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    res.setHeader('Content-Disposition', `attachment; filename="todo_export_${dayjs().format('YYYYMMDD_HHmmss')}.xlsx"`)
    await workbook.xlsx.write(res)
    res.end()
  } catch (error) {
    console.error('[todo] export error:', error)
    res.status(500).json({ code: 500, message: '导出失败' })
  }
})

export default router
