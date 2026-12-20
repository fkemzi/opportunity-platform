import express from 'express'
import { Opportunity, User, PromotionLog, ReviewOpportunity, sequelize } from '../models/index.js'
import { v4 as uuidv4 } from 'uuid'
import { Op } from 'sequelize'
import { logOperation } from './operationLog.js'
import { adminMiddleware } from '../middlewares/auth.js'
import dayjs from 'dayjs'
import ExcelJS from 'exceljs'
import multer from 'multer'
import path from 'path'
import fs from 'fs'

const router = express.Router()

// 配置multer用于文件上传
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = process.env.UPLOAD_DIR || './uploads'
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true })
    }
    cb(null, uploadDir)
  },
  filename: (req, file, cb) => {
    cb(null, `normal_import_${Date.now()}${path.extname(file.originalname)}`)
  },
})
const upload = multer({
  storage,
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase()
    if (ext === '.xlsx' || ext === '.xls') {
      cb(null, true)
    } else {
      cb(new Error('只支持Excel文件(.xlsx, .xls)'))
    }
  },
  limits: { fileSize: 10 * 1024 * 1024 },
})

// 获取普通商机列表
router.get('/', async (req, res) => {
  try {
    const { page = 1, pageSize = 50, keyword, stage, ownerId, status, region, province, ownerName, presalesOwner, sortField = 'createdAt', sortOrder = 'DESC' } = req.query

    // status 参数: 默认 1(活跃), 传 'all' 显示全部, 传 '0' 只显示已关闭
    const where = { type: 'normal' }
    if (status === 'all') {
      // 不限制 status
    } else if (status === '0' || status === 0) {
      where.status = 0
    } else {
      where.status = 1 // 默认只显示活跃
    }

    if (keyword) {
      where[Op.and] = where[Op.and] || []
      where[Op.and].push({
        [Op.or]: [{ name: { [Op.like]: `%${keyword}%` } }],
      })
    }
    if (stage) where.stage = stage
    if (ownerId) where.ownerId = ownerId
    if (region) where.region = { [Op.like]: `%${region}%` }
    if (province) where.province = { [Op.like]: `%${province}%` }
    if (ownerName) where.ownerName = { [Op.like]: `%${ownerName}%` }
    if (presalesOwner) where.presalesOwner = { [Op.like]: `%${presalesOwner}%` }

    const { count, rows } = await Opportunity.findAndCountAll({
      where,
      include: [{ model: User, as: 'owner', attributes: ['id', 'name', 'avatar'] }],
      order: [[sortField, sortOrder], ['id', sortOrder]],
      limit: parseInt(pageSize),
      offset: (parseInt(page) - 1) * parseInt(pageSize),
    })

    // 计算总金额（所有数据的总和，不分页）
    const totalAmount = await Opportunity.sum('predictedAmount', { where }) || 0

    // 为每条记录计算税前预估毛利率
    const list = rows.map(opp => {
      const data = opp.toJSON()
      const profit = parseFloat(data.projectTotalProfit || data.profit || 0)
      const amount = parseFloat(data.predictedAmount || 0)
      data.grossMarginRate = amount > 0 ? parseFloat((profit / amount * 100).toFixed(1)) : null
      return data
    })

    res.json({
      code: 0,
      message: 'success',
      data: {
        list,
        total: count,
        totalAmount,
        page: parseInt(page),
        pageSize: parseInt(pageSize),
      },
    })
  } catch (error) {
    console.error('Get normal opportunities error:', error)
    res.status(500).json({ code: 500, message: '获取普通商机列表失败' })
  }
})

// 获取所有大区列表（用于筛选下拉框）
router.get('/regions', async (req, res) => {
  try {
    const regions = await Opportunity.findAll({
      attributes: [[sequelize.fn('DISTINCT', sequelize.col('region')), 'region']],
      where: { type: 'normal' },
      raw: true,
    })
    const list = regions.map(r => r.region).filter(Boolean).sort()
    res.json({ code: 0, message: 'success', data: list })
  } catch (error) {
    console.error('Get regions error:', error)
    res.status(500).json({ code: 500, message: '获取大区列表失败' })
  }
})

