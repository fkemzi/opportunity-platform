import express from 'express'
import { PromotionLog, User } from '../models/index.js'
import { Op } from 'sequelize'

const router = express.Router()

// 获取升级日志列表
router.get('/', async (req, res) => {
  try {
    const { page = 1, pageSize = 20, keyword, startDate, endDate } = req.query

    const where = {}

    if (keyword) {
      where[Op.or] = [
        { opportunityName: { [Op.like]: `%${keyword}%` } },
        { customerName: { [Op.like]: `%${keyword}%` } },
        { operatorName: { [Op.like]: `%${keyword}%` } },
      ]
    }

    if (startDate) {
      where.promotedAt = { ...where.promotedAt, [Op.gte]: startDate }
    }
    if (endDate) {
      where.promotedAt = { ...where.promotedAt, [Op.lte]: `${endDate} 23:59:59` }
    }

    const { count, rows } = await PromotionLog.findAndCountAll({
      where,
      include: [{ model: User, as: 'operator', attributes: ['id', 'name', 'avatar'] }],
      order: [['promotedAt', 'DESC']],
      limit: parseInt(pageSize),
      offset: (parseInt(page) - 1) * parseInt(pageSize),
    })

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
    console.error('Get promotion logs error:', error)
    res.status(500).json({ code: 500, message: '获取升级日志失败' })
  }
})

// 获取升级日志详情
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params

    const log = await PromotionLog.findByPk(id, {
      include: [{ model: User, as: 'operator', attributes: ['id', 'name', 'avatar'] }],
    })

    if (!log) {
      return res.status(404).json({ code: 404, message: '升级日志不存在' })
    }

    res.json({ code: 0, message: 'success', data: log })
  } catch (error) {
    console.error('Get promotion log error:', error)
    res.status(500).json({ code: 500, message: '获取升级日志详情失败' })
  }
})

export default router
