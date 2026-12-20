// AI 报告路由
import express from 'express'
import { v4 as uuidv4 } from 'uuid'
import { Op } from 'sequelize'
import multer from 'multer'
import { AIReport, Opportunity, ProgressHistory, Comment, User } from '../models/index.js'
import { authMiddleware } from '../middlewares/auth.js'
import { AIRouter } from '../services/aiRouter.js'
import { buildReportData } from '../services/reportDataBuilder.js'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

const router = express.Router()
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } }) // 5MB
const ai = new AIRouter()

// GET /api/ai-reports/stats/usage - Token 用量统计
router.get('/stats/usage', authMiddleware, async (req, res) => {
  try {
    const { AIReport } = await import('../models/index.js')
    const { Op } = await import('sequelize')

    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const monthStart = new Date(today.getFullYear(), today.getMonth(), 1)

    // 按日统计（最近 7 天）
    const daily = []
    for (let i = 6; i >= 0; i--) {
      const dayStart = new Date(today)
      dayStart.setDate(today.getDate() - i)
      const dayEnd = new Date(dayStart)
      dayEnd.setHours(23, 59, 59, 999)

      const [count, tokens] = await Promise.all([
        AIReport.count({
          where: {
            createdAt: { [Op.between]: [dayStart, dayEnd] },
            status: 'completed',
            deletedAt: null,
          },
        }),
        AIReport.sum('promptTokens', {
          where: {
            createdAt: { [Op.between]: [dayStart, dayEnd] },
            status: 'completed',
            deletedAt: null,
          },
        }) || 0,
      ])
      daily.push({
        date: `${dayStart.getMonth() + 1}-${dayStart.getDate()}`,
        count,
        tokens: Number(tokens) || 0,
      })
    }

    // 总计
    const [totalCount, totalTokens, todayCount, todayTokens, monthTokens] = await Promise.all([
      AIReport.count({ where: { status: 'completed', deletedAt: null } }),
      AIReport.sum('promptTokens', { where: { status: 'completed', deletedAt: null } }) || 0,
      AIReport.count({ where: { status: 'completed', deletedAt: null, createdAt: { [Op.gte]: today } } }),
      AIReport.sum('promptTokens', { where: { status: 'completed', deletedAt: null, createdAt: { [Op.gte]: today } } }) || 0,
      AIReport.sum('promptTokens', { where: { status: 'completed', deletedAt: null, createdAt: { [Op.gte]: monthStart } } }) || 0,
    ])

    res.json({
      code: 0,
      data: {
        daily,
        totals: {
          totalReports: totalCount,
          totalTokens: Number(totalTokens) || 0,
          todayReports: todayCount,
          todayTokens: Number(todayTokens) || 0,
          monthTokens: Number(monthTokens) || 0,
        },
        // 估算费用（按 DeepSeek ¥2/百万 token 输出）
        estimatedCost: {
          today: ((Number(todayTokens) || 0) / 1000000 * 2).toFixed(4),
          month: ((Number(monthTokens) || 0) / 1000000 * 2).toFixed(4),
          total: ((Number(totalTokens) || 0) / 1000000 * 2).toFixed(4),
        },
      },
    })
  } catch (error) {
    console.error('[aiReports] usage stats error:', error)
    res.status(500).json({ code: 500, message: '统计失败' })
  }
})

// GET /api/ai-reports/status - AI 服务健康状态
router.get('/status', authMiddleware, async (req, res) => {
  try {
    const status = await ai.getStatus()
    res.json({ code: 0, data: status })
  } catch (error) {
    res.status(500).json({ code: 500, message: '获取状态失败' })
  }
})

