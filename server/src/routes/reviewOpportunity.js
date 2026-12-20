/**
 * 复核商机 API
 * 前缀: /api/review-opportunities
 *
 * 提供复核商机池的 CRUD 和批量操作
 * 核心流程: pending → selected → approved (写入重点商机)
 */
import express from 'express'
import { v4 as uuidv4 } from 'uuid'
import { ReviewOpportunity, ImportBatch, Opportunity, User } from '../models/index.js'
import { authMiddleware } from '../middlewares/auth.js'
import { batchUpdateStatus, approveOpportunities, getBatchStats } from '../services/reviewService.js'
import { computeHash } from '../services/dedupService.js'
import sequelize, { Op } from 'sequelize'

const router = express.Router()

/**
 * GET /api/review-opportunities
 * 复核商机列表（支持按批次、状态筛选）
 *
 * Query: batchId, status, keyword, page, pageSize
 */
router.get('/', authMiddleware, async (req, res) => {
  try {
    const { batchId, status, keyword, region, province, ownerName, presalesOwner, page = 1, pageSize = 50 } = req.query

    const where = {}

    if (batchId) {
      where.batchId = batchId
    }

    if (status) {
      where.reviewStatus = status
    }

    if (region) {
      where.region = { [Op.like]: `%${region}%` }
    }

    if (province) {
      where.province = { [Op.like]: `%${province}%` }
    }

    if (ownerName) {
      where.ownerName = { [Op.like]: `%${ownerName}%` }
    }

    if (presalesOwner) {
      where.presalesOwner = { [Op.like]: `%${presalesOwner}%` }
    }

    if (keyword) {
      where.name = { [Op.like]: `%${keyword}%` }
    }

    const offset = (parseInt(page) - 1) * parseInt(pageSize)
    const limit = parseInt(pageSize)

    const { count, rows } = await ReviewOpportunity.findAndCountAll({
      where,
      order: [['createdAt', 'DESC']],
      offset,
      limit,
      include: [
        { model: ImportBatch, as: 'batch', attributes: ['id', 'batchName'] },
      ],
    })

    // 获取全量状态统计（不受任何筛选条件影响，始终显示数据表全部统计）
    const allStatusCounts = await ReviewOpportunity.findAll({
      where: {},
      attributes: [
        'reviewStatus',
        [sequelize.fn('COUNT', sequelize.col('id')), 'count'],
      ],
      group: ['reviewStatus'],
      raw: true,
    })
    const statusCounts = { pending: 0, selected: 0, approved: 0, rejected: 0 }
    allStatusCounts.forEach((item) => {
      if (statusCounts.hasOwnProperty(item.reviewStatus)) {
        statusCounts[item.reviewStatus] = parseInt(item.count)
      }
    })

    // 获取批次统计（如果有 batchId）
    let batchStats = null
    if (batchId) {
      batchStats = await getBatchStats(batchId)
    }

    res.json({
      code: 0,
      data: {
        list: rows,
        total: count,
        page: parseInt(page),
        pageSize: limit,
        statusCounts,
        batchStats,
      },
    })
  } catch (error) {
    console.error('获取复核商机列表失败:', error)
    res.status(500).json({ code: 500, message: '获取复核商机列表失败: ' + error.message })
  }
})

/**
 * GET /api/review-opportunities/regions
 * 获取所有大区列表（用于筛选下拉框）
 */
router.get('/regions', authMiddleware, async (req, res) => {
  try {
    const regions = await ReviewOpportunity.findAll({
      attributes: [[sequelize.fn('DISTINCT', sequelize.col('region')), 'region']],
      raw: true,
    })
    const list = regions.map(r => r.region).filter(Boolean).sort()
    res.json({ code: 0, message: 'success', data: list })
  } catch (error) {
    console.error('获取复核大区列表失败:', error)
    res.status(500).json({ code: 500, message: '获取大区列表失败' })
  }
})

/**
 * GET /api/review-opportunities/owner-names
 * 获取所有客户经理列表（用于筛选下拉框）
 */
router.get('/owner-names', authMiddleware, async (req, res) => {
  try {
    const { region } = req.query
    const where = {}
    // 当传入大区参数时，级联筛选该大区下的客户经理（用于【复核商机清单】筛选联动）
    if (region) where.region = region
    const owners = await ReviewOpportunity.findAll({
      attributes: [[sequelize.fn('DISTINCT', sequelize.col('owner_name')), 'ownerName']],
      where,
      raw: true,
    })
    const list = owners.map(r => r.ownerName).filter(Boolean).sort()
    res.json({ code: 0, message: 'success', data: list })
  } catch (error) {
    console.error('获取客户经理列表失败:', error)
    res.status(500).json({ code: 500, message: '获取客户经理列表失败' })
  }
})

/**
 * GET /api/review-opportunities/presales-names
 * 获取所有主责售前列表（用于筛选下拉框）
 */
router.get('/presales-names', authMiddleware, async (req, res) => {
  try {
    const { region } = req.query
    const where = {}
    if (region) where.region = region
    const presales = await ReviewOpportunity.findAll({
      attributes: [[sequelize.fn('DISTINCT', sequelize.col('presales_owner')), 'presalesOwner']],
      where,
      raw: true,
    })
    const list = presales.map(r => r.presalesOwner).filter(Boolean).sort()
    res.json({ code: 0, message: 'success', data: list })
  } catch (error) {
    console.error('获取主责售前列表失败:', error)
    res.status(500).json({ code: 500, message: '获取主责售前列表失败' })
  }
})

