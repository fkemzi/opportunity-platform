import express from 'express'
import multer from 'multer'
import path from 'path'
import fs from 'fs'
import ExcelJS from 'exceljs'
import { v4 as uuidv4 } from 'uuid'
import { Op } from 'sequelize'
import { Opportunity, User } from '../models/index.js'
import { authMiddleware } from '../middlewares/auth.js'
import { sequelize } from '../config/database.js'
import { createBatch, importToReviewPool } from '../services/importService.js'

const router = express.Router()

// ========== Multer 配置 ==========
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = process.env.UPLOAD_DIR || './uploads'
    if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true })
    cb(null, uploadDir)
  },
  filename: (req, file, cb) => {
    cb(null, `import_${Date.now()}${path.extname(file.originalname)}`)
  },
})
const upload = multer({
  storage,
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase()
    cb(null, ext === '.xlsx' || ext === '.xls')
  },
  limits: { fileSize: 10 * 1024 * 1024 },
})

// ========== 字段映射定义（覆盖标准模板 + CRM 导出所有字段） ==========
const FIELD_MAPPING = {
  // 标准模板字段
  '商机名称*': 'name',
  客户名称: 'customerName',
  '客户名称*': 'customerName',
  大区: 'region',
  省份: 'province',
  地市: 'city',
  区县: 'district',
  '预测金额(万元)*': 'predictedAmount',
  '预测金额(元)*': 'predictedAmount',
  预计金额: 'predictedAmount',
  '毛利(万元)': 'profit',
  '毛利(元)': 'profit',
  毛利: 'profit',
  关联产品: 'products',
  '关联产品*': 'products',
  '项目阶段*': 'stage',
  项目阶段: 'stage',
  所属人: 'ownerName',
  '所属人(姓名)': 'ownerName',
  负责人: 'ownerName',
  客户经理: 'ownerName',
  主责售前: 'presalesOwner',
  '主责售前(姓名)': 'presalesOwner',
  解决方案经理: 'presalesOwner',
  签单预测: 'expectedCloseDate',
  '项目级别*': 'level',
  项目级别: 'level',
  最新进展: 'currentProgress',
  下一步计划: 'nextPlan',
  项目风险: 'projectRisk',
  风险描述: 'riskDescription',
  风险应对措施: 'riskMeasures',
  产品类型: 'productType',
  // CRM导出字段（存活商机导出格式，62列）
  ID: 'crmId',
  商机ID: 'crmId',
  商机名称: 'name',
  商机编码: 'opportunityCode',
  项目编号: 'opportunityCode',
  '客户名称（商机来源客户）': 'customerName',
  最终用户: 'finalUser',
  最终用户选择: 'finalUserSelect',
  省份: 'province',
  地市: 'city',
  部门: 'region',
  客户类型: 'customerType',
  客户级别: 'customerLevel',
  公司类别: 'companyCategory',
  客户阶段: 'customerStage',
  商机阶段: 'stage',
  大单阶段: 'bidDealStage',
  上月阶段: 'lastMonthStage',
  上季度阶段: 'lastQuarterStage',
  预计签约金额: 'predictedAmount',
  签单预测金额: 'predictedAmount',
  预计税后毛利: 'profit',
  预估项目总毛利: 'projectTotalProfit',
  项目总毛利: 'projectTotalProfit',
  预计签约日期: 'expectedCloseDate',
  预计签收日期: 'expectedSignDate',
  最新跟进日期: 'crmFollowDate',
  CRM最新跟进日期: 'crmFollowDate',
  最新状态日期: 'crmFollowDate',
  未跟进天数: 'unfollowedDays',
  签收把握度: 'receiveConfidence',
  签约把握度: 'contractConfidence',
  合同把握度: 'contractConfidence',
  运营商项目类型: 'operatorProjectType',
  一级行业: 'level1Industry',
  是否大单项目: 'isBigDeal',
  是否已转合同: 'isContracted',
  是否纯合作业务: 'isPureCooperation',
  预计签约方式: 'contractMethod',
  客户预算是否批复: 'budgetApproved',
  商机途径: 'opportunitySource',
  主要竞争对手: 'competitors',
  客户需求描述: 'requirementScenario',
  客户是否中标: 'customerWon',
  共享协作人: 'sharedPerson',
  大单进展: 'bigDealProgress',
  重点商机标记: 'keyFlag',
  重点商机级别: 'keyType',
  重点商机等级: 'keyType',
  CRM重点商机标记: 'crmKeyFlag',
  重点商机类型: 'keyType',
  重点商机健康度: 'keyHealth',
  健康度判断依据: 'healthBasis',
  输单原因: 'loseDescription',
  输单描述: 'loseDescription',
  输单日期: 'loseDate',
  年: 'yearValue',
  季度: 'quarter',
  月: 'monthValue',
  创建日期: 'createDate',
  商机获取日期: 'opportunityDate',
  商机提供者: 'opportunityProvider',
  当前支持度: 'currentSupport',
  组织类别: 'orgCategory',
  商机状态: 'crmStatus',
}
const STAGE_MAPPING = {
  发现: '1-发现商机',
  需求调研: '2-参与客户需求调研',
  方案编写: '3-参与客户方案编写',
  投标: '4-参与客户投标',
  合同签订: '5-客户合同签订',
  立项: '6-项目立项',
  采购: '7-采购',
  赢单: '赢单',
  输单: '输单',
  '1-发现商机': '1-发现商机',
  '2-参与客户需求调研': '2-参与客户需求调研',
  '3-参与客户方案编写': '3-参与客户方案编写',
  '4-参与客户投标': '4-参与客户投标',
  '5-客户合同签订': '5-客户合同签订',
  '6-项目立项': '6-项目立项',
  '7-采购': '7-采购',
}

