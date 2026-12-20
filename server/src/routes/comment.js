import express from 'express'
import { Comment, User } from '../models/index.js'
import { v4 as uuidv4 } from 'uuid'

const router = express.Router()

// 获取商机评论列表
router.get('/opportunity/:opportunityId', async (req, res) => {
  try {
    const { opportunityId } = req.params

    const comments = await Comment.findAll({
      where: { opportunityId },
      include: [{ model: User, as: 'creator', attributes: ['id', 'name', 'avatar'] }],
      order: [['createdAt', 'ASC']],
    })

    res.json({ code: 0, message: 'success', data: comments })
  } catch (error) {
    console.error('Get comments error:', error)
    res.status(500).json({ code: 500, message: '获取评论列表失败' })
  }
})

// 创建评论
router.post('/', async (req, res) => {
  try {
    const id = uuidv4()
    const userId = req.user?.userId

    const comment = await Comment.create({
      id,
      ...req.body,
      createdBy: userId,
    })

    // TODO: 发送钉钉通知给被@的人

    res.json({ code: 0, message: '评论成功', data: comment })
  } catch (error) {
    console.error('Create comment error:', error)
    res.status(500).json({ code: 500, message: '评论失败' })
  }
})

// 删除评论
router.delete('/:id([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})', async (req, res) => {
  try {
    const { id } = req.params
    const comment = await Comment.findByPk(id)

    if (!comment) {
      return res.status(404).json({ code: 404, message: '评论不存在' })
    }

    await comment.destroy()

    res.json({ code: 0, message: '删除成功' })
  } catch (error) {
    console.error('Delete comment error:', error)
    res.status(500).json({ code: 500, message: '删除评论失败' })
  }
})

export default router
