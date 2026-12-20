import express from 'express'
import { v4 as uuidv4 } from 'uuid'
import { Product } from '../models/index.js'

const router = express.Router()

// 获取销售品列表
router.get('/', async (req, res) => {
  try {
    const { page = 1, pageSize = 50, keyword, category, isMain } = req.query

    const where = { status: 1 }
    if (keyword) {
      where[require('sequelize').Op.or] = [
        { name: { [require('sequelize').Op.like]: `%${keyword}%` } },
        { sku: { [require('sequelize').Op.like]: `%${keyword}%` } },
      ]
    }
    if (category) where.category = category
    if (isMain !== undefined) where.isMain = isMain === 'true' ? 1 : 0

    const { count, rows } = await Product.findAndCountAll({
      where,
      order: [['createdAt', 'DESC']],
      limit: parseInt(pageSize),
      offset: (parseInt(page) - 1) * parseInt(pageSize),
    })

    // 计算毛利率
    const list = rows.map(p => {
      const product = p.toJSON()
      if (product.price > 0) {
        product.profitRate = (((product.price - product.cost) / product.price) * 100).toFixed(2)
      }
      return product
    })

    res.json({
      code: 0,
      message: 'success',
      data: {
        list,
        total: count,
        page: parseInt(page),
        pageSize: parseInt(pageSize),
      },
    })
  } catch (error) {
    console.error('Get products error:', error)
    res.status(500).json({ code: 500, message: '获取销售品列表失败' })
  }
})

// 获取单个销售品
router.get('/:id([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})', async (req, res) => {
  try {
    const product = await Product.findByPk(req.params.id)
    if (!product) {
      return res.status(404).json({ code: 404, message: '销售品不存在' })
    }
    res.json({ code: 0, message: 'success', data: product })
  } catch (error) {
    console.error('Get product error:', error)
    res.status(500).json({ code: 500, message: '获取销售品详情失败' })
  }
})

// 创建销售品
router.post('/', async (req, res) => {
  try {
    const { userId } = req.user || {}
    const { name, sku, category, spec, unit, price, cost, description, isMain } = req.body

    if (!name || !sku) {
      return res.status(400).json({ code: 400, message: '销售品名称和SKU不能为空' })
    }

    // 检查SKU是否已存在
    const existing = await Product.findOne({ where: { sku } })
    if (existing) {
      return res.status(400).json({ code: 400, message: 'SKU已存在' })
    }

    const profitRate = price > 0 ? (((price - cost) / price) * 100).toFixed(2) : 0

    const product = await Product.create({
      id: uuidv4(),
      name,
      sku,
      category,
      spec,
      unit,
      price: price || 0,
      cost: cost || 0,
      profitRate,
      description,
      status: 1,
      isMain: isMain ? 1 : 0,
      createdBy: userId,
    })

    res.json({ code: 0, message: '创建成功', data: product })
  } catch (error) {
    console.error('Create product error:', error)
    res.status(500).json({ code: 500, message: '创建销售品失败' })
  }
})

// 更新销售品
router.put('/:id', async (req, res) => {
  try {
    const product = await Product.findByPk(req.params.id)
    if (!product) {
      return res.status(404).json({ code: 404, message: '销售品不存在' })
    }

    const { name, sku, category, spec, unit, price, cost, description, isMain, status } = req.body

    // 检查SKU是否被其他销售品使用
    if (sku && sku !== product.sku) {
      const existing = await Product.findOne({ where: { sku } })
      if (existing) {
        return res.status(400).json({ code: 400, message: 'SKU已存在' })
      }
    }

    const updateData = {}
    if (name !== undefined) updateData.name = name
    if (sku !== undefined) updateData.sku = sku
    if (category !== undefined) updateData.category = category
    if (spec !== undefined) updateData.spec = spec
    if (unit !== undefined) updateData.unit = unit
    if (price !== undefined) updateData.price = price
    if (cost !== undefined) updateData.cost = cost
    if (description !== undefined) updateData.description = description
    if (isMain !== undefined) updateData.isMain = isMain ? 1 : 0
    if (status !== undefined) updateData.status = status

    // 重新计算毛利率
    const finalPrice = price !== undefined ? price : product.price
    const finalCost = cost !== undefined ? cost : product.cost
    if (finalPrice > 0) {
      updateData.profitRate = (((finalPrice - finalCost) / finalPrice) * 100).toFixed(2)
    }

    await product.update(updateData)

    res.json({ code: 0, message: '更新成功', data: product })
  } catch (error) {
    console.error('Update product error:', error)
    res.status(500).json({ code: 500, message: '更新销售品失败' })
  }
})

// 删除销售品（软删除）
router.delete('/:id', async (req, res) => {
  try {
    const product = await Product.findByPk(req.params.id)
    if (!product) {
      return res.status(404).json({ code: 404, message: '销售品不存在' })
    }

    await product.update({ status: 0 })
    res.json({ code: 0, message: '删除成功' })
  } catch (error) {
    console.error('Delete product error:', error)
    res.status(500).json({ code: 500, message: '删除销售品失败' })
  }
})

// 获取所有销售品分类
router.get('/categories/list', async (req, res) => {
  try {
    const categories = await Product.findAll({
      where: { status: 1 },
      attributes: ['category'],
      group: ['category'],
      order: [['category', 'ASC']],
    })
    res.json({ code: 0, message: 'success', data: categories.map(c => c.category).filter(Boolean) })
  } catch (error) {
    console.error('Get categories error:', error)
    res.status(500).json({ code: 500, message: '获取分类失败' })
  }
})

// 获取主要销售品
router.get('/main/list', async (req, res) => {
  try {
    const products = await Product.findAll({
      where: { status: 1, isMain: 1 },
      order: [['name', 'ASC']],
    })
    res.json({ code: 0, message: 'success', data: products })
  } catch (error) {
    console.error('Get main products error:', error)
    res.status(500).json({ code: 500, message: '获取主要销售品失败' })
  }
})

export default router