/**
 * GET /api/opportunities/normal/owner-names
 * 获取所有客户经理列表（用于筛选下拉框）
 */
router.get('/owner-names', async (req, res) => {
  try {
    const { region } = req.query
    const where = { type: 'normal' }
    // 当传入大区参数时，级联筛选该大区下的客户经理（用于【全部商机列表】筛选联动）
    if (region) where.region = region
    const owners = await Opportunity.findAll({
      attributes: [[sequelize.fn('DISTINCT', sequelize.col('owner_name')), 'ownerName']],
      where,
      raw: true,
    })
    const list = owners.map(r => r.ownerName).filter(Boolean).sort()
    res.json({ code: 0, message: 'success', data: list })
  } catch (error) {
    console.error('获取客户经理列表失败:', error)
    res.status(500).json({ code: 500, message: '获取客户经理列表失败' })
  }
})

/**
 * GET /api/opportunities/normal/presales-names
 * 获取所有主责售前列表（用于筛选下拉框）
 */
router.get('/presales-names', async (req, res) => {
  try {
    const { region } = req.query
    const where = { type: 'normal' }
    // 当传入大区参数时，级联筛选该大区下的主责售前
    if (region) where.region = region
    const presales = await Opportunity.findAll({
      attributes: [[sequelize.fn('DISTINCT', sequelize.col('presales_owner')), 'presalesOwner']],
      where,
      raw: true,
    })
    const list = presales.map(r => r.presalesOwner).filter(Boolean).sort()
    res.json({ code: 0, message: 'success', data: list })
  } catch (error) {
    console.error('获取主责售前列表失败:', error)
    res.status(500).json({ code: 500, message: '获取主责售前列表失败' })
  }
})

// 获取普通商机详情
router.get('/:id([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})', async (req, res) => {
  try {
    const { id } = req.params
    const opportunity = await Opportunity.findByPk(id, {
      where: { type: 'normal' },
      include: [{ model: User, as: 'owner', attributes: ['id', 'name', 'avatar'] }],
    })

    if (!opportunity) {
      return res.status(404).json({ code: 404, message: '商机不存在' })
    }

    res.json({ code: 0, message: 'success', data: opportunity })
  } catch (error) {
    console.error('Get normal opportunity error:', error)
    res.status(500).json({ code: 500, message: '获取商机详情失败' })
  }
})

// 创建普通商机
router.post('/', async (req, res) => {
  try {
    const id = uuidv4()
    const { userId, userName } = req.user || {}
    const now = new Date()
    const beijingTime = new Date(now.getTime() + 8 * 60 * 60 * 1000)

    const opportunity = await Opportunity.create({
      id,
      ...req.body,
      type: 'normal',
      createdBy: userId,
      status: 1,
      importedAt: beijingTime,
      lastOperator: userName,
    })

    await logOperation(
      userId,
      userName,
      'create',
      'normal_opportunity',
      id,
      req.body.name,
      JSON.stringify(req.body),
      req.ip
    )

    res.json({ code: 0, message: '创建成功', data: opportunity })
  } catch (error) {
    console.error('Create normal opportunity error:', error)
    res.status(500).json({ code: 500, message: '创建商机失败' })
  }
})

// 更新普通商机
router.put('/:id([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})', async (req, res) => {
  try {
    const { id } = req.params
    const { userId, userName } = req.user || {}

    const opportunity = await Opportunity.findByPk(id, {
      where: { type: 'normal' },
    })

    if (!opportunity) {
      return res.status(404).json({ code: 404, message: '商机不存在' })
    }

    await opportunity.update({
      ...req.body,
      lastOperator: userName,
    })

    await logOperation(
      userId,
      userName,
      'update',
      'normal_opportunity',
      id,
      opportunity.name,
      JSON.stringify(req.body),
      req.ip
    )

    res.json({ code: 0, message: '更新成功', data: opportunity })
  } catch (error) {
    console.error('Update normal opportunity error:', error)
    res.status(500).json({ code: 500, message: '更新商机失败' })
  }
})

