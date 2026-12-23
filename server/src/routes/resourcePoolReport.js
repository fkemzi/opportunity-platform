// 资源池商机大盘分析报告路由
// 实现：构建 DATA → 注入模板 → 返回 HTML
import { Router } from 'express'
import { buildReportData } from '../services/reportDataBuilder.js'
import { inlineEcharts } from '../utils/echartsAsset.js'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const router = Router()
const templatePath = path.join(__dirname, '..', 'templates', 'resourcePoolReport.html')

/**
 * GET /api/resource-pool-report
 * 生成并返回完整的商机大盘分析 HTML 报告
 */
router.get('/', async (req, res) => {
  try {
    const template = fs.readFileSync(templatePath, 'utf-8')
    const data = await buildReportData()
    // 内联 ECharts：模板引用 /assets/echarts.min.js，离线打开时该路径不可达
    const html = inlineEcharts(template.replace('__DATA_PLACEHOLDER__', JSON.stringify(data)))
    res.setHeader('Content-Type', 'text/html; charset=utf-8')
    res.send(html)
  } catch (err) {
    console.error('[ResourcePoolReport] 生成报告失败:', err.message)
    res.status(500).json({ error: '报告生成失败', message: err.message })
  }
})

export default router