/**
 * GET /api/review-opportunities/:id
 * 复核商机详情
 */
router.get('/:id', authMiddleware, async (req, res) => {
  try {
    const record = await ReviewOpportunity.findByPk(req.params.id, {
      include: [
        { model: ImportBatch, as: 'batch', attributes: ['id', 'batchName'] },
        { model: User, as: 'reviewer', attributes: ['id', 'name'] },
      ],
    })
    if (!record) {
      return res.status(404).json({ code: 404, message: '复核商机不存在' })
    }
    res.json({ code: 0, data: record })
  } catch (error) {
    console.error('获取复核商机详情失败:', error)
    res.status(500).json({ code: 500, message: '获取复核商机详情失败: ' + error.message })
  }
})

/**
 * POST /api/review-opportunities/:id/select
 * 单个选中（pending → selected）
 */
router.post('/:id/select', authMiddleware, async (req, res) => {
  try {
    const { userId, userName } = req.user || {}
    const { notes } = req.body

    const result = await batchUpdateStatus([req.params.id], 'selected', { userId, userName }, notes)
    res.json({ code: 0, data: result, message: '已标记为选中' })
  } catch (error) {
    console.error('选中复核商机失败:', error)
    res.status(500).json({ code: 500, message: '选中失败: ' + error.message })
  }
})

/**
 * POST /api/review-opportunities/:id/reject
 * 单个淘汰（pending/selected → rejected）
 */
router.post('/:id/reject', authMiddleware, async (req, res) => {
  try {
    const { userId, userName } = req.user || {}
    const { notes } = req.body

    const result = await batchUpdateStatus([req.params.id], 'rejected', { userId, userName }, notes)
    res.json({ code: 0, data: result, message: '已标记为淘汰' })
  } catch (error) {
    console.error('淘汰复核商机失败:', error)
    res.status(500).json({ code: 500, message: '淘汰失败: ' + error.message })
  }
})

/**
 * POST /api/review-opportunities/batch
 * 批量操作（选中 / 淘汰 / 还原为 pending）
 *
 * Body: { ids: string[], action: 'select' | 'reject' | 'reset', notes?: string }
 */
router.post('/batch', authMiddleware, async (req, res) => {
  try {
    const { ids, action, notes } = req.body
    if (!ids || !Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ code: 400, message: '请提供待操作的商机 ID 列表' })
    }

    const actionMap = { select: 'selected', reject: 'rejected', reset: 'pending' }
    const newStatus = actionMap[action]
    if (!newStatus) {
      return res.status(400).json({ code: 400, message: `无效操作: ${action}, 允许: select, reject, reset` })
    }

    const { userId, userName } = req.user || {}
    const result = await batchUpdateStatus(ids, newStatus, { userId, userName }, notes)

    res.json({
      code: 0,
      data: result,
      message: `批量${action === 'select' ? '选中' : action === 'reject' ? '淘汰' : '还原'}完成`,
    })
  } catch (error) {
    console.error('批量操作失败:', error)
    res.status(500).json({ code: 500, message: '批量操作失败: ' + error.message })
  }
})

/**
 * POST /api/review-opportunities/approve
 * 审批通过（selected → approved, 写入重点商机表）
 *
 * Body: { ids: string[] }
 */
router.post('/approve', authMiddleware, async (req, res) => {
  try {
    const { ids } = req.body
    if (!ids || !Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ code: 400, message: '请提供待审批的商机 ID 列表' })
    }

    const { userId, userName } = req.user || {}
    const result = await approveOpportunities(ids, { userId, userName })

    res.json({
      code: 0,
      data: result,
      message: `审批完成: ${result.promoted.length} 条写入重点商机, ${result.skipped.length} 条跳过, ${result.errors.length} 条失败`,
    })
  } catch (error) {
    console.error('审批失败:', error)
    res.status(500).json({ code: 500, message: '审批失败: ' + error.message })
  }
})

/**
 * POST /api/review-opportunities/clear-all
 * 一键清空所有复核商机（仅管理员）
 */
router.post('/clear-all', authMiddleware, async (req, res) => {
  try {
    const { userId, userName } = req.user || {}
    const totalBefore = await ReviewOpportunity.count()

    if (totalBefore === 0) {
      return res.json({ code: 0, message: '当前没有复核商机', data: { deleted: 0 } })
    }

    // 物理删除全部复核商机
    await ReviewOpportunity.destroy({
      where: {},
      force: true,
    })

    // 记录操作日志
    const { logOperation } = await import('./operationLog.js')
    await logOperation(
      userId,
      userName,
      'delete_all',
      'review_opportunity',
      'all',
      `一键清空复核商机，共 ${totalBefore} 条`,
      null,
      req.ip
    )

    res.json({
      code: 0,
      message: `已清空 ${totalBefore} 条复核商机`,
      data: { deleted: totalBefore },
    })
  } catch (error) {
    console.error('一键清空复核商机失败:', error)
    res.status(500).json({ code: 500, message: '清空复核商机失败: ' + error.message })
  }
})

export default router