// 删除普通商机
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params
    const { userId, userName } = req.user || {}

    const opportunity = await Opportunity.findByPk(id, {
      where: { type: 'normal' },
    })

    if (!opportunity) {
      return res.status(404).json({ code: 404, message: '商机不存在' })
    }

    await opportunity.destroy({ force: true })

    await logOperation(userId, userName, 'delete', 'normal_opportunity', id, opportunity.name, null, req.ip)

    res.json({ code: 0, message: '删除成功' })
  } catch (error) {
    console.error('Delete normal opportunity error:', error)
    res.status(500).json({ code: 500, message: '删除商机失败' })
  }
})

// 一键清空所有普通商机（仅管理员）
router.post('/clear-all', adminMiddleware, async (req, res) => {
  try {
    const { userId, userName } = req.user || {}

    // 统计删除前的数量
    const totalBefore = await Opportunity.count({ where: { type: 'normal' } })
    if (totalBefore === 0) {
      return res.json({ code: 0, message: '当前没有普通商机', data: { deleted: 0 } })
    }

    // 先取出所有 id 用于日志记录
    const ids = await Opportunity.findAll({ where: { type: 'normal' }, attributes: ['id', 'name'] })

    // 物理删除
    await Opportunity.destroy({ where: { type: 'normal' }, force: true })

    // 记录一条操作日志（聚合）
    await logOperation(
      userId,
      userName,
      'delete_all',
      'normal_opportunity',
      'all',
      `一键清空普通商机，共 ${totalBefore} 条`,
      JSON.stringify({ ids: ids.map(i => i.id), count: totalBefore }),
      req.ip
    )

    res.json({ code: 0, message: `已清空 ${totalBefore} 条普通商机`, data: { deleted: totalBefore } })
  } catch (error) {
    console.error('Clear all normal opportunities error:', error)
    res.status(500).json({ code: 500, message: '清空失败' })
  }
})

// 下载导入模板
router.get('/download-template', async (req, res) => {
  try {
    const workbook = new ExcelJS.Workbook()
    const worksheet = workbook.addWorksheet('商机导入模板')

    const headers = [
      { header: '商机名称*', key: 'name', width: 30 },
      { header: '客户名称*', key: 'customerName', width: 25 },
      { header: '客户经理*', key: 'ownerId', width: 15 },
      { header: '省份', key: 'province', width: 12 },
      { header: '大区', key: 'region', width: 12 },
      { header: '商机阶段*', key: 'stage', width: 20 },
      { header: '预计签约金额(元)*', key: 'predictedAmount', width: 18 },
      { header: '预计税后毛利(元)', key: 'profit', width: 18 },
      { header: '签单预测', key: 'expectedCloseDate', width: 15 },
      { header: '主责售前', key: 'presalesOwner', width: 15 },
      { header: '商机获取日期', key: 'opportunityDate', width: 15 },
      { header: '重点商机级别', key: 'level', width: 12 },
      { header: '客户需求描述', key: 'requirementScenario', width: 30 },
      { header: '主要竞争对手', key: 'competitors', width: 20 },
      { header: '解决方案经理', key: 'solutionManager', width: 15 },
      { header: '最新进展', key: 'currentProgress', width: 30 },
      { header: '预计签约日期', key: 'estimatedSignDate', width: 15 },
    ]

    worksheet.addRow(headers.map(h => h.header))

    worksheet.getRow(1).eachCell(cell => {
      cell.font = { bold: true }
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFE0E0E0' },
      }
      cell.border = {
        top: { style: 'thin' },
        left: { style: 'thin' },
        bottom: { style: 'thin' },
        right: { style: 'thin' },
      }
    })

    // 添加填写说明
    worksheet.addRow([])
    worksheet.addRow(['【填写说明】'])
    worksheet.addRow(['*为必填项'])
    worksheet.addRow(['金额单位:', '元（注意：预计签约金额和预计税后毛利请填写整数，单位为元'])
    worksheet.addRow(['大区选项:', '华东、华南、华北、西北、西南'])
    worksheet.addRow([
      '商机阶段选项:',
      '1-发现商机、2-参与客户需求调研、3-参与客户方案编写、4-参与客户投标、5-客户合同签订、6-项目立项、7-采购、赢单、输单',
    ])
    worksheet.addRow(['签单预测选项:', 'Q1A、Q1B、Q1C、Q2A、Q2B、Q2C、Q3A、Q3B、Q3C、Q4A、Q4B、Q4C、其它'])
    worksheet.addRow(['重点商机级别:', 'S(公司级)、A(事业部级)、B(大区级)、C(其它)'])

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    res.setHeader('Content-Disposition', 'attachment; filename=opportunity_import_template.xlsx')

    await workbook.xlsx.write(res)
    res.end()
  } catch (error) {
    console.error('Download template error:', error)
    res.status(500).json({ code: 500, message: '下载模板失败' })
  }
})