// GET /api/ai-reports - 报告列表（支持筛选）
router.get('/', authMiddleware, async (req, res) => {
  try {
    const { opportunityId, reportType, status, page = 1, pageSize = 20 } = req.query
    const where = { deletedAt: null }
    if (opportunityId) where.opportunityId = opportunityId
    if (reportType) where.reportType = reportType
    if (status) where.status = status

    const offset = (parseInt(page) - 1) * parseInt(pageSize)
    const { count, rows } = await AIReport.findAndCountAll({
      where,
      include: [
        { model: Opportunity, as: 'opportunity', attributes: ['id', 'name', 'level', 'stage', 'predictedAmount', 'ownerId'] },
      ],
      order: [['createdAt', 'DESC']],
      limit: parseInt(pageSize),
      offset,
    })

    res.json({ code: 0, data: { total: count, list: rows, page: parseInt(page), pageSize: parseInt(pageSize) } })
  } catch (error) {
    console.error('[aiReports] list error:', error)
    res.status(500).json({ code: 500, message: '获取报告列表失败' })
  }
})

// GET /api/ai-reports/:id - 报告详情
router.get('/:id', authMiddleware, async (req, res) => {
  try {
    const report = await AIReport.findOne({
      where: { id: req.params.id, deletedAt: null },
      include: [
        { model: Opportunity, as: 'opportunity', attributes: ['id', 'name', 'level', 'stage', 'predictedAmount', 'profit', 'ownerId', 'customerName'] },
      ],
    })
    if (!report) return res.status(404).json({ code: 404, message: '报告不存在' })
    res.json({ code: 0, data: report })
  } catch (error) {
    res.status(500).json({ code: 500, message: '获取报告失败' })
  }
})

// POST /api/ai-reports/analyze-all - 整体综合分析（对所有重点商机做整体分析）
router.post('/analyze-all', authMiddleware, async (req, res) => {
  try {
    // 拉取所有重点商机
    const opps = await Opportunity.findAll({
      where: { type: 'key', status: 1 },
      include: [
        { model: ProgressHistory, as: 'progressHistory', limit: 5 },
        { model: User, as: 'owner', attributes: ['name', 'employeeId'] },
      ],
    })
    if (!opps || opps.length === 0) {
      return res.status(400).json({ code: 400, message: '暂无重点商机数据' })
    }

    // 创建报告记录（不关联具体商机）
    const reportId = uuidv4()
    const report = await AIReport.create({
      id: reportId,
      opportunityId: null,
      reportType: 'analysis',
      title: `重点项目综合分析报告（${new Date().toLocaleDateString('zh-CN')}）`,
      status: 'generating',
      createdBy: req.user.userId || req.user.name,
    })

    // 异步生成
    generateAllReportInBackground(report, opps).catch(err => {
      console.error('[aiReports] background analyze-all error:', err)
    })

    res.json({ code: 0, data: { id: reportId, status: 'generating' } })
  } catch (error) {
    console.error('[aiReports] analyze-all error:', error)
    res.status(500).json({ code: 500, message: '综合分析失败' })
  }
})

// POST /api/ai-reports/generate-resource-pool-report - 生成商机大盘分析报告
router.post('/generate-resource-pool-report', authMiddleware, async (req, res) => {
  try {
    const reportId = uuidv4()
    const report = await AIReport.create({
      id: reportId,
      opportunityId: null,
      reportType: 'analysis',
      title: `商机大盘分析报告（${new Date().toLocaleDateString('zh-CN')}）`,
      status: 'generating',
      source: 'resource-pool',
      score: 0,
      createdBy: req.user.userId || req.user.name,
    })

    // 异步生成
    generateResourcePoolReportInBackground(report).catch(err => {
      console.error('[aiReports] resource-pool-report error:', err)
    })

    res.json({ code: 0, data: { id: reportId, status: 'generating' } })
  } catch (error) {
    console.error('[aiReports] generate-resource-pool-report error:', error)
    res.status(500).json({ code: 500, message: '报告生成失败' })
  }
})