const LEVEL_VALUES = ['S', 'A', 'B', 'C']
const LEVEL_MAPPING = { S级: 'S', A级: 'A', B级: 'B', C级: 'C', S: 'S', A: 'A', B: 'B', C: 'C' }

// ========== 文件名编码修复 ==========
// 浏览器上传中文文件名时，部分系统下 latin1 → UTF-8 转换乱码
function decodeFileName(name) {
  if (!name) return name
  try {
    const buf = Buffer.from(name, 'binary')
    const decoded = buf.toString('utf8')
    // 如果解码后无乱码字符(�)，则用解码结果
    if (!decoded.includes('\uFFFD')) return decoded
  } catch {}
  return name
}

// ========== 导入日志存储目录 ==========
const LOG_DIR = path.join(process.cwd(), 'import_logs')
if (!fs.existsSync(LOG_DIR)) fs.mkdirSync(LOG_DIR, { recursive: true })

function getLogFilePath() {
  return path.join(LOG_DIR, 'import_logs.json')
}

function readLogs() {
  try {
    const p = getLogFilePath()
    return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf-8')) : []
  } catch {
    return []
  }
}

function writeLogs(logs) {
  fs.writeFileSync(getLogFilePath(), JSON.stringify(logs, null, 2))
}

// ========== 辅助函数 ==========

// 解析 Excel 文件
async function parseExcel(filePath) {
  const workbook = new ExcelJS.Workbook()
  await workbook.xlsx.readFile(filePath)
  const worksheet = workbook.getWorksheet(1)

  const headers = []
  worksheet.getRow(1).eachCell(cell => headers.push(cell.value ? String(cell.value).trim() : ''))

  const rows = []
  worksheet.eachRow((row, rowIndex) => {
    if (rowIndex === 1) return
    const rowData = {}
    let hasValue = false
    row.eachCell((cell, colIndex) => {
      const header = headers[colIndex - 1]
      if (header) {
        let val = cell.value
        // 日期单元格格式化为 YYYY-MM-DD，避免 Date.toString() 产生的非法日期字符串
        if (val instanceof Date && !isNaN(val.getTime())) {
          val = val.toISOString().slice(0, 10)
        } else if (val instanceof Date) {
          val = '' // 无效日期（如 NaN Date）视为空，避免传 'Invalid date' 到 MySQL
        }
        // 字符串也可能包含非法日期字面量，统一过滤
        if (typeof val === 'string') {
          const trimmed = val.trim()
          if (/invalid\s*date/i.test(trimmed) || trimmed === 'NaN' || trimmed === 'null' || trimmed === 'undefined') {
            val = ''
          }
        }
        if (val !== null && val !== undefined && val !== '') {
          rowData[header] = String(val).trim()
          hasValue = true
        } else {
          rowData[header] = ''
        }
      }
    })
    if (hasValue) rows.push(rowData)
  })

  return { headers, rows, totalRows: rows.length }
}