// 导入商机
router.post('/upload-import', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ code: 400, message: '请上传Excel文件' })
    }

    const { userId, userName } = req.user || {}
    const originalFilePath = req.file.path
    const originalFileName = req.file.originalname

    // 创建导入备份目录（在项目根目录）
    const projectRoot = path.join(process.cwd(), '..') // server的父目录即项目根目录
    const backupDir = path.join(projectRoot, 'uploads', 'import_backup')
    if (!fs.existsSync(backupDir)) {
      fs.mkdirSync(backupDir, { recursive: true })
    }

    // 生成带时间戳的备份文件名（精确到分钟）
    const timestamp = dayjs().format('YYYYMMDD_HHmm')
    const ext = path.extname(originalFileName)
    const backupFileName = `import_${timestamp}${ext}`
    const backupFilePath = path.join(backupDir, backupFileName)

    // 复制原文件到备份目录
    fs.copyFileSync(originalFilePath, backupFilePath)
    console.log(`导入文件已备份: ${backupFilePath}`)

    const workbook = new ExcelJS.Workbook()
    await workbook.xlsx.readFile(originalFilePath)
    const worksheet = workbook.getWorksheet(1)

    const headers = []
    worksheet.getRow(1).eachCell(cell => {
      headers.push(cell.value)
    })

    // 支持多种字段名映射（只映射核心兼容字段）
    const fieldMapping = {
      // 核心字段
      商机名称: 'name',
      '商机名称*': 'name',
      客户名称: 'customerName',
      '客户名称*': 'customerName',
      客户经理: 'ownerId',
      所属人: 'ownerId',
      负责人: 'ownerId',
      省份: 'province',
      地市: 'city',
      大区: 'region',
      部门: 'region', // 导入时部门映射为大区
      产品: 'products',
      产品类型: 'products',
      商机阶段: 'stage',
      商机状态: 'stage',
      大单阶段: 'stage',
      预计签约金额: 'predictedAmount',
      '预计签约金额(元)*': 'predictedAmount',
      预计税后毛利: 'profit',
      '预计税后毛利(元)': 'profit',
      毛利: 'profit',
      重点商机级别: 'level',
      主责售前: 'presalesOwner',
      解决方案经理: 'presalesOwner',
      最新进展: 'currentProgress',
      客户类型: 'customerType',
      客户级别: 'customerLevel',
      客户阶段: 'customerStage',
      公司类别: 'companyCategory',
      一级行业: 'level1Industry',
      重点商机类型: 'keyType',
      重点商机健康度: 'keyHealth',
      输单原因: 'closeReason',
      输单描述: 'loseDescription',
      未跟进天数: 'unfollowedDays',
      签收把握度: 'receiveConfidence',
      运营商项目类型: 'operatorProjectType',
      签约把握度: 'contractConfidence',
      商机编码: 'opportunityCode',
      商机ID: 'crmId',
      ID: 'crmId',
      商机获取日期: 'opportunityDate',
      // 以下字段暂不映射，避免类型不兼容
    }

    // 将 Excel 日期单元格转为 YYYY-MM-DD 字符串，避免 Invalid date 错误
    const formatDateCell = (val) => {
      if (val instanceof Date && !isNaN(val.getTime())) {
        return val.toISOString().slice(0, 10)
      }
      if (val instanceof Date) {
        return null // 无效日期视为 null
      }
      // 字面量字符串也可能是非法日期，统一过滤
      if (typeof val === 'string') {
        const s = val.trim()
        // 空值、各种 invalid date 变体、明显非日期格式的值 → null
        if (!s || /invalid\s*date/i.test(s) || s === 'NaN' || s === 'null' || s === 'undefined') {
          return null
        }
        // 纯数字（Excel 序列号日期）→ 不做转换，交由后续处理
        if (/^\d{4,5}$/.test(s)) {
          return null // Excel 序列号无意义，放弃
        }
      }
      return val
    }

    // 阶段映射（与 import.js 保持一致）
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

    // 注：CRM 导出字段过滤统一在 /api/opportunities/export 接口里维护，
    // 这里不再重复定义 excludeFields（避免配置漂移）。

    const results = { success: 0, failed: 0, errors: [] }
    const now = new Date()

    // 设置时区为北京时间 (UTC+8)
    const beijingTime = new Date(now.getTime() + 8 * 60 * 60 * 1000)

    // 先清空普通商机数据（以本次导入为准）
    await Opportunity.destroy({ where: { type: 'normal' } })
    console.log('已清空普通商机数据，准备导入新数据')

    for (let rowNum = 2; rowNum <= worksheet.rowCount; rowNum++) {
      const row = worksheet.getRow(rowNum)

      const rowData = {}
      let isEmptyRow = true

      headers.forEach((header, index) => {
        const key = fieldMapping[header]
        if (key) {
          const cellValue = formatDateCell(row.getCell(index + 1).value)
          if (cellValue !== null && cellValue !== undefined && cellValue !== '') {
            isEmptyRow = false
            rowData[key] = cellValue
          }
        }
      })

      if (isEmptyRow) {
        continue
      }

      // 不校验必填字段，直接导入

      // 处理金额字段（支持带逗号的数字）
      if (rowData.predictedAmount) {
        rowData.predictedAmount = parseFloat(String(rowData.predictedAmount).replace(/,/g, '')) || 0
      }
      if (rowData.profit) {
        rowData.profit = parseFloat(String(rowData.profit).replace(/,/g, '')) || 0
      }

      // 处理level字段，确保只取第一个字符（S/A/B/C）
      if (rowData.level) {
        const levelStr = String(rowData.level).trim()
        rowData.level = levelStr.charAt(0).toUpperCase()
        if (!['S', 'A', 'B', 'C'].includes(rowData.level)) {
          rowData.level = 'C'
        }
      }

      // 处理阶段映射
      if (rowData.stage) {
        const stageStr = String(rowData.stage).trim()
        rowData.stage = STAGE_MAPPING[stageStr] || stageStr || '1-发现商机'
      }

      // 截断超长字段
      if (rowData.keyType) {
        rowData.keyType = String(rowData.keyType).substring(0, 50)
      }
      if (rowData.keyHealth) {
        rowData.keyHealth = String(rowData.keyHealth).substring(0, 50)
      }

      // 清洗所有日期/类日期字段：将非法值转为 null
      const DATE_FIELDS = ['opportunityDate', 'expectedCloseDate', 'expectedSignDate', 'expectedReceiveDate', 'crmFollowDate', 'createDate', 'loseDate']
      DATE_FIELDS.forEach(f => {
        const v = rowData[f]
        if (v === undefined) return
        if (v instanceof Date) {
          rowData[f] = isNaN(v.getTime()) ? null : v.toISOString().slice(0, 10)
        } else {
          const s = String(v).trim()
          // 各种非法日期字符串统一过滤（大小写不敏感）
          if (!s || /^\s*$/.test(s) || /invalid\s*date/i.test(s) || s === 'NaN' || s === 'null' || s === 'undefined') {
            rowData[f] = null
          }
        }
      })

      // [DEBUG] 打印 rowData 中所有日期相关字段（输出到控制台）
      console.log(`[IMPORT-ROW-${rowNum}] opportunityDate=${JSON.stringify(rowData.opportunityDate)} expectedSignDate=${JSON.stringify(rowData.expectedSignDate)} expectedReceiveDate=${JSON.stringify(rowData.expectedReceiveDate)} crmFollowDate=${JSON.stringify(rowData.crmFollowDate)} createDate=${JSON.stringify(rowData.createDate)} loseDate=${JSON.stringify(rowData.loseDate)}`)

      try {
        await Opportunity.create({
          ...rowData,
          id: rowData.crmId || uuidv4(),
          type: 'normal',
          createdBy: userId,
          status: 1,
          lastOperator: userName,
          importedAt: beijingTime,
        })
        results.success++
      } catch (err) {
        results.failed++
        results.errors.push({ row: rowNum, error: err.message })
        const errLine = `[IMPORT-ERROR] row ${rowNum}: ${err.message}\n`
        const debugDir = path.join(process.cwd(), 'import_logs')
        if (!fs.existsSync(debugDir)) fs.mkdirSync(debugDir, { recursive: true })
        fs.appendFileSync(path.join(debugDir, 'debug_errors.log'), errLine)
      }
    }

    fs.unlinkSync(originalFilePath)

    await logOperation(
      userId,
      userName,
      'import',
      'normal_opportunity',
      null,
      `导入成功${results.success}条，失败${results.failed}条`,
      JSON.stringify(results),
      req.ip
    )

    // 如果有失败数据，保存错误报告
    let errorFilePath = null
    if (results.failed > 0 && results.errors.length > 0) {
      const errorFileName = `import_error_${timestamp}.txt`
      errorFilePath = path.join(backupDir, errorFileName)
      const errorContent = results.errors.map(e => `第${e.row}行: ${e.error}`).join('\n')
      fs.writeFileSync(errorFilePath, errorContent, 'utf8')
      console.log(`导入错误已保存: ${errorFilePath}`)
    }

    res.json({
      code: 0,
      message: `导入完成: 成功${results.success}条，失败${results.failed}条${errorFilePath ? `（错误详情见日志）` : ''}`,
      data: {
        ...results,
        errorFilePath,
      },
    })
  } catch (error) {
    console.error('Import error:', error)
    if (req.file && req.file.path && fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path)
    }
    res.status(500).json({ code: 500, message: '导入失败: ' + error.message })
  }
})

