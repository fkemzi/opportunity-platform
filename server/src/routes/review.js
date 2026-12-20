import express from 'express'
import { Review, Opportunity, User } from '../models/index.js'
import { v4 as uuidv4 } from 'uuid'

const router = express.Router()

// 获取Review列表
router.get('/', async (req, res) => {
  try {
    const { status, opportunityId } = req.query

    const where = {}
    if (status) where.status = status
    if (opportunityId) where.opportunityId = opportunityId

    const reviews = await Review.findAll({
      where,
      include: [
        { model: Opportunity, as: 'opportunity', attributes: ['id', 'name'] },
        { model: User, as: 'creator', attributes: ['id', 'name', 'avatar'] },
      ],
      order: [['createdAt', 'DESC']],
    })

    res.json({ code: 0, message: 'success', data: reviews })
  } catch (error) {
    console.error('Get reviews error:', error)
    res.status(500).json({ code: 500, message: '获取Review列表失败' })
  }
})

// 创建Review
router.post('/', async (req, res) => {
  try {
    const id = uuidv4()
    const { id: userId } = req.user || {}

    const review = await Review.create({
      id,
      ...req.body,
      createdBy: userId,
      status: 'pending',
    })

    res.json({ code: 0, message: '创建成功', data: review })
  } catch (error) {
    console.error('Create review error:', error)
    res.status(500).json({ code: 500, message: '创建Review失败' })
  }
})

// 更新Review
router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params
    const review = await Review.findByPk(id)

    if (!review) {
      return res.status(404).json({ code: 404, message: 'Review不存在' })
    }

    await review.update(req.body)

    res.json({ code: 0, message: '更新成功', data: review })
  } catch (error) {
    console.error('Update review error:', error)
    res.status(500).json({ code: 500, message: '更新Review失败' })
  }
})

// 删除Review
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params
    const review = await Review.findByPk(id)

    if (!review) {
      return res.status(404).json({ code: 404, message: 'Review不存在' })
    }

    await review.update({ status: 'cancelled' })

    res.json({ code: 0, message: '删除成功' })
  } catch (error) {
    console.error('Delete review error:', error)
    res.status(500).json({ code: 500, message: '删除Review失败' })
  }
})

export default router
