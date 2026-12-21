import express from 'express'
import { ExportTask, Opportunity, User } from '../models/index.js'
import { Op } from 'sequelize'
import { v4 as uuidv4 } from 'uuid'
import ExcelJS from 'exceljs'
import path from 'path'
import fs from 'fs'

const router = express.Router()

// 创建导出任务
router.post('/', async (req, res) => {
  try {
    const id = uuidv4()
    const userId = req.user?.userId

    const task = await ExportTask.create({
      id,
      filterCriteria: req.body,
      createdBy: userId,
      status: 'pending',
    })

    // 触发异步导出
    processExport(task.id)

    res.json({ code: 0, message: '导出任务已创建', data: task })
  } catch (error) {
    console.error('Create export task error:', error)
    res.status(500).json({ code: 500, message: '创建导出任务失败' })
  }
})

// 获取导出任务状态
router.get('/:id([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})', async (req, res) => {
  try {
    const { id } = req.params
    const task = await ExportTask.findByPk(id)

    if (!task) {
      return res.status(404).json({ code: 404, message: '导出任务不存在' })
    }

    res.json({ code: 0, message: 'success', data: task })
  } catch (error) {
    console.error('Get export task error:', error)
    res.status(500).json({ code: 500, message: '获取导出任务状态失败' })
  }
})

// 下载导出文件
router.get('/:id/download', async (req, res) => {
  try {
    const { id } = req.params
    const task = await ExportTask.findByPk(id)

    if (!task || task.status !== 'completed') {
      return res.status(404).json({ code: 404, message: '文件不存在' })
    }

    const filePath = path.resolve(task.filePath)
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ code: 404, message: '文件已被删除' })
    }

    res.download(filePath, task.fileName)
  } catch (error) {
    console.error('Download export file error:', error)
    res.status(500).json({ code: 500, message: '下载文件失败' })
  }
})

// 按任务筛选条件与创建人权限构造查询条件（与商机列表保持一致）
function buildExportWhere(criteria, creator) {
  const { keyword, level, stage, ownerId, region, province, ownerName, presalesOwner } = criteria || {}

  // 赢单商机已进入赢单独立表，不再出现在导出范围
  const where = { status: 1, type: 'key', stage: { [Op.ne]: '赢单' } }

  // 非管理员只能导出所属人或主责售前为自己姓名的商机
  if (creator.role !== 'admin' && creator.name) {
    where[Op.or] = [{ ownerId: creator.name }, { presalesOwner: creator.name }]
  }

  if (keyword) {
    where[Op.and] = where[Op.and] || []
    where[Op.and].push({
      [Op.or]: [{ name: { [Op.like]: `%${keyword}%` } }],
    })
  }
  if (level) where.level = level
  if (stage) where.stage = stage
  if (ownerId) where.ownerId = ownerId
  if (region) where.region = { [Op.like]: `%${region}%` }
  if (province) where.province = { [Op.like]: `%${province}%` }
  if (ownerName) where.ownerName = { [Op.like]: `%${ownerName}%` }
  if (presalesOwner) where.presalesOwner = { [Op.like]: `%${presalesOwner}%` }

  return where
}

// 异步导出处理
async function processExport(taskId) {
  try {
    const task = await ExportTask.findByPk(taskId)
    if (!task) return

    await task.update({ status: 'processing' })

    const exportDir = process.env.EXPORT_DIR || './exports'
    if (!fs.existsSync(exportDir)) {
      fs.mkdirSync(exportDir, { recursive: true })
    }

    const fileName = `商机列表_${Date.now()}.xlsx`
    const filePath = path.join(exportDir, fileName)

    const creator = await User.findByPk(task.createdBy, { attributes: ['id', 'name', 'role'] })
    if (!creator) throw new Error('导出任务创建人不存在')

    const rows = await Opportunity.findAll({
      where: buildExportWhere(task.filterCriteria, creator),
      order: [['level', 'ASC'], ['predictedAmount', 'DESC']],
      raw: true,
    })

    const workbook = new ExcelJS.Workbook()
    const worksheet = workbook.addWorksheet('商机列表')

    worksheet.columns = [
      { header: '商机名称', key: 'name', width: 28 },
      { header: '客户名称', key: 'customerName', width: 22 },
      { header: '预计签约金额(元)', key: 'predictedAmount', width: 18 },
      { header: '预计毛利(元)', key: 'profit', width: 16 },
      { header: '关联产品', key: 'products', width: 20 },
      { header: '当前阶段', key: 'stage', width: 14 },
      { header: '负责人', key: 'ownerName', width: 12 },
      { header: '预计结单日期', key: 'expectedCloseDate', width: 14 },
      { header: '项目级别', key: 'level', width: 10 },
      { header: '当前进展', key: 'currentProgress', width: 30 },
      { header: '创建时间', key: 'createdAt', width: 20 },
    ]
    worksheet.getRow(1).font = { bold: true }

    rows.forEach((row) => {
      worksheet.addRow({
        name: row.name || '',
        customerName: row.customerName || '',
        predictedAmount: Number(row.predictedAmount) || 0,
        profit: Number(row.profit) || 0,
        products: row.products || '',
        stage: row.stage || '',
        ownerName: row.ownerName || row.ownerId || '',
        expectedCloseDate: row.expectedCloseDate || '',
        level: row.level || '',
        currentProgress: row.currentProgress || '',
        createdAt: row.createdAt ? new Date(row.createdAt).toISOString().slice(0, 19).replace('T', ' ') : '',
      })
    })

    await workbook.xlsx.writeFile(filePath)

    await task.update({
      status: 'completed',
      fileName,
      filePath,
      totalCount: rows.length,
      exportedCount: rows.length,
      completedAt: new Date(),
    })

    // TODO: 发送钉钉通知
  } catch (error) {
    console.error('Process export error:', error)
    await ExportTask.update({ status: 'failed', errorMessage: error.message }, { where: { id: taskId } })
  }
}

export default router
