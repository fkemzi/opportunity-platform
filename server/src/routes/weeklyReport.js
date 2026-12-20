import express from 'express'
import { Opportunity, Todo, User, ProgressHistory } from '../models/index.js'
import { authMiddleware } from '../middlewares/auth.js'
import { Op } from 'sequelize'

const router = express.Router()

// 获取周报数据汇总
router.get('/summary', authMiddleware, async (req, res) => {
  try {
    const { startDate } = req.query

    // 1. 获取重点项目分布数据（按大区、按负责人、按产品）
    const opportunities = await Opportunity.findAll({
      where: { status: 1, type: 'key' },
      include: [{ model: User, as: 'owner', attributes: ['id', 'name'] }],
    })

    // 按大区分布
    const regionStats = {}
    opportunities.forEach(opp => {
      const region = opp.region || '未指定'
      if (!regionStats[region]) {
        regionStats[region] = { name: region, value: 0, totalAmount: 0 }
      }
      regionStats[region].value += 1
      regionStats[region].totalAmount += parseFloat(opp.predictedAmount) || 0
    })

    // 按负责人分布
    const ownerStats = {}
    opportunities.forEach(opp => {
      const ownerName = opp.owner?.name || opp.presalesOwner || '未指定'
      if (!ownerStats[ownerName]) {
        ownerStats[ownerName] = { name: ownerName, value: 0, totalAmount: 0 }
      }
      ownerStats[ownerName].value += 1
      ownerStats[ownerName].totalAmount += parseFloat(opp.predictedAmount) || 0
    })

    // 按产品分布（从products字段解析）
    const productStats = {}
    opportunities.forEach(opp => {
      if (opp.products) {
        const productList = opp.products
          .split(';')
          .map(p => p.trim())
          .filter(Boolean)
        productList.forEach(p => {
          // 格式: 类目-名称-规格
          const parts = p.split('-')
          const category = parts[0] || '未分类'
          if (!productStats[category]) {
            productStats[category] = { name: category, value: 0, totalAmount: 0 }
          }
          productStats[category].value += 1
          productStats[category].totalAmount += parseFloat(opp.predictedAmount) || 0
        })
      }
    })

    // 2. 获取待办事项（本周内创建的 + 未完成的）
    const todoWhere = {}
    if (startDate) {
      todoWhere.createdAt = { [Op.gte]: startDate }
    }

    const todos = await Todo.findAll({
      where: todoWhere,
      include: [
        { model: User, as: 'creator', attributes: ['id', 'name'] },
        { model: Opportunity, as: 'opportunity', attributes: ['id', 'name'] },
      ],
      order: [['dueDate', 'ASC']],
    })

    // 处理待办数据，提取责任人名称
    const todoList = todos.map(todo => ({
      id: todo.id,
      content: todo.content,
      dueDate: todo.dueDate,
      assigneeId: todo.assigneeId,
      status: todo.status,
      priority: todo.priority,
      opportunityId: todo.opportunityId,
      opportunityName: todo.opportunity?.name,
      remark: todo.remark,
      createdAt: todo.createdAt,
      creatorName: todo.creator?.name,
    }))

    // 3. 获取风险项目（从商机中提取有风险的）
    const riskOpportunities = await Opportunity.findAll({
      where: {
        status: 1,
        type: 'key',
        projectRisk: { [Op.in]: ['高', '中'] },
      },
      include: [{ model: User, as: 'owner', attributes: ['id', 'name'] }],
      order: [['projectRisk', 'DESC']],
    })

    const riskList = riskOpportunities.map(opp => ({
      id: opp.id,
      name: opp.name,
      stage: opp.stage,
      level: opp.level,
      projectRisk: opp.projectRisk,
      riskDescription: opp.riskDescription,
      riskMeasures: opp.riskMeasures,
      region: opp.region,
      ownerName: opp.owner?.name || opp.presalesOwner,
      predictedAmount: opp.predictedAmount,
    }))

    res.json({
      code: 0,
      message: 'success',
      data: {
        regionStats: Object.values(regionStats).sort((a, b) => b.value - a.value),
        ownerStats: Object.values(ownerStats).sort((a, b) => b.value - a.value),
        productStats: Object.values(productStats).sort((a, b) => b.value - a.value),
        todoList,
        riskList,
        totalOpportunities: opportunities.length,
        totalTodos: todos.length,
        pendingTodos: todos.filter(t => t.status === 'pending' || t.status === 'in_progress').length,
        completedTodos: todos.filter(t => t.status === 'completed').length,
        highRiskCount: riskOpportunities.filter(o => o.projectRisk === '高').length,
        mediumRiskCount: riskOpportunities.filter(o => o.projectRisk === '中').length,
      },
    })
  } catch (error) {
    console.error('获取周报数据失败:', error)
    res.status(500).json({ code: 500, message: '获取周报数据失败' })
  }
})

