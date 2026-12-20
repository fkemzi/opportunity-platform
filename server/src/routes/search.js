/**
 * 全局搜索 API
 * 前缀: /api/search
 *
 * 跨实体搜索: opportunities + review_opportunities + import_batches
 */
import express from 'express'
import { Op } from 'sequelize'
import { Opportunity, ReviewOpportunity, ImportBatch } from '../models/index.js'
import { authMiddleware } from '../middlewares/auth.js'

const router = express.Router()

router.get('/', authMiddleware, async (req, res) => {
  try {
    const { q } = req.query
    if (!q || String(q).trim().length === 0) {
      return res.json({ code: 0, data: { opportunities: [], reviews: [], batches: [] } })
    }

    const keyword = `%${String(q).trim()}%`
    const limit = 5

    // 搜索重点商机
    const opportunities = await Opportunity.findAll({
      where: {
        status: 1,
        type: 'key',
        [Op.or]: [
          { name: { [Op.like]: keyword } },
          { customerName: { [Op.like]: keyword } },
          { ownerName: { [Op.like]: keyword } },
          { opportunityCode: { [Op.like]: keyword } },
        ],
      },
      attributes: ['id', 'name', 'customerName', 'predictedAmount', 'stage'],
      limit,
      order: [['updatedAt', 'DESC']],
      raw: true,
    })

    // 搜索复核商机
    const reviews = await ReviewOpportunity.findAll({
      where: {
        [Op.or]: [
          { name: { [Op.like]: keyword } },
          { customerName: { [Op.like]: keyword } },
          { ownerName: { [Op.like]: keyword } },
          { opportunityCode: { [Op.like]: keyword } },
        ],
      },
      attributes: ['id', 'name', 'customerName', 'reviewStatus', 'predictedAmount'],
      limit,
      order: [['updatedAt', 'DESC']],
      raw: true,
    })

    // 搜索导入批次
    const batches = await ImportBatch.findAll({
      where: {
        [Op.or]: [
          { batchName: { [Op.like]: keyword } },
          { fileName: { [Op.like]: keyword } },
        ],
      },
      attributes: ['id', 'batchName', 'status', 'totalCount', 'successCount'],
      limit: 3,
      order: [['createdAt', 'DESC']],
      raw: true,
    })

    res.json({
      code: 0,
      data: {
        opportunities: opportunities.map(o => ({
          ...o,
          _type: 'opportunity',
          _label: `${o.name}`,
          _sub: `${o.customerName || ''} · ¥${((o.predictedAmount || 0) / 10000).toFixed(1)}万`,
          _route: `/key-opportunities`,
        })),
        reviews: reviews.map(r => ({
          ...r,
          _type: 'review',
          _label: `${r.name}`,
          _sub: `${r.customerName || ''} · ${r.reviewStatus}`,
          _route: `/review-opportunities`,
        })),
        batches: batches.map(b => ({
          ...b,
          _type: 'batch',
          _label: `${b.batchName}`,
          _sub: `${b.successCount || 0}/${b.totalCount || 0} 条 · ${b.status}`,
          _route: `/import-batches`,
        })),
      },
    })
  } catch (error) {
    console.error('[search] 搜索失败:', error)
    res.status(500).json({ code: 500, message: '搜索失败: ' + error.message })
  }
})

export default router