// POST /api/ai-reports/generate - 生成 AI 报告（保留向后兼容）
router.post('/generate', authMiddleware, async (req, res) => {
  try {
    const { opportunityId, reportType = 'analysis' } = req.body
    if (!opportunityId) return res.status(400).json({ code: 400, message: 'opportunityId 必填' })

    // 1. 拉取商机全量数据
    const opp = await Opportunity.findByPk(opportunityId, {
      include: [
        { model: ProgressHistory, as: 'progressHistory' },
        { model: Comment, as: 'comments', include: [{ model: User, as: 'creator', attributes: ['name'] }] },
        { model: User, as: 'owner', attributes: ['name', 'employeeId'] },
      ],
    })
    if (!opp) return res.status(404).json({ code: 404, message: '商机不存在' })

    // 2. 创建报告记录
    const reportId = uuidv4()
    const report = await AIReport.create({
      id: reportId,
      opportunityId,
      opportunityType: opp.type || 'key',
      reportType,
      title: `${opp.name} - AI 分析报告`,
      status: 'generating',
      createdBy: req.user.userId || req.user.name,
    })

    // 3. 异步生成报告（不阻塞返回）
    generateReportInBackground(report, opp).catch(err => {
      console.error('[aiReports] background generate error:', err)
    })

    res.json({ code: 0, data: { id: reportId, status: 'generating' } })
  } catch (error) {
    console.error('[aiReports] generate error:', error)
    res.status(500).json({ code: 500, message: '生成报告失败' })
  }
})

// POST /api/ai-reports/upload - 上传 HTML 文件手动导入报告（关联所有 key 商机，或作为全局报告）
router.post('/upload', authMiddleware, upload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ code: 400, message: '请选择 HTML 文件' })

    const htmlContent = req.file.buffer.toString('utf-8')
    if (!htmlContent || !htmlContent.trim()) {
      return res.status(400).json({ code: 400, message: '文件内容为空' })
    }

    // 从文件名提取标题（兼容中文编码）
    const rawName = req.file.originalname.replace(/\.html?$/i, '')
    let fileName
    try { fileName = Buffer.from(rawName, 'latin1').toString('utf-8') } catch { fileName = rawName }
    // 优先从 HTML <title> 提取
    const titleMatch = htmlContent.match(/<title>([^<]+)<\/title>/i)
    const title = titleMatch ? titleMatch[1].trim() : `手动导入 - ${fileName}`

    // 创建一条全局报告（不关联具体商机，source=import 可展示给所有重点商机）
    const report = await AIReport.create({
      id: uuidv4(),
      opportunityId: null,
      opportunityType: 'key',
      reportType: 'analysis',
      title,
      summary: `手动导入: ${fileName}`,
      htmlContent,
      score: 0,
      status: 'completed',
      source: 'import',
      createdBy: req.user?.userId || req.user?.name || 'manual',
    })

    res.json({
      code: 0,
      message: `导入成功`,
      data: { id: report.id },
    })
  } catch (error) {
    console.error('[aiReports] upload error:', error)
    res.status(500).json({ code: 500, message: '导入失败: ' + (error.message || error) })
  }
})

// POST /api/ai-reports/batch-generate - 批量生成 AI 报告
router.post('/batch-generate', authMiddleware, async (req, res) => {
  try {
    const { opportunityIds, reportType = 'analysis' } = req.body
    if (!opportunityIds || !Array.isArray(opportunityIds) || opportunityIds.length === 0) {
      return res.status(400).json({ code: 400, message: 'opportunityIds 必填且为非空数组' })
    }

    const results = []
    for (const opportunityId of opportunityIds) {
      const opp = await Opportunity.findByPk(opportunityId, {
        include: [
          { model: ProgressHistory, as: 'progressHistory' },
          { model: Comment, as: 'comments', include: [{ model: User, as: 'creator', attributes: ['name'] }] },
          { model: User, as: 'owner', attributes: ['name', 'employeeId'] },
        ],
      })
      if (!opp) {
        results.push({ opportunityId, success: false, message: '商机不存在' })
        continue
      }

      const reportId = uuidv4()
      const report = await AIReport.create({
        id: reportId,
        opportunityId,
        opportunityType: opp.type || 'key',
        reportType,
        title: `${opp.name} - AI 分析报告`,
        status: 'generating',
        createdBy: req.user.userId || req.user.name,
      })

      generateReportInBackground(report, opp).catch(err => {
        console.error('[aiReports] background generate error:', err)
      })

      results.push({ opportunityId, id: reportId, status: 'generating', success: true })
    }

    res.json({ code: 0, data: { results, total: opportunityIds.length, count: results.filter(r => r.success).length } })
  } catch (error) {
    console.error('[aiReports] batch generate error:', error)
    res.status(500).json({ code: 500, message: '批量生成报告失败' })
  }
})