// 升级为重点项目
router.post('/:id([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/promote', async (req, res) => {
  try {
    const { id } = req.params
    const { userId, userName } = req.user || {}
    const { remarks } = req.body || {} // 可选的升级备注

    console.log('手动升级商机 - 开始:', { id, userId, userName })

    const opportunity = await Opportunity.findByPk(id)

    if (!opportunity) {
      console.log('手动升级商机 - 商机不存在')
      return res.status(404).json({ code: 404, message: '商机不存在' })
    }

    if (opportunity.type !== 'normal') {
      console.log('手动升级商机 - 该商机已不是普通商机:', { id, type: opportunity.type })
      return res.status(400).json({ code: 400, message: '该商机已升级为重点项目，请勿重复操作' })
    }

    console.log('手动升级商机 - 找到商机:', { name: opportunity.name, type: opportunity.type })

    const promotedAt = new Date()

    // 升级为重点项目：修改type为key，保留原级别
    await opportunity.update({
      type: 'key',
      promotedAt: promotedAt,
      promotedBy: userId,
    })

    console.log('手动升级商机 - 已更新商机type为key')

    // 记录升级日志 - 使用 sequelize 直接插入
    const logId = uuidv4()
    console.log('手动升级商机 - 准备创建日志, ID:', logId)

    try {
      const result = await sequelize.query(
        `
        INSERT INTO promotion_logs (id, opportunity_id, opportunity_name, customer_name, operator_id, operator_name, promoted_at, remarks, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW())
      `,
        {
          replacements: [
            logId,
            opportunity.id,
            opportunity.name,
            opportunity.customerName,
            userId,
            userName,
            promotedAt,
            remarks || null,
          ],
        }
      )
      console.log('手动升级商机 - 日志创建成功, result:', result)
    } catch (logError) {
      console.error('手动升级商机 - 日志创建失败:', logError.message, logError.stack)
      throw logError
    }

    await logOperation(
      userId,
      userName,
      'promote',
      'normal_opportunity',
      id,
      opportunity.name,
      '升级为重点项目',
      req.ip
    )

    // 手动升级 - 同步拷贝到复核商机列表
    try {
      // 复核池记录与商机共用同一 id；已存在则跳过
      const existingReview = await ReviewOpportunity.findByPk(id)
      if (!existingReview) {
        // 只拷贝两张表同名的业务字段（review_opportunities 没有 owner_id 等字段，不能 SELECT o.* 整行拷贝）
        const payload = {}
        for (const attr of Object.keys(ReviewOpportunity.rawAttributes)) {
          if (['id', 'batchId', 'reviewStatus', 'reviewType', 'createdAt', 'updatedAt'].includes(attr)) continue
          const value = opportunity.get(attr)
          if (value !== undefined) payload[attr] = value
        }
        await ReviewOpportunity.create({
          ...payload,
          id,
          batchId: opportunity.reviewBatchId || 'manual-promote',
          reviewType: '待复核',
          reviewStatus: 'pending',
          createdBy: userId,
        })
      } else if (existingReview.reviewStatus === 'approved') {
        // 若复核商机中已存在且状态为「已通过」，则重置为「已选中」让其重新进入复核流程
        await existingReview.update({ reviewStatus: 'selected' })
        console.log('手动升级商机 - 复核商机状态已从「已通过」重置为「已选中」')
      }
      console.log('手动升级商机 - 已拷贝到复核商机列表')
    } catch (copyError) {
      console.error('手动升级商机 - 拷贝到复核商机列表失败:', copyError.message)
    }

    res.json({ code: 0, message: '已升级为重点项目', data: opportunity })
  } catch (error) {
    console.error('Promote to key opportunity error:', error)
    console.error('错误堆栈:', error.stack)
    res.status(500).json({ code: 500, message: '升级失败: ' + error.message })
  }
})

