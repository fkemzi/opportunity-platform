// 重点商机 Excel 导出服务 — 供 OpenClaw 分析使用
import ExcelJS from 'exceljs'
import dayjs from 'dayjs'
import { Opportunity } from '../models/index.js'

const LEVEL_LABELS = { S: '公司级', A: '事业部级', B: '大区级', C: '其它' }

/**
 * 导出重点商机到 Excel 文件
 * @param {string} outputPath - 输出文件路径
 * @returns {Promise<{path: string, count: number}>}
 */
export async function exportKeyOpportunities(outputPath) {
  const rows = await Opportunity.findAll({
    where: { type: 'key', status: 1 },
    order: [['level', 'ASC'], ['predictedAmount', 'DESC']],
    raw: true,
  })

  const workbook = new ExcelJS.Workbook()
  const sheet = workbook.addWorksheet('重点商机')

  // 列定义
  sheet.columns = [
    { header: '序号', key: 'index', width: 6 },
    { header: '商机名称', key: 'name', width: 28 },
    { header: '客户名称', key: 'customerName', width: 22 },
    { header: '级别', key: 'level', width: 10 },
    { header: '商机阶段', key: 'stage', width: 22 },
    { header: '预计签约金额(元)', key: 'predictedAmount', width: 16 },
    { header: '预计毛利(元)', key: 'profit', width: 14 },
    { header: '大区', key: 'region', width: 12 },
    { header: '省份', key: 'province', width: 10 },
    { header: '地市', key: 'city', width: 10 },
    { header: '客户经理', key: 'ownerName', width: 10 },
    { header: '售前负责人', key: 'presalesOwner', width: 12 },
    { header: '客户类型', key: 'customerType', width: 10 },
    { header: '客户级别', key: 'customerLevel', width: 10 },
    { header: '客户阶段', key: 'customerStage', width: 14 },
    { header: '公司类别', key: 'companyCategory', width: 12 },
    { header: '一级行业', key: 'level1Industry', width: 14 },
    { header: '重点商机类型', key: 'keyType', width: 14 },
    { header: '重点商机健康度', key: 'keyHealth', width: 14 },
    { header: '签约把握度', key: 'contractConfidence', width: 12 },
    { header: '签收把握度', key: 'receiveConfidence', width: 12 },
    { header: '运营商项目类型', key: 'operatorProjectType', width: 14 },
    { header: '最新进展', key: 'currentProgress', width: 30 },
    { header: '商机编码', key: 'opportunityCode', width: 16 },
    { header: '最近更新时间', key: 'updatedAt', width: 18 },
  ]

  // 标题行样式
  const headerRow = sheet.getRow(1)
  headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 }
  headerRow.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF1A5C9E' },
  }
  headerRow.alignment = { vertical: 'middle', horizontal: 'center' }
  headerRow.height = 24

  // 数据行
  rows.forEach((row, i) => {
    const r = sheet.addRow({
      index: i + 1,
      name: row.name || '',
      customerName: row.customerName || '',
      level: LEVEL_LABELS[row.level] || row.level || '',
      stage: row.stage || '',
      predictedAmount: Number(row.predictedAmount) || 0,
      profit: Number(row.profit) || 0,
      region: row.region || '',
      province: row.province || '',
      city: row.city || '',
      ownerName: row.ownerName || row.ownerId || '',
      presalesOwner: row.presalesOwner || '',
      customerType: row.customerType || '',
      customerLevel: row.customerLevel || '',
      customerStage: row.customerStage || '',
      companyCategory: row.companyCategory || '',
      level1Industry: row.level1Industry || '',
      keyType: row.keyType || '',
      keyHealth: row.keyHealth || '',
      contractConfidence: row.contractConfidence || '',
      receiveConfidence: row.receiveConfidence || '',
      operatorProjectType: row.operatorProjectType || '',
      currentProgress: row.currentProgress || '',
      opportunityCode: row.opportunityCode || '',
      updatedAt: row.updatedAt ? dayjs(row.updatedAt).format('YYYY-MM-DD HH:mm') : '',
    })

    // 金额列右对齐、千分位
    r.getCell('predictedAmount').numFmt = '#,##0.00'
    r.getCell('profit').numFmt = '#,##0.00'

    // 级别列颜色标记
    const levelCell = r.getCell('level')
    if (row.level === 'S') levelCell.font = { color: { argb: 'FFF5222D' }, bold: true }
    else if (row.level === 'A') levelCell.font = { color: { argb: 'FFFA8C16' }, bold: true }
  })

  // 冻结首行
  sheet.views = [{ state: 'frozen', ySplit: 1 }]

  // 自动筛选
  sheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: rows.length + 1, column: sheet.columns.length },
  }

  await workbook.xlsx.writeFile(outputPath)

  return { path: outputPath, count: rows.length }
}
