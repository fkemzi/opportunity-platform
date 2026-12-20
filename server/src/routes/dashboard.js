// 重点商机看板 - 数据聚合接口（合并数据看板 + 数据概览 + 周趋势分析）
import express from 'express'
import { Op } from 'sequelize'
import { Opportunity, User, Todo, ImportBatch, ReviewOpportunity } from '../models/index.js'
import { sequelize } from '../config/database.js'
import { authMiddleware } from '../middlewares/auth.js'
import dayjs from 'dayjs'
import weekOfYear from 'dayjs/plugin/weekOfYear.js'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

dayjs.extend(weekOfYear)

const router = express.Router()

// 看板概览 — 聚合所有看板所需数据
router.get('/overview', authMiddleware, async (req, res) => {
  try {
    const isAdmin = req.user?.role === 'admin'

    // ── 1. 基础计数 ──
    const [totalAll, totalKey] = await Promise.all([
      Opportunity.count({ where: { status: 1 } }),
      Opportunity.count({ where: { status: 1, type: 'key', stage: { [Op.ne]: '赢单' } } }),
    ])

    // V2.0: 复核池待处理数量
    const reviewPending = await ReviewOpportunity.count({ where: { reviewStatus: 'pending' } })
    const reviewSelected = await ReviewOpportunity.count({ where: { reviewStatus: 'selected' } })

    // ── 2. 重点商机全量数据 ──
    // 数据源对齐【重点商机跟进】-【商机跟进】tab：排除【赢单光荣榜】（stage='赢单'），
    // 【商机回收站】为 status=0，已由 status=1 过滤
    const keyWhere = { status: 1, type: 'key', stage: { [Op.ne]: '赢单' } }
    if (!isAdmin) {
      const userName = req.user?.name
      if (userName) {
        keyWhere[Op.or] = [{ ownerId: userName }, { presalesOwner: userName }]
      }
    }
    const keyOpps = await Opportunity.findAll({
      where: keyWhere,
      attributes: [
        'id', 'name', 'predictedAmount', 'profit', 'stage', 'level',
        'region', 'province', 'createdAt', 'ownerId', 'presalesOwner',
        'products', 'customerName',
      ],
      include: [{ model: User, as: 'owner', attributes: ['id', 'name'] }],
    })

    const W = v => parseFloat((v / 10000).toFixed(2))   // 元 → 万元

    const totalAmount = keyOpps
      .filter(o => o.stage !== '输单')
      .reduce((s, o) => s + (parseFloat(o.predictedAmount) || 0), 0)
    const totalProfit = keyOpps
      .filter(o => o.stage !== '输单')
      .reduce((s, o) => s + (parseFloat(o.profit) || 0), 0)

    // ── 3. 按阶段 / 级别 / 区域 / 负责人 / 产品 统计 ──
    const stageMap = {}, levelMap = {}, regionMap = {}, ownerMap = {}, productMap = {}
    keyOpps.forEach(o => {
      const amt = parseFloat(o.predictedAmount) || 0
      const profit = parseFloat(o.profit) || 0

      // 阶段
      const sk = o.stage || '未阶段'
      if (!stageMap[sk]) stageMap[sk] = { stage: sk, count: 0, amount: 0, profit: 0 }
      stageMap[sk].count++; stageMap[sk].amount += amt; stageMap[sk].profit += profit

      // 级别
      const lk = o.level || 'C'
      if (!levelMap[lk]) levelMap[lk] = { level: lk, count: 0, amount: 0 }
      levelMap[lk].count++; levelMap[lk].amount += amt

      // 区域
      const rk = o.region || '未指定'
      if (!regionMap[rk]) regionMap[rk] = { region: rk, count: 0, amount: 0, profit: 0 }
      regionMap[rk].count++; regionMap[rk].amount += amt; regionMap[rk].profit += profit

      // 负责人
      const on = o.ownerId || '未分配'
      if (!ownerMap[on]) ownerMap[on] = { name: on, count: 0, amount: 0, profit: 0 }
      ownerMap[on].count++; ownerMap[on].amount += amt; ownerMap[on].profit += profit

      // 产品
      if (o.products) {
        o.products.split(',').forEach(p => {
          const pp = p.trim()
          if (pp) {
            if (!productMap[pp]) productMap[pp] = { product: pp, count: 0, amount: 0 }
            productMap[pp].count++; productMap[pp].amount += amt
          }
        })
      }
    })

    // ── 4. 赢单 / 输单 ──
    const winOpps = keyOpps.filter(o => o.stage === '赢单')
    const loseOpps = keyOpps.filter(o => o.stage === '输单')
    const winAmount = winOpps.reduce((s, o) => s + (parseFloat(o.predictedAmount) || 0), 0)
    const loseAmount = loseOpps.reduce((s, o) => s + (parseFloat(o.predictedAmount) || 0), 0)

    // ── 5. 本月新增 ──
    const monthStart = dayjs().startOf('month').toDate()
    const thisMonthNew = keyOpps.filter(o => new Date(o.createdAt) >= monthStart).length

    // ── 6. 待办统计 ──
    const todoWhere = isAdmin ? {} : {
      [Op.or]: [{ createdBy: req.user.userId }, { assigneeId: req.user.name }],
    }
    const today = new Date().toISOString().split('T')[0]
    const [todoTotal, todoOverdue, todoTodayDue, todoWeekDue] = await Promise.all([
      Todo.count({ where: { ...todoWhere, status: { [Op.notIn]: ['completed', 'cancelled'] } } }),
      Todo.count({ where: { ...todoWhere, dueDate: { [Op.lt]: today }, status: { [Op.notIn]: ['completed', 'cancelled'] } } }),
      Todo.count({ where: { ...todoWhere, dueDate: today, status: { [Op.notIn]: ['completed', 'cancelled'] } } }),
      Todo.count({
        where: {
          ...todoWhere,
          dueDate: { [Op.between]: [today, dayjs().add(7, 'day').toDate().toISOString().split('T')[0]] },
          status: { [Op.notIn]: ['completed', 'cancelled'] },
        },
      }),
    ])

    // ── 7. 周趋势数据 ──
    const weeksCount = 8
    const trendData = []
    for (let i = weeksCount - 1; i >= 0; i--) {
      const ws = dayjs().subtract(i, 'week').startOf('week').toDate()
      const we = dayjs().subtract(i, 'week').endOf('week').toDate()
      const newC = await Opportunity.count({
        where: { status: 1, type: 'key', stage: { [Op.ne]: '赢单' }, ...(isAdmin ? {} : { [Op.or]: [{ ownerId: req.user.name }, { presalesOwner: req.user.name }] }), createdAt: { [Op.between]: [ws, we] } },
      })
      const wins = await Opportunity.findAll({
        where: { status: 1, type: 'key', stage: '赢单', updatedAt: { [Op.between]: [ws, we] } },
        attributes: ['predictedAmount'],
      })
      const loses = await Opportunity.findAll({
        where: { status: 1, type: 'key', stage: '输单', updatedAt: { [Op.between]: [ws, we] } },
        attributes: ['predictedAmount'],
      })
      trendData.push({
        week: dayjs(ws).format('MM-DD'),
        weekLabel: `第${dayjs(ws).week()}周`,
        newCount: newC,
        winCount: wins.length,
        winAmount: W(wins.reduce((s, o) => s + (parseFloat(o.predictedAmount) || 0), 0)),
        loseCount: loses.length,
        loseAmount: W(loses.reduce((s, o) => s + (parseFloat(o.predictedAmount) || 0), 0)),
      })
    }

    // ── 8. 排行榜 TOP 10（按金额） ──
    const top10 = keyOpps
      .filter(o => o.stage !== '赢单' && o.stage !== '输单')
      .sort((a, b) => (parseFloat(b.predictedAmount) || 0) - (parseFloat(a.predictedAmount) || 0))
      .slice(0, 10)
      .map((o, i) => ({
        rank: i + 1,
        id: o.id,
        name: o.name,
        customerName: o.customerName || '-',
        level: o.level || '-',
        amount: W(parseFloat(o.predictedAmount) || 0),
        ownerName: o.owner?.name || o.ownerId || '-',
      }))

    // ── 9. 重点商机分布洞察（S/A 级） ──
    const isKey = opp => opp.level === 'S' || opp.level === 'A'

    function accum(map, key, opp, amt) {
      if (!map[key]) map[key] = { name: key, totalCount: 0, totalAmount: 0, keyCount: 0, keyAmount: 0 }
      map[key].totalCount++
      map[key].totalAmount += amt
      if (isKey(opp)) { map[key].keyCount++; map[key].keyAmount += amt }
    }

    const insightsByRegion = {}, insightsByOwner = {}, insightsByPresales = {}
    keyOpps.forEach(o => {
      const amt = parseFloat(o.predictedAmount) || 0
      accum(insightsByRegion, o.region || '未指定', o, amt)
      accum(insightsByOwner, o.ownerId || '未分配', o, amt)
      accum(insightsByPresales, o.presalesOwner || '未分配', o, amt)
    })
    const withTip = (list) => {
      const n = list.length
      const avgKeyCount = n > 0 ? list.reduce((s, i) => s + i.keyCount, 0) / n : 0
      const rawAvgAmount = n > 0 ? list.reduce((s, i) => s + i.keyAmount, 0) / n : 0
      const avgKeyAmount = W(rawAvgAmount)
      return list.map(i => {
        const ka = W(i.keyAmount)
        return {
          ...i,
          totalAmount: W(i.totalAmount),
          keyAmount: ka,
          belowAvgCount: i.keyCount < avgKeyCount,
          belowAvgAmount: ka < avgKeyAmount,
          tip: i.keyCount < avgKeyCount && ka < avgKeyAmount
            ? `重点商机数和金额均低于均值（${avgKeyCount.toFixed(1)}条 / ${avgKeyAmount.toFixed(0)}w）`
            : i.keyCount < avgKeyCount
              ? `重点商机数低于均值（${avgKeyCount.toFixed(1)}条）`
              : ka < avgKeyAmount
                ? `重点金额低于均值（${avgKeyAmount.toFixed(0)}w）`
                : '',
        }
      })
    }

    res.json({
      code: 0,
      data: {
        // 基础计数
        totalAll, totalKey,
        reviewPending, reviewSelected,
        keyPercent: totalAll > 0 ? parseFloat(((totalKey / totalAll) * 100).toFixed(1)) : 0,
        totalAmount: W(totalAmount),
        totalProfit: W(totalProfit),
        avgAmount: totalKey > 0 ? W(totalAmount / totalKey) : 0,

        // 赢输
        winCount: winOpps.length,
        winAmount: W(winAmount),
        loseCount: loseOpps.length,
        loseAmount: W(loseAmount),

        // 本月新增
        thisMonthNew,

        // 待办
        todoCount: todoTotal,
        todoOverdue, todoTodayDue, todoWeekDue,

        // 分布统计
        stageStats: Object.values(stageMap).sort((a, b) => b.amount - a.amount).map(s => ({ ...s, amount: W(s.amount), profit: W(s.profit) })),
        levelStats: Object.values(levelMap).sort((a, b) => b.amount - a.amount).map(l => ({ ...l, amount: W(l.amount) })),
        regionStats: Object.values(regionMap).sort((a, b) => b.amount - a.amount).map(r => ({ ...r, amount: W(r.amount), profit: W(r.profit) })),
        ownerStats: Object.values(ownerMap).sort((a, b) => b.amount - a.amount).map(o => ({ ...o, amount: W(o.amount), profit: W(o.profit) })),
        productStats: Object.values(productMap).sort((a, b) => b.amount - a.amount).map(p => ({ ...p, amount: W(p.amount) })),

        // 趋势 & 排行
        trendData,
        top10,

        // 洞察
        insights: {
          byRegion: withTip(Object.values(insightsByRegion)),
          byOwner: withTip(Object.values(insightsByOwner)),
          byPresales: withTip(Object.values(insightsByPresales)),
        },
      },
    })
  } catch (error) {
    console.error('[dashboard] 获取看板数据失败:', error)
    res.status(500).json({ code: 500, message: '获取看板数据失败' })
  }
})