// 更新待办状态（用于周报中勾选完成）
router.put('/todos/:id/status', authMiddleware, async (req, res) => {
  try {
    const { id } = req.params
    const { status } = req.body

    const todo = await Todo.findByPk(id)
    if (!todo) {
      return res.status(404).json({ code: 404, message: '待办不存在' })
    }

    await todo.update({ status })

    res.json({ code: 0, message: '状态更新成功' })
  } catch (error) {
    console.error('更新待办状态失败:', error)
    res.status(500).json({ code: 500, message: '更新待办状态失败' })
  }
})

// 生成AI周报
router.post('/generate', authMiddleware, async (req, res) => {
  try {
    const { startDate, endDate } = req.body

    // 重新获取汇总数据
    const opportunities = await Opportunity.findAll({
      where: { status: 1, type: 'key' },
      include: [{ model: User, as: 'owner', attributes: ['id', 'name'] }],
    })

    const todos = await Todo.findAll({
      where: startDate ? { createdAt: { [Op.gte]: startDate } } : {},
      include: [
        { model: User, as: 'creator', attributes: ['id', 'name'] },
        { model: Opportunity, as: 'opportunity', attributes: ['id', 'name'] },
      ],
    })

    const riskOpportunities = await Opportunity.findAll({
      where: {
        status: 1,
        type: 'key',
        projectRisk: { [Op.in]: ['高', '中'] },
      },
      include: [{ model: User, as: 'owner', attributes: ['id', 'name'] }],
    })

    // 计算统计数据
    const totalProjects = opportunities.length
    const totalPredictedAmount = opportunities.reduce((sum, o) => sum + parseFloat(o.predictedAmount) || 0, 0)
    const pendingTodos = todos.filter(t => t.status === 'pending' || t.status === 'in_progress').length
    const completedTodos = todos.filter(t => t.status === 'completed').length
    const highRiskCount = riskOpportunities.filter(o => o.projectRisk === '高').length
    const mediumRiskCount = riskOpportunities.filter(o => o.projectRisk === '中').length

    // 按大区统计
    const regionStats = {}
    opportunities.forEach(opp => {
      const region = opp.region || '未指定'
      if (!regionStats[region]) regionStats[region] = 0
      regionStats[region]++
    })

    // 按负责人统计
    const ownerStats = {}
    opportunities.forEach(opp => {
      const ownerName = opp.owner?.name || '未指定'
      if (!ownerStats[ownerName]) ownerStats[ownerName] = 0
      ownerStats[ownerName]++
    })

    // 生成周报文本
    const weekStart = startDate || new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
    const weekEnd = endDate || new Date().toISOString().split('T')[0]

    const report = `【重点项目运营周报】
统计周期：${weekStart} 至 ${weekEnd}

一、整体概况
本周平台在途重点项目共计 ${totalProjects} 个，预计总金额 ${totalPredictedAmount.toLocaleString()} 元。
- 待推进项目：${pendingTodos} 项
- 已完成项目：${completedTodos} 项
- 高风险项目：${highRiskCount} 项
- 中风险项目：${mediumRiskCount} 项

二、项目分布情况

1. 大区分布
${Object.entries(regionStats)
  .map(([region, count]) => `   - ${region}：${count} 个项目`)
  .join('\n')}

2. 负责人分布
${Object.entries(ownerStats)
  .slice(0, 5)
  .map(([owner, count]) => `   - ${owner}：${count} 个项目`)
  .join('\n')}

三、待办事项进展
本周新增待办 ${todos.length} 项，其中：
- 待处理：${pendingTodos} 项
- 已完成：${completedTodos} 项
${
  pendingTodos > 0
    ? '\n待办详情：\n' +
      todos
        .filter(t => t.status !== 'completed')
        .slice(0, 5)
        .map(
          t =>
            `   [${t.priority === 'urgent' ? '紧急' : t.priority === 'high' ? '高' : '中'}] ${t.content} (${t.assigneeId || '未指定责任人'} - ${t.dueDate || '无截止日期'})`
        )
        .join('\n')
    : ''
}

四、风险提示
${highRiskCount + mediumRiskCount > 0 ? `本周存在 ${highRiskCount + mediumRiskCount} 个需要关注的风险项目：\n` + riskOpportunities.map(o => `   【${o.projectRisk}风险】${o.name}\n   风险描述：${o.riskDescription || '无'}\n   应对措施：${o.riskMeasures || '无'}`).join('\n\n') : '本周无新增风险项目，整体推进顺利。'}

五、下周工作重点
${pendingTodos > 0 ? `1. 继续跟进 ${pendingTodos} 项待办事项\n2. 重点关注 ${highRiskCount} 个高风险项目的推进\n3. 协调资源解决中风险项目问题` : '1. 持续推进现有项目\n2. 关注新商机转化\n3. 定期回顾项目进展'}

---
报告生成时间：${new Date().toLocaleString('zh-CN')}
数据来源：重点项目运营平台`

    res.json({
      code: 0,
      message: 'success',
      data: {
        report,
        summary: {
          totalProjects,
          totalPredictedAmount,
          pendingTodos,
          completedTodos,
          highRiskCount,
          mediumRiskCount,
        },
      },
    })
  } catch (error) {
    console.error('生成周报失败:', error)
    res.status(500).json({ code: 500, message: '生成周报失败' })
  }
})