// 异步生成报告（不阻塞 HTTP 返回）
async function generateReportInBackground(report, opp) {
  try {
    const oppData = {
      name: opp.name,
      customerName: opp.customerName,
      level: opp.level,
      stage: opp.stage,
      predictedAmount: opp.predictedAmount,
      profit: opp.profit,
      region: opp.region,
      ownerId: opp.owner?.name || opp.ownerId,
      presalesOwner: opp.presalesOwner,
      createdAt: opp.createdAt,
      updatedAt: opp.updatedAt,
      progressHistory: (opp.progressHistory || []).map(p => ({
        date: p.date || p.createdAt,
        stage: p.stage,
        content: p.content,
      })),
      comments: (opp.comments || []).map(c => ({
        author: c.creator?.name,
        content: c.content,
      })),
    }

    const result = await ai.analyze(oppData, { reportType: report.reportType })

    await report.update({
      htmlContent: result.html,
      summary: result.summary,
      score: result.score,
      opinion: result.opinion || '',
      promptTokens: result.tokens,
      model: result.model,
      source: result.source,
      status: 'completed',
    })
  } catch (error) {
    await report.update({
      status: 'failed',
      errorMessage: error.message,
    })
  }
}

// 异步生成整体综合分析报告
async function generateAllReportInBackground(report, opps) {
  try {
    const oppDataList = opps.map(opp => ({
      name: opp.name,
      customerName: opp.customerName,
      level: opp.level,
      stage: opp.stage,
      predictedAmount: opp.predictedAmount,
      profit: opp.profit,
      region: opp.region,
      l1l2: opp.l1l2,
      ownerId: opp.owner?.name || opp.ownerId,
      presalesOwner: opp.presalesOwner,
      createdAt: opp.createdAt,
      updatedAt: opp.updatedAt,
      progressHistory: (opp.progressHistory || []).slice(0, 3).map(p => ({
        date: p.date || p.createdAt,
        stage: p.stage,
        content: p.content,
      })),
    }))

    const result = await ai.analyzeAll(oppDataList, {})

    await report.update({
      htmlContent: result.html,
      summary: result.summary,
      score: result.score,
      opinion: result.opinion || '',
      promptTokens: result.tokens,
      model: result.model,
      source: result.source,
      status: 'completed',
    })
  } catch (error) {
    await report.update({
      status: 'failed',
      errorMessage: error.message,
    })
  }
}

// 异步生成商机大盘分析报告
async function generateResourcePoolReportInBackground(report) {
  const templatePath = path.join(__dirname, '..', 'templates', 'resourcePoolReport.html')
  try {
    const template = fs.readFileSync(templatePath, 'utf-8')
    const data = await buildReportData()
    const html = template.replace('__DATA_PLACEHOLDER__', JSON.stringify(data))

    await report.update({
      htmlContent: html,
      summary: `重点商机总数 ${data.overview.totalCount} 个，总金额 ${data.overview.totalAmount} 万元，3+ 阶段 ${data.overview.stage3plusCount} 个（${data.overview.stage3plusAmount} 万元）`,
      score: 0,
      opinion: '',
      promptTokens: 0,
      model: 'resource-pool-template',
      source: 'resource-pool',
      status: 'completed',
    })
  } catch (error) {
    await report.update({
      status: 'failed',
      errorMessage: error.message,
    })
  }
}