// 自动识别字段映射
function autoMapFields(headers) {
  const mapping = {}
  const unmapped = []
  headers.forEach(h => {
    if (FIELD_MAPPING[h]) {
      mapping[h] = FIELD_MAPPING[h]
    } else {
      unmapped.push(h)
    }
  })
  return { mapping, unmapped }
}

// 转换单行数据
function convertRow(row, mapping, importType) {
  const data = { type: importType, status: 1 }
  const fieldMap = {}

  // 反向映射：systemField -> [excelHeaders]
  Object.entries(mapping).forEach(([excelHeader, systemField]) => {
    if (!fieldMap[systemField]) fieldMap[systemField] = []
    fieldMap[systemField].push(excelHeader)
  })

  const resolveValue = systemField => {
    // 优先通过 mapping 查，mapping 为空时直接从 row 中取值
    const headers = fieldMap[systemField]
    if (headers && headers.length > 0) {
      for (const h of headers) {
        if (row[h] && row[h] !== '') return row[h]
      }
    }
    // 降级：直接使用 systemField 作为 key 从 row 中取值
    if (row[systemField] && row[systemField] !== '') return row[systemField]
    return undefined
  }

  const val = field => resolveValue(field)

  // === 基本标识字段 ===
  data.name = val('name')
  data.customerName = val('customerName')
  data.opportunityCode = val('opportunityCode') || ''
  data.crmId = null
  const crmIdRaw = val('crmId')
  if (crmIdRaw && !isNaN(Number(String(crmIdRaw).replace(/[^0-9-]/g, '')))) {
    data.crmId = parseInt(String(crmIdRaw).replace(/[^0-9-]/g, ''), 10)
  }

  // === 金额字段 ===
  const parseNum = (raw) => {
    if (!raw) return 0
    const n = parseFloat(String(raw).replace(/[^0-9.-]/g, ''))
    return isNaN(n) ? 0 : n
  }
  data.predictedAmount = parseNum(val('predictedAmount'))
  data.profit = parseNum(val('profit'))
  data.projectTotalProfit = parseNum(val('projectTotalProfit'))

  // === 地域字段 ===
  data.region = val('region') || ''
  data.province = val('province') || ''
  data.city = val('city') || ''
  data.district = val('district') || ''

  // === 人员字段 ===
  data.ownerName = val('ownerName') || ''
  data.presalesOwner = val('presalesOwner') || ''
  data.solutionManager = val('solutionManager') || ''
  data.sharedPerson = val('sharedPerson') || ''

  // === 阶段/级别字段 ===
  const stage = val('stage') || val('customerStage')
  data.stage = STAGE_MAPPING[stage] || stage || '1-发现商机'
  data.customerStage = val('customerStage') || ''
  data.bigDealStage = val('bigDealStage') || ''
  data.lastMonthStage = val('lastMonthStage') || ''
  data.lastQuarterStage = val('lastQuarterStage') || ''

  // 级别：优先取"项目级别"，若不存在则降级取"客户级别"值
  const level = val('level') || val('customerLevel')
  data.level = LEVEL_MAPPING[level] || (LEVEL_VALUES.includes(level) ? level : 'C')

  // === 产品/竞争字段 ===
  data.products = val('products') || val('productType') || ''
  data.productType = val('productType') || ''
  data.competitors = val('competitors') || ''

  // === 进度/计划字段 ===
  data.currentProgress = val('currentProgress') || ''
  data.nextPlan = val('nextPlan') || ''
  data.bigDealProgress = val('bigDealProgress') || ''

  // === 风险字段 ===
  data.projectRisk = val('projectRisk') || '无风险'
  data.riskDescription = val('riskDescription') || ''
  data.riskMeasures = val('riskMeasures') || ''

  // === 客户信息 ===
  data.customerType = val('customerType') || ''
  data.customerLevel = val('customerLevel') || val('customerLevelAlt') || ''
  data.companyCategory = val('companyCategory') || ''
  data.finalUser = val('finalUser') || val('finalUserSelect') || ''
  data.level1Industry = val('level1Industry') || ''

  // === 日期字段（DATEONLY 必须传 null 而不是 ''，否则 MySQL 报 Invalid date） ===
  const sanitizeDate = (v) => {
    if (!v) return null
    if (v instanceof Date) return isNaN(v.getTime()) ? null : v.toISOString().slice(0, 10)
    const s = String(v).trim()
    // 各种非法日期值统一过滤（大小写不敏感）
    if (!s || /^\s*$/.test(s) || /invalid\s*date/i.test(s) || s === 'NaN' || s === 'null' || s === 'undefined') return null
    return s
  }
  data.expectedCloseDate = sanitizeDate(val('expectedCloseDate'))
  data.expectedSignDate = sanitizeDate(val('expectedSignDate'))
  data.opportunityDate = sanitizeDate(val('opportunityDate'))
  data.createDate = sanitizeDate(val('createDate'))

  // crmFollowDate 优先级: 最新跟进日期 > 最新状态日期 > CRM最新跟进日期
  const crmDateHeaders = fieldMap['crmFollowDate'] || []
  const preferredDateOrder = ['最新跟进日期', '最新状态日期', 'CRM最新跟进日期']
  data.crmFollowDate = undefined
  for (const h of preferredDateOrder) {
    if (crmDateHeaders.includes(h) && row[h] && row[h] !== '') {
      data.crmFollowDate = row[h]
      break
    }
  }
  if (!data.crmFollowDate) {
    data.crmFollowDate = sanitizeDate(val('crmFollowDate'))
  }

  // === 业务属性 ===
  data.operatorProjectType = val('operatorProjectType') || ''
  data.opportunitySource = val('opportunitySource') || ''
  data.requirementScenario = val('requirementScenario') || ''
  data.contractPath = val('contractPath') || val('contractMethod') || ''
  data.contractConfidence = val('contractConfidence') || ''
  data.receiveConfidence = val('receiveConfidence') || ''
  data.isPureCooperation = val('isPureCooperation') === '是' ? 1 : 0
  data.budgetApproved = val('budgetApproved') || ''
  data.customerWon = val('customerWon') === '是' ? 1 : (val('customerWon') === '无需' ? 2 : 0)
  data.isBigDeal = val('isBigDeal') === '是' ? 1 : (val('isBigDeal') === '1' ? 1 : 0)
  data.isContracted = val('isContracted') === '是' ? 1 : 0
  data.opportunityProvider = val('opportunityProvider') || ''
  data.currentSupport = val('currentSupport') || ''
  data.orgCategory = val('orgCategory') || ''

  // === 重点商机标记 ===
  data.keyFlag = val('keyFlag') === '是' ? 1 : 0
  data.keyType = val('keyType') || ''
  data.crmKeyFlag = val('crmKeyFlag') || ''
  data.keyHealth = val('keyHealth') || ''
  data.healthBasis = val('healthBasis') || ''

  // === 输单信息 ===
  data.loseDescription = val('loseDescription') || val('closeReason') || ''
  data.loseDate = sanitizeDate(val('loseDate'))

  // === 时间维度 ===
  data.yearValue = val('yearValue') || ''
  data.quarter = val('quarter') || ''
  data.monthValue = val('monthValue') || ''
  data.unfollowedDays = parseInt(val('unfollowedDays')) || 0

  // === 其他 ===
  data.department = val('department') || val('region') || ''
  data.crmStatus = val('crmStatus') || ''

  return data
}