// 商机停滞预警
router.get('/stalled', authMiddleware, async (req, res) => {
  try {
    const now = new Date()
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)

    // 查询所有活跃重点商机
    const opportunities = await Opportunity.findAll({
      where: { status: 1, type: 'key' },
      order: [['lastProgressUpdate', 'ASC']],
    })

    const stalledList = []

    for (const opp of opportunities) {
      let stageStalled = false
      let progressStalled = false

      // 检查阶段是否超30天无更新
      const stageHistory = await ProgressHistory.findOne({
        where: {
          opportunityId: opp.id,
          fieldName: 'stage',
          createdAt: { [Op.gte]: thirtyDaysAgo },
        },
      })
      if (!stageHistory) {
        stageStalled = true
      }

      // 检查最新进展是否超30天无更新
      const lastUpdate = opp.lastProgressUpdate ? new Date(opp.lastProgressUpdate) : null
      if (!lastUpdate || lastUpdate < thirtyDaysAgo) {
        progressStalled = true
      }

      // 都不停滞则跳过
      if (!stageStalled && !progressStalled) continue

      // 计算停滞天数（从最后更新时间到今天）
      let stalledDays = 0
      let lastActivityDate = null

      if (!lastUpdate) {
        // 没有进展更新记录，用 created_at 作为参考
        lastActivityDate = new Date(opp.createdAt)
      } else {
        lastActivityDate = lastUpdate
      }

      // 也检查阶段的最后更新记录
      if (stageStalled) {
        const lastStageRecord = await ProgressHistory.findOne({
          where: { opportunityId: opp.id, fieldName: 'stage' },
          order: [['createdAt', 'DESC']],
        })
        if (lastStageRecord && new Date(lastStageRecord.createdAt) > lastActivityDate) {
          lastActivityDate = new Date(lastStageRecord.createdAt)
        }
      }

      stalledDays = Math.floor((now.getTime() - lastActivityDate.getTime()) / (24 * 60 * 60 * 1000))

      // 构建停滞类型和原因
      let stalledType = ''
      let stalledReason = ''
      if (stageStalled && progressStalled) {
        stalledType = '阶段+进展'
        stalledReason = '阶段和进展均超30天无更新'
      } else if (stageStalled) {
        stalledType = '阶段'
        stalledReason = '阶段超30天无更新'
      } else {
        stalledType = '进展'
        stalledReason = '进展超30天无更新'
      }

      stalledList.push({
        id: opp.id,
        name: opp.name,
        ownerName: opp.ownerId || '',
        region: opp.region || '',
        stage: opp.stage || '',
        level: opp.level,
        lastProgressUpdate: opp.lastProgressUpdate,
        stalledDays,
        stalledType,
        stalledReason,
      })
    }

    // 按停滞天数倒序
    stalledList.sort((a, b) => b.stalledDays - a.stalledDays)

    res.json({
      code: 0,
      message: 'success',
      data: { stalledList },
    })
  } catch (error) {
    console.error('Get stalled opportunities error:', error)
    res.status(500).json({ code: 500, message: '获取商机停滞预警失败' })
  }
})

export default router