// 获取商机升级日志列表
router.get('/promotion-logs', async (req, res) => {
  try {
    const {
      page = 1,
      pageSize = 20,
      keyword,
      startDate,
      endDate,
      operatorId,
      sortField = 'promotedAt',
      sortOrder = 'DESC',
    } = req.query

    const where = {}

    // 关键词搜索（商机名称、客户名称）
    if (keyword) {
      where[Op.or] = [
        { opportunityName: { [Op.like]: `%${keyword}%` } },
        { customerName: { [Op.like]: `%${keyword}%` } },
      ]
    }

    // 日期范围筛选
    if (startDate || endDate) {
      where.promotedAt = {}
      if (startDate) {
        where.promotedAt[Op.gte] = new Date(startDate)
      }
      if (endDate) {
        const endDateTime = new Date(endDate)
        endDateTime.setHours(23, 59, 59, 999)
        where.promotedAt[Op.lte] = endDateTime
      }
    }

    // 操作人筛选
    if (operatorId) {
      where.operatorId = operatorId
    }

    // 排序
    const order = [[sortField, sortOrder === 'ASC' ? 'ASC' : 'DESC']]

    const { count, rows } = await PromotionLog.findAndCountAll({
      where,
      include: [{ model: User, as: 'operator', attributes: ['id', 'name', 'avatar'] }],
      order,
      limit: parseInt(pageSize),
      offset: (parseInt(page) - 1) * parseInt(pageSize),
    })

    res.json({
      code: 0,
      message: 'success',
      data: {
        list: rows,
        total: count,
        page: parseInt(page),
        pageSize: parseInt(pageSize),
      },
    })
  } catch (error) {
    console.error('Get promotion logs error:', error)
    res.status(500).json({ code: 500, message: '获取升级日志失败' })
  }
})

