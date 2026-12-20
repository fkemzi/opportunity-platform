import express from 'express'
import { ExportTask } from '../models/index.js'
import { v4 as uuidv4 } from 'uuid'
import ExcelJS from 'exceljs'
import path from 'path'
import fs from 'fs'

const router = express.Router()

// 创建导出任务
router.post('/', async (req, res) => {
  try {
    const id = uuidv4()
    const { id: userId } = req.user || {}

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

    const workbook = new ExcelJS.Workbook()
    const worksheet = workbook.addWorksheet('商机列表')

    // 添加表头
    worksheet.addRow([
      '商机名称',
      '客户名称',
      '预测金额(万元)',
      '毛利(万元)',
      '关联产品',
      '当前阶段',
      '负责人',
      '预计结单日期',
      '项目级别',
      '当前进展',
      '创建时间',
    ])

    // TODO: 根据filterCriteria查询数据并写入
    // 目前写入示例数据
    worksheet.addRow([
      '示例商机',
      '示例客户',
      100,
      20,
      '产品A',
      '需求分析',
      '张三',
      '2024-12-31',
      'A',
      '进行中',
      new Date().toISOString(),
    ])

    await workbook.xlsx.writeFile(filePath)

    await task.update({
      status: 'completed',
      fileName,
      filePath,
      totalCount: 1,
      exportedCount: 1,
      completedAt: new Date(),
    })

    // TODO: 发送钉钉通知
  } catch (error) {
    console.error('Process export error:', error)
    await ExportTask.update({ status: 'failed', errorMessage: error.message }, { where: { id: taskId } })
  }
}

export default router