/**
 * GET /api/dashboard/review-pipeline
 * V2.0 复核管线概况
 */
router.get('/review-pipeline', authMiddleware, async (req, res) => {
  try {
    // 批次统计
    const batchStats = await ImportBatch.findAll({
      attributes: [
        [sequelize.fn('COUNT', sequelize.col('id')), 'totalBatches'],
        [sequelize.fn('SUM', sequelize.col('total_count')), 'totalImported'],
        [sequelize.fn('SUM', sequelize.col('success_count')), 'totalSuccess'],
        [sequelize.fn('SUM', sequelize.col('duplicate_count')), 'totalBatchDup'],
        [sequelize.fn('SUM', sequelize.col('key_duplicate_count')), 'totalKeyDup'],
      ],
      where: { status: 'completed' },
      raw: true,
    })

    // 复核状态统计
    const reviewStats = await ReviewOpportunity.findAll({
      attributes: [
        'reviewStatus',
        [sequelize.fn('COUNT', sequelize.col('id')), 'count'],
      ],
      group: ['review_status'],
      raw: true,
    })

    const statusCount = {}
    for (const s of reviewStats) {
      statusCount[s.review_status] = parseInt(s.count, 10)
    }

    const totalReview = Object.values(statusCount).reduce((a, b) => a + b, 0)
    const approved = statusCount.approved || 0
    const rejected = statusCount.rejected || 0
    const passRate = totalReview > 0 ? parseFloat((approved / (approved + rejected || 1) * 100).toFixed(1)) : 0

    res.json({
      code: 0,
      data: {
        batchStats: batchStats[0] || {},
        reviewStats: {
          pending: statusCount.pending || 0,
          selected: statusCount.selected || 0,
          approved,
          rejected,
          total: totalReview,
          passRate,
        },
      },
    })
  } catch (error) {
    console.error('[dashboard] 获取复核管线数据失败:', error)
    res.status(500).json({ code: 500, message: '获取复核管线数据失败' })
  }
})