// ========== API 端点 ==========

/**
 * 预览：上传 Excel 并解析，返回预览数据和自动映射
 * POST /api/import/preview?type=key|normal
 */
router.post('/preview', authMiddleware, upload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ code: 400, message: '请上传 Excel 文件' })

    const importType = req.query.type || 'key'
    const { headers, rows, totalRows } = await parseExcel(req.file.path)

    // 自动识别字段映射
    const { mapping, unmapped } = autoMapFields(headers)

    // 清理临时文件
    try {
      fs.unlinkSync(req.file.path)
    } catch {}

    res.json({
      code: 0,
      data: {
        fileName: decodeFileName(req.file.originalname),
        headers,
        rows,
        totalRows,
        mapping,
        unmapped,
        importType,
        mode: unmapped.length > headers.length / 2 ? 'unknown' : 'standard',
      },
    })
  } catch (error) {
    console.error('导入预览失败:', error)
    res.status(500).json({ code: 500, message: '导入预览失败: ' + error.message })
  }
})

/**
 * 冲突检测：验证导入数据，返回问题行清单
 * POST /api/import/validate
 */
router.post('/validate', authMiddleware, async (req, res) => {
  try {
    const { rows, mapping, importType = 'key' } = req.body
    if (!rows || !Array.isArray(rows) || rows.length === 0) {
      return res.status(400).json({ code: 400, message: '请提供待验证的导入数据' })
    }

    // 查询已有商机（用于重复检测，按 importType 隔离）
    // 重点商机导入只比对重点商机，普通商机导入只比对普通商机
    const existingWhere = { status: 1, hideFromNormalList: { [Op.ne]: 1 } }
    if (importType) {
      existingWhere.type = importType
    }
    const existingOpps = await Opportunity.findAll({
      where: existingWhere,
      attributes: ['id', 'name', 'customerName', 'type', 'crmId'],
    })

    // 逐行检测
    const issues = []
    let validCount = 0,
      warningCount = 0,
      errorCount = 0

    rows.forEach(row => {
      const rowIssues = []

      // 1. 必填字段检查
      const name = row['商机名称'] || row['商机名称*'] || ''
      const customer = row['客户名称'] || row['客户名称*'] || row['客户名称（商机来源客户）'] || ''
      if (!name) rowIssues.push({ type: 'error', field: '商机名称', message: '商机名称不能为空' })
      if (!customer) rowIssues.push({ type: 'warning', field: '客户名称', message: '客户名称为空，建议补充' })

      // 2. 金额格式检查
      const amount = row['预测金额(万元)*'] || row['预计签约金额'] || row['预计金额'] || ''
      if (amount) {
        const num = parseFloat(amount.replace(/[^0-9.-]/g, ''))
        if (isNaN(num) || num < 0) rowIssues.push({ type: 'error', field: '金额', message: `金额格式异常: ${amount}` })
      } else {
        rowIssues.push({ type: 'warning', field: '金额', message: '金额为空，导入后将显示为 0' })
      }

      // 3. 阶段值检查
      const stage = row['项目阶段*'] || row['商机阶段'] || row['项目阶段'] || ''
      if (stage && !STAGE_MAPPING[stage]) {
        rowIssues.push({ type: 'warning', field: '阶段', message: `未识别的阶段值: ${stage}，将原值导入` })
      }

      // 4. 级别值检查
      // 重点商机级别列已映射为 keyType（中文：公司级/事业部级/...），不再作为 level 校验
      // 仍然校验项目级别列的内容是否是合法的 S/A/B/C
      const level = row['项目级别*'] || row['项目级别'] || ''
      const mappedLevel = LEVEL_MAPPING[level] || level
      if (level && !LEVEL_VALUES.includes(mappedLevel)) {
        rowIssues.push({ type: 'warning', field: '级别', message: `未识别的级别值: ${level}，将设为默认值 C` })
      }

      // 5. 重复检测（优先按 CRM ID，回退按 name+customerName）
      const rowCrmIdRaw = row['CRM商机ID'] || row['商机ID'] || row['ID'] || ''
      const rowCrmId = rowCrmIdRaw ? parseInt(String(rowCrmIdRaw).replace(/[^0-9-]/g, ''), 10) : null
      const rowCrmValid = rowCrmId && !Number.isNaN(rowCrmId)

      if (rowCrmValid || (name && customer)) {
        const dup = existingOpps.find(o => {
          // 优先按 CRM ID 匹配
          if (rowCrmValid && o.crmId === rowCrmId) return true
          // 回退按 name+customerName 匹配
          if (
            name &&
            customer &&
            o.name &&
            o.customerName &&
            o.name.toLowerCase() === name.toLowerCase() &&
            o.customerName.toLowerCase() === customer.toLowerCase()
          )
            return true
          return false
        })
        if (dup) {
          const matchKey = rowCrmValid && dup.crmId === rowCrmId ? `CRM ID ${rowCrmId}` : `名称「${name}」`
          rowIssues.push({
            type: 'warning',
            field: '重复',
            message: `与已有商机 ${matchKey} 重复 (ID: ${dup.id})，导入后将覆盖更新`,
          })
        }
      }

      if (rowIssues.length > 0) issues.push(rowIssues)
      const hasError = rowIssues.some(i => i.type === 'error')
      if (hasError) errorCount++
      else if (rowIssues.some(i => i.type === 'warning')) warningCount++
      else validCount++
    })

    res.json({
      code: 0,
      data: {
        summary: { total: rows.length, valid: validCount, warnings: warningCount, errors: errorCount },
        issues,
        allValid: errorCount === 0,
      },
    })
  } catch (error) {
    console.error('导入验证失败:', error)
    res.status(500).json({ code: 500, message: '导入验证失败: ' + error.message })
  }
})