// 获取升级日志详情
router.get('/promotion-logs/:id', async (req, res) => {
  try {
    const { id } = req.params
    const log = await PromotionLog.findByPk(id, {
      include: [{ model: User, as: 'operator', attributes: ['id', 'name', 'avatar'] }],
    })

    if (!log) {
      return res.status(404).json({ code: 404, message: '日志不存在' })
    }

    res.json({ code: 0, message: 'success', data: log })
  } catch (error) {
    console.error('Get promotion log detail error:', error)
    res.status(500).json({ code: 500, message: '获取升级日志详情失败' })
  }
})

// 获取升级统计
router.get('/promotion-stats', async (req, res) => {
  try {
    // 统计总升级数
    const totalCount = await PromotionLog.count()

    // 统计今日升级数
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const todayCount = await PromotionLog.count({
      where: { promotedAt: { [Op.gte]: today } },
    })

    // 统计本周升级数
    const weekStart = new Date()
    weekStart.setDate(weekStart.getDate() - weekStart.getDay())
    weekStart.setHours(0, 0, 0, 0)
    const weekCount = await PromotionLog.count({
      where: { promotedAt: { [Op.gte]: weekStart } },
    })

    // 统计本月升级数
    const monthStart = new Date()
    monthStart.setDate(1)
    monthStart.setHours(0, 0, 0, 0)
    const monthCount = await PromotionLog.count({
      where: { promotedAt: { [Op.gte]: monthStart } },
    })

    // 按操作人统计
    const byOperator = await PromotionLog.findAll({
      attributes: ['operatorId', 'operatorName', [sequelize.fn('COUNT', sequelize.col('PromotionLog.id')), 'count']],
      where: { operatorId: { [Op.ne]: null } },
      group: ['operatorId', 'operatorName'],
      order: [[sequelize.literal('count'), 'DESC']],
      limit: 10,
    })

    res.json({
      code: 0,
      message: 'success',
      data: {
        totalCount,
        todayCount,
        weekCount,
        monthCount,
        byOperator: byOperator.map(item => ({
          operatorId: item.operatorId,
          operatorName: item.operatorName,
          count: parseInt(item.dataValues.count),
        })),
      },
    })
  } catch (error) {
    console.error('Get promotion stats error:', error)
    res.status(500).json({ code: 500, message: '获取升级统计失败' })
  }
})