/**
 * GET /api/dashboard/market-analysis
 * V2.0 商机大盘分析（整合 resource-pool-template 大盘分析数据）
 */
router.get('/market-analysis', authMiddleware, async (req, res) => {
  try {
    // 使用 reportDataBuilder 获取完整大盘数据
    const { buildReportData } = await import('../services/reportDataBuilder.js')
    const poolData = await buildReportData()

    // 总体统计（兼容旧字段 + 新增大盘数据字段）
    const totalKey = await Opportunity.count({ where: { status: 1, type: 'key', stage: { [Op.ne]: '赢单' } } })
    const totalAmount = await Opportunity.sum('predictedAmount', { where: { status: 1, type: 'key', stage: { [Op.notIn]: ['赢单', '输单'] } } }) || 0
    const totalProfit = await Opportunity.sum('profit', { where: { status: 1, type: 'key', stage: { [Op.notIn]: ['赢单', '输单'] } } }) || 0

    // 按区域分布
    const regionStats = await Opportunity.findAll({
      attributes: ['region', [sequelize.fn('COUNT', sequelize.col('id')), 'count'], [sequelize.fn('SUM', sequelize.col('predicted_amount')), 'amount']],
      where: { status: 1, type: 'key', stage: { [Op.notIn]: ['赢单', '输单'] } },
      group: ['region'],
      order: [[sequelize.fn('SUM', sequelize.col('predicted_amount')), 'DESC']],
      raw: true,
    })

    // 按阶段分布
    const stageStats = await Opportunity.findAll({
      attributes: ['stage', [sequelize.fn('COUNT', sequelize.col('id')), 'count'], [sequelize.fn('SUM', sequelize.col('predicted_amount')), 'amount']],
      where: { status: 1, type: 'key', stage: { [Op.ne]: '赢单' } },
      group: ['stage'],
      order: [[sequelize.fn('COUNT', sequelize.col('id')), 'DESC']],
      raw: true,
    })

    // 按级别分布
    const levelStats = await Opportunity.findAll({
      attributes: ['level', [sequelize.fn('COUNT', sequelize.col('id')), 'count'], [sequelize.fn('SUM', sequelize.col('predicted_amount')), 'amount']],
      where: { status: 1, type: 'key', stage: { [Op.notIn]: ['赢单', '输单'] } },
      group: ['level'],
      raw: true,
    })

    // 赢单/输单统计
    const wonCount = await Opportunity.count({ where: { status: 1, type: 'key', stage: '赢单' } })
    const lostCount = await Opportunity.count({ where: { status: 1, type: 'key', stage: '输单' } })
    const wonAmount = await Opportunity.sum('predictedAmount', { where: { status: 1, type: 'key', stage: '赢单' } }) || 0

    const winRate = (totalKey > 0 ? parseFloat(((wonCount / (wonCount + lostCount || 1)) * 100).toFixed(1)) : 0)

    // 生成 resource-pool-report 完整 HTML（用于 iframe 嵌入展示）
    let reportHtml = ''
    try {
      const __dirname = path.dirname(fileURLToPath(import.meta.url))
      const templatePath = path.join(__dirname, '..', 'templates', 'resourcePoolReport.html')
      console.log('[dashboard] 读取模板:', templatePath)
      const template = fs.readFileSync(templatePath, 'utf-8')
      reportHtml = template.replace('__DATA_PLACEHOLDER__', JSON.stringify(poolData))
      console.log('[dashboard] reportHtml 生成成功, 长度:', reportHtml.length)
    } catch (e) {
      console.warn('[dashboard] 生成大盘报告 HTML 失败:', e.message, e.stack)
    }

    res.json({
      code: 0,
      data: {
        // 兼容旧字段
        overview: { totalKey, totalAmount, totalProfit, wonCount, lostCount, wonAmount, winRate },
        regions: regionStats,
        stages: stageStats,
        levels: levelStats,
        // 新增 resource-pool-template 大盘分析数据
        poolOverview: {
          totalCount: poolData.overview.totalCount,
          totalAmount: poolData.overview.totalAmount,
          inactiveCount: poolData.overview.inactiveCount,
          inactiveAmount: poolData.overview.inactiveAmount,
          inactiveRate: poolData.overview.inactiveRate,
          stage3plusCount: poolData.overview.stage3plusCount,
          stage3plusAmount: poolData.overview.stage3plusAmount,
          stage12Amount: poolData.overview.stage12Amount,
        },
        regionBreakdown: poolData.regionBreakdown,
        amountTiers: poolData.amountTiers,
        byRegionTiers: poolData.byRegionTiers,
        top10BigDeals: poolData.top10BigDeals,
        stageFlow: poolData.stageFlow,
        newBiz: poolData.newBiz,
        stuckTodo: poolData.stuckTodo,
        reportHtml,
      },
    })
  } catch (error) {
    console.error('[dashboard] 获取大盘分析失败:', error)
    res.status(500).json({ code: 500, message: '获取大盘分析失败' })
  }
})

/**
 * GET /api/dashboard/market-analysis-report
 * 返回商机大盘分析完整 HTML 页面（供 iframe 嵌入）
 */
router.get('/market-analysis-report', authMiddleware, async (req, res) => {
  try {
    const { buildReportData } = await import('../services/reportDataBuilder.js')
    const poolData = await buildReportData()

    const __dirname = path.dirname(fileURLToPath(import.meta.url))
    const templatePath = path.join(__dirname, '..', 'templates', 'resourcePoolReport.html')
    console.log('[dashboard] 读取报告模板:', templatePath)
    const template = fs.readFileSync(templatePath, 'utf-8')
    const html = template.replace('__DATA_PLACEHOLDER__', JSON.stringify(poolData))

    res.setHeader('Content-Type', 'text/html; charset=utf-8')
    res.send(html)
  } catch (e) {
    console.error('[dashboard] 生成大盘报告 HTML 失败:', e.message, e.stack)
    res.status(500).send('<h1>报告生成失败</h1><p>' + e.message + '</p>')
  }
})

export default router