/**
 * 执行导入
 * POST /api/import/execute
 * Body: { rows, mapping, importType, conflictStrategy: 'skip'|'overwrite'|'mark' }
 */
router.post('/execute', authMiddleware, async (req, res) => {
  try {
    const { rows, mapping, importType = 'key', conflictStrategy = 'overwrite' } = req.body
    const { userId, userName } = req.user || {}

    if (!rows || !Array.isArray(rows) || rows.length === 0) {
      return res.status(400).json({ code: 400, message: '没有可导入的数据' })
    }

    // 如果是普通商机导入，先备份
    if (importType === 'normal') {
      const projectRoot = path.join(process.cwd(), '..')
      const backupDir = path.join(projectRoot, 'uploads', 'import_backup')
      if (!fs.existsSync(backupDir)) fs.mkdirSync(backupDir, { recursive: true })
    }

    // 查询已有商机（用于冲突处理，按 importType 隔离）
    // 重点商机导入只比对 type='key' 的数据，不涉及普通商机
    const existingWhere = { status: 1, hideFromNormalList: { [Op.ne]: 1 } }
    if (importType) {
      existingWhere.type = importType
    }
    const existingOpps = await Opportunity.findAll({
      where: existingWhere,
      attributes: ['id', 'name', 'customerName', 'type', 'crmId'],
    })

    // 查询所有用户（按姓名映射 owner）
    const allUsers = await User.findAll({ attributes: ['id', 'name'] })

    const results = { success: 0, skipped: 0, overwritten: 0, closed: 0, closedSamples: [], errors: [] }
    const now = new Date()

    // 逐行导入（事务包裹）
    const t = await sequelize.transaction()

    try {
      for (let i = 0; i < rows.length; i++) {
        const row = rows[i]
        try {
          // 转换数据
          const data = convertRow(row, mapping, importType)
          if (!data.name) {
            results.skipped++
            continue
          }

          // 查找 owner
          if (data.ownerName) {
            const user = allUsers.find(u => u.name === data.ownerName)
            if (user) data.ownerId = user.id
          }

          // 查找重复（优先 CRM ID，回退 name+customerName）
          const dup = existingOpps.find(o => {
            // CRM ID 优先（数值相等）
            if (data.crmId && o.crmId && Number(o.crmId) === Number(data.crmId)) return true
            // 回退按 name+customerName
            if (
              o.name.toLowerCase() === data.name.toLowerCase() &&
              o.customerName &&
              data.customerName &&
              o.customerName.toLowerCase() === data.customerName.toLowerCase()
            )
              return true
            return false
          })

          if (dup) {
            if (conflictStrategy === 'skip') {
              results.skipped++
              continue
            }
            // overwrite: 更新已有商机
            await Opportunity.update(data, {
              where: { id: dup.id },
              transaction: t,
            })
            results.overwritten++
            // 更新 existingOpps 中这条记录的类型
            dup.type = importType
          } else {
            // 新建
            data.id = uuidv4()
            data.createdBy = userId || 'system'
            data.promotedBy = 'import'
            data.promotedAt = now
            data.importedAt = now
            await Opportunity.create(data, { transaction: t })
            results.success++
          }
        } catch (rowErr) {
          results.errors.push({ row: i + 1, message: rowErr.message })
        }
      }

      await t.commit()

      // 如果是普通商机导入，关闭未在导入数据中出现的商机
      if (importType === 'normal' && rows.length > 0) {
        console.log(`[导入关闭] 触发条件: importType=normal, rows.length=${rows.length}`)
        try {
          // 收集导入数据中的商机标识 (name+customerName 去重，trim 去除空格)
          const importedKeys = new Set()
          const importedCrmIds = new Set()

          for (const row of rows) {
            const data = convertRow(row, mapping, importType)
            if (data.name) {
              importedKeys.add(((data.name || '').trim() + '|' + (data.customerName || '').trim()).toLowerCase())
            }
            if (data.crmId) {
              importedCrmIds.add(Number(data.crmId))
            }
          }

          // 保护：如果导入数据的映射没有解析出任何 name，不执行关闭（避免误关全部）
          if (importedKeys.size === 0 && importedCrmIds.size === 0) {
            console.warn('[导入关闭] 未能从导入数据中解析出任何商机标识，跳过关闭操作')
          } else {
            // 查找所有活跃的普通商机
            const allNormalOpps = await Opportunity.findAll({
              where: { type: 'normal', status: 1 },
              attributes: ['id', 'name', 'customerName', 'crmId'],
            })

            // 过滤出不在导入数据中的商机
            const toClose = allNormalOpps.filter(o => {
              const dbName = (o.name || '').trim()
              const dbCustomer = (o.customerName || '').trim()
              const key = (dbName + '|' + dbCustomer).toLowerCase()
              const inByName = importedKeys.has(key)
              const inByCrmId = o.crmId && importedCrmIds.has(Number(o.crmId))
              return !inByName && !inByCrmId
            })

            // 标记为关闭
            if (toClose.length > 0) {
              console.log(`[导入关闭] 关闭 ${toClose.length} 条未在导入数据中出现的商机`)
              await Opportunity.update(
                { status: 0, closeReason: '导入覆盖 - 新表格中不存在此商机' },
                { where: { id: toClose.map(o => o.id) } }
              )
              results.closed = toClose.length
              // 同时返回被关闭的商机示例（最多 10 条）
              results.closedSamples = toClose.slice(0, 10).map(o => ({
                name: o.name,
                customerName: o.customerName,
              }))
            } else {
              // 如果为 0，打印调试信息以排查问题
              console.log(`[导入关闭] 已导入 ${importedKeys.size} 个唯一商机（CRM ID: ${importedCrmIds.size} 个），数据库中 ${allNormalOpps.length} 条活跃商机，无需关闭`)
            }
          }
        } catch (closeErr) {
          // 关闭操作失败不应影响导入结果，只记录警告
          console.warn('[导入关闭] 关闭旧商机失败:', closeErr.message, closeErr.stack)
        }
      }
    } catch (txErr) {
      await t.rollback()
      throw txErr
    }

    // 记录导入日志
    const logs = readLogs()
    logs.unshift({
      id: uuidv4().slice(0, 8),
      timestamp: now.toISOString(),
      type: importType,
      operator: userName || 'system',
      fileName: req.body.fileName || '',
      totalRows: rows.length,
      success: results.success,
      skipped: results.skipped,
      overwritten: results.overwritten,
      errors: results.errors.length,
      conflictStrategy,
    })
    // 只保留最近 50 条
    if (logs.length > 50) logs.length = 50
    writeLogs(logs)

    res.json({
      code: 0,
      data: {
        ...results,
        total: rows.length,
        strategy: conflictStrategy,
        message: `导入完成：新增 ${results.success}，覆盖 ${results.overwritten}，跳过 ${results.skipped}，关闭 ${results.closed}，失败 ${results.errors.length}`,
      },
    })
  } catch (error) {
    console.error('导入执行失败:', error)
    res.status(500).json({ code: 500, message: '导入执行失败: ' + error.message })
  }
})

