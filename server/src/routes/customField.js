import express from 'express'
import { CustomField } from '../models/index.js'
import { v4 as uuidv4 } from 'uuid'

const router = express.Router()

// 获取自定义字段列表
router.get('/', async (req, res) => {
  try {
    const fields = await CustomField.findAll({
      where: { status: 1 },
      order: [
        ['displayOrder', 'ASC'],
        ['createdAt', 'ASC'],
      ],
    })

    res.json({ code: 0, message: 'success', data: fields })
  } catch (error) {
    console.error('Get custom fields error:', error)
    res.status(500).json({ code: 500, message: '获取字段列表失败' })
  }
})

// 创建自定义字段
router.post('/', async (req, res) => {
  try {
    const id = uuidv4()
    const field = await CustomField.create({
      id,
      ...req.body,
      status: 1,
    })

    res.json({ code: 0, message: '创建成功', data: field })
  } catch (error) {
    console.error('Create custom field error:', error)
    res.status(500).json({ code: 500, message: '创建字段失败' })
  }
})

// 更新自定义字段
router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params
    const field = await CustomField.findByPk(id)

    if (!field) {
      return res.status(404).json({ code: 404, message: '字段不存在' })
    }

    await field.update(req.body)

    res.json({ code: 0, message: '更新成功', data: field })
  } catch (error) {
    console.error('Update custom field error:', error)
    res.status(500).json({ code: 500, message: '更新字段失败' })
  }
})

// 删除自定义字段
router.delete('/:id([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})', async (req, res) => {
  try {
    const { id } = req.params
    const field = await CustomField.findByPk(id)

    if (!field) {
      return res.status(404).json({ code: 404, message: '字段不存在' })
    }

    // 软删除
    await field.update({ status: 0 })

    res.json({ code: 0, message: '删除成功' })
  } catch (error) {
    console.error('Delete custom field error:', error)
    res.status(500).json({ code: 500, message: '删除字段失败' })
  }
})

export default router
