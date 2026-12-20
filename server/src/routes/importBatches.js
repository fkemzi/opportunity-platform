/**
 * 批次管理 API
 * 前缀: /api/import-batches
 */
import express from 'express'
import { ImportBatch, ReviewOpportunity, Opportunity } from '../models/index.js'
import { authMiddleware } from '../middlewares/auth.js'
import { listBatches, getBatchDetail } from '../services/importService.js'
import { clearBatch } from '../services/reviewService.js'
import { sequelize } from '../config/database.js'

const router = express.Router()

/**
 * GET /api/import-batches
 * 批次列表（最近 50 条）
 */
router.get('/', authMiddleware, async (req, res) => {
  try {
    const batches = await listBatches()
    res.json({ code: 0, data: batches })
  } catch (error) {
    console.error('获取批次列表失败:', error)
    res.status(500).json({ code: 500, message: '获取批次列表失败: ' + error.message })
  }
})

/**
 * GET /api/import-batches/:id
 * 批次详情（含各状态计数）
 */
router.get('/:id', authMiddleware, async (req, res) => {
  try {
    const detail = await getBatchDetail(req.params.id)
    if (!detail) {
      return res.status(404).json({ code: 404, message: '批次不存在' })
    }
    res.json({ code: 0, data: detail })
  } catch (error) {
    console.error('获取批次详情失败:', error)
    res.status(500).json({ code: 500, message: '获取批次详情失败: ' + error.message })
  }
})

/**
 * POST /api/import-batches/:id/cancel
 * 取消批次
 */
router.post('/:id/cancel', authMiddleware, async (req, res) => {
  try {
    const batch = await ImportBatch.findByPk(req.params.id)
    if (!batch) {
      return res.status(404).json({ code: 404, message: '批次不存在' })
    }
    if (batch.status === 'completed') {
      return res.status(400).json({ code: 400, message: '已完成的批次不可取消' })
    }

    await batch.update({ status: 'cancelled' })
    res.json({ code: 0, data: batch, message: '批次已取消' })
  } catch (error) {
    console.error('取消批次失败:', error)
    res.status(500).json({ code: 500, message: '取消批次失败: ' + error.message })
  }
})

/**
 * POST /api/import-batches/:id/clear
 * 清空批次内复核商机（重点商机表不受影响）
 */
router.post('/:id/clear', authMiddleware, async (req, res) => {
  try {
    const batch = await ImportBatch.findByPk(req.params.id)
    if (!batch) {
      return res.status(404).json({ code: 404, message: '批次不存在' })
    }

    const count = await clearBatch(req.params.id)
    res.json({
      code: 0,
      data: { clearedCount: count, batchId: req.params.id },
      message: `已清空 ${count} 条复核记录`,
    })
  } catch (error) {
    console.error('清空批次失败:', error)
    res.status(500).json({ code: 500, message: '清空批次失败: ' + error.message })
  }
})

export default router