// 导出全部普通商机为 Excel
router.get('/export', adminMiddleware, async (req, res) => {
  try {
    const { presalesOwner, region, province, ownerName, keyword, stage } = req.query
    const where = { type: 'normal' }
    if (region) where.region = { [Op.like]: `%${region}%` }
    if (province) where.province = { [Op.like]: `%${province}%` }
    if (ownerName) where.ownerName = { [Op.like]: `%${ownerName}%` }
    if (presalesOwner) where.presalesOwner = { [Op.like]: `%${presalesOwner}%` }
    if (stage) where.stage = stage
    if (keyword) where.name = { [Op.like]: `%${keyword}%` }

    const rows = await Opportunity.findAll({
      where,
      order: [['createdAt', 'DESC']],
      raw: true,
    })

    const workbook = new ExcelJS.Workbook()
    const sheet = workbook.addWorksheet('全部商机')

    sheet.columns = [
      { header: '序号', key: 'index', width: 6 },
      { header: '商机名称', key: 'name', width: 28 },
      { header: '客户名称', key: 'customerName', width: 22 },
      { header: '大区', key: 'region', width: 12 },
      { header: '省份', key: 'province', width: 10 },
      { header: '预计签约金额(元)', key: 'predictedAmount', width: 18 },
      { header: '预计毛利(元)', key: 'profit', width: 16 },
      { header: '项目阶段', key: 'stage', width: 14 },
      { header: '所属人', key: 'ownerId', width: 12 },
      { header: '主责售前', key: 'presalesOwner', width: 12 },
      { header: '签单预测', key: 'expectedCloseDate', width: 14 },
      { header: '最新进展', key: 'currentProgress', width: 30 },
    ]

    const headerRow = sheet.getRow(1)
    headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 }
    headerRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1A5C9E' } }
    headerRow.alignment = { vertical: 'middle', horizontal: 'center' }
    headerRow.height = 22

    rows.forEach((row, i) => {
      sheet.addRow({
        index: i + 1,
        name: row.name || '',
        customerName: row.customerName || '',
        region: row.region || '',
        province: row.province || '',
        predictedAmount: Number(row.predictedAmount) || 0,
        profit: Number(row.profit) || 0,
        stage: row.stage || '',
        ownerId: row.ownerId || '',
        presalesOwner: row.presalesOwner || '',
        expectedCloseDate: row.expectedCloseDate || '',
        currentProgress: row.currentProgress || '',
      })
    })

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    res.setHeader('Content-Disposition', `attachment; filename="all_opportunities_${dayjs().format('YYYYMMDD_HHmmss')}.xlsx"`)
    await workbook.xlsx.write(res)
    res.end()
  } catch (error) {
    console.error('[normalOpportunity] export error:', error)
    res.status(500).json({ code: 500, message: '导出失败' })
  }
})

export default router