/**
 * 导入历史日志
 * GET /api/import/logs
 */
router.get('/logs', authMiddleware, async (req, res) => {
  try {
    const logs = readLogs()
    res.json({ code: 0, data: logs })
  } catch (error) {
    console.error('获取导入日志失败:', error)
    res.status(500).json({ code: 500, message: '获取导入日志失败' })
  }
})

/**
 * V2.0 导入执行 — 走复核管线
 * POST /api/import/execute-v2
 * Body: { rows, mapping, fileName }
 *
 * 流程: 创建批次 → 去重 → 写入 review_opportunities 复核池
 */
router.post('/execute-v2', authMiddleware, async (req, res) => {
  try {
    const { rows, mapping, fileName } = req.body
    const { userId, userName } = req.user || {}

    if (!rows || !Array.isArray(rows) || rows.length === 0) {
      return res.status(400).json({ code: 400, message: '没有可导入的数据' })
    }

    // 1. 创建批次
    const batchName = `全量导入_${new Date().toISOString().slice(0, 10)}_${fileName || ''}`
    const batch = await createBatch({
      batchName,
      fileName: fileName || null,
      userId,
    })

    // 2. 转换数据
    const records = rows.map(row => convertRow(row, mapping, 'normal'))

    // 3. 导入复核池 (含去重)
    const result = await importToReviewPool({
      records,
      batchId: batch.id,
      userId,
    })

    // 4. 记录导入日志
    const logs = readLogs()
    logs.unshift({
      id: uuidv4().slice(0, 8),
      timestamp: new Date().toISOString(),
      type: 'v2-review',
      operator: userName || 'system',
      fileName: fileName || '',
      batchId: batch.id,
      totalRows: rows.length,
      success: result.summary.success,
      batchDuplicates: result.summary.batchDuplicates,
      keyDuplicates: result.summary.keyDuplicates,
    })
    if (logs.length > 50) logs.length = 50
    writeLogs(logs)

    res.json({
      code: 0,
      data: {
        batchId: batch.id,
        ...result.summary,
        message: `导入完成：${result.summary.success} 条进入复核池，${result.summary.batchDuplicates} 条同批次重复，${result.summary.keyDuplicates} 条已在重点商机中`,
      },
    })
  } catch (error) {
    console.error('V2 导入执行失败:', error)
    console.error('V2 error type:', typeof error)
    console.error('V2 error stack:', error.stack)
    res.status(500).json({ code: 500, message: '导入执行失败: ' + (error.message || String(error)) })
  }
})

export default router