// DELETE /api/ai-reports/:id - 删除报告（软删）
router.delete('/:id', authMiddleware, async (req, res) => {
  try {
    const report = await AIReport.findOne({
      where: { id: req.params.id, deletedAt: null },
    })
    if (!report) return res.status(404).json({ code: 404, message: '报告不存在' })

    // 权限：创建人或 admin 可删
    if (report.createdBy !== req.user.userId && req.user.role !== 'admin') {
      return res.status(403).json({ code: 403, message: '无权删除该报告' })
    }

    await report.update({ deletedAt: new Date() })
    res.json({ code: 0, message: '删除成功' })
  } catch (error) {
    res.status(500).json({ code: 500, message: '删除报告失败' })
  }
})

// POST /api/ai-reports/:id/retry - 重试失败报告
router.post('/:id/retry', authMiddleware, async (req, res) => {
  try {
    const report = await AIReport.findOne({
      where: { id: req.params.id, deletedAt: null },
      include: [{ model: Opportunity, as: 'opportunity' }],
    })
    if (!report) return res.status(404).json({ code: 404, message: '报告不存在' })

    // 综合分析报告（无关联具体商机）
    if (!report.opportunityId) {
      const opps = await Opportunity.findAll({
        where: { type: 'key', status: 1 },
        include: [
          { model: ProgressHistory, as: 'progressHistory', limit: 5 },
          { model: User, as: 'owner', attributes: ['name', 'employeeId'] },
        ],
      })
      if (!opps || opps.length === 0) {
        return res.status(400).json({ code: 400, message: '暂无重点商机数据' })
      }

      await report.update({ status: 'generating', errorMessage: null })

      generateAllReportInBackground(report, opps).catch(err => {
        console.error('[aiReports] retry error:', err)
      })

      return res.json({ code: 0, data: { id: report.id, status: 'generating' } })
    }

    // 单商机报告
    if (!report.opportunity) {
      return res.status(400).json({ code: 400, message: '商机已不存在' })
    }

    const opp = await Opportunity.findByPk(report.opportunityId, {
      include: [
        { model: ProgressHistory, as: 'progressHistory' },
        { model: Comment, as: 'comments', include: [{ model: User, as: 'creator', attributes: ['name'] }] },
        { model: User, as: 'owner', attributes: ['name', 'employeeId'] },
      ],
    })

    await report.update({ status: 'generating', errorMessage: null })

    generateReportInBackground(report, opp).catch(err => {
      console.error('[aiReports] retry error:', err)
    })

    res.json({ code: 0, data: { id: report.id, status: 'generating' } })
  } catch (error) {
    console.error('[aiReports] retry error:', error)
    res.status(500).json({ code: 500, message: '重试失败' })
  }
})

// GET /api/ai-reports/:id/download - 下载 HTML
router.get('/:id/download', authMiddleware, async (req, res) => {
  try {
    const report = await AIReport.findOne({
      where: { id: req.params.id, deletedAt: null },
    })
    if (!report) return res.status(404).json({ code: 404, message: '报告不存在' })

    let html = report.htmlContent || '<p>报告内容为空</p>'
    // 内联 ECharts：报告模板引用绝对路径 /assets/echarts.min.js，
    // 本地用 file:// 打开下载文件时会加载失败导致图表空白，此处内联使其自包含
    const echartsPath = path.join(__dirname, '..', '..', '..', 'client', 'dist', 'assets', 'echarts.min.js')
    if (fs.existsSync(echartsPath)) {
      const echartsJs = fs.readFileSync(echartsPath, 'utf-8').replace(/<\/script>/g, '<\\/script>')
      html = html.replace('<script src="/assets/echarts.min.js"></script>', `<script>${echartsJs}</script>`)
    }

    res.setHeader('Content-Type', 'text/html; charset=utf-8')
    res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(report.title)}.html"`)
    res.send(html)
  } catch (error) {
    res.status(500).json({ code: 500, message: '下载失败' })
  }
})

export default router
