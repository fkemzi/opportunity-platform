import express from 'express'
import mysql from 'mysql2/promise'
import { Opportunity, User, CustomField, ProgressHistory, TodoFollowup, Todo, KeyTodo } from '../models/index.js'
import { v4 as uuidv4 } from 'uuid'
import Sequelize, { Op } from 'sequelize'
import { sequelize } from '../config/database.js'
import { deleteCache } from '../config/redis.js'
import { requireEditPermission } from '../middlewares/auth.js'
import { logOperation } from './operationLog.js'
import dayjs from 'dayjs'
import ExcelJS from 'exceljs'
import multer from 'multer'
import { STAGES, LEVELS, REGIONS, PREDICTIONS, RISKS } from '@project/shared/constants'
import path from 'path'
import fs from 'fs'

const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '3306'),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'opportunity_management',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
})

const router = express.Router()

// 商机回收站独立表（关闭商机时写入快照）
let _recycleBinTableReady = false
async function ensureRecycleBinTable() {
  if (_recycleBinTableReady) return true
  try {
    await sequelize.query(`
      CREATE TABLE IF NOT EXISTS opportunity_recycle_bin (
        id VARCHAR(36) PRIMARY KEY,
        opportunity_id VARCHAR(36) NOT NULL,
        name VARCHAR(200) NOT NULL,
        customer_name VARCHAR(200),
        owner_name VARCHAR(100),
        type VARCHAR(20) DEFAULT 'key',
        close_reason TEXT,
        closed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        closed_by VARCHAR(36),
        closed_by_name VARCHAR(100),
        snapshot JSON NOT NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY uk_opportunity_id (opportunity_id),
        INDEX idx_type (type),
        INDEX idx_closed_at (closed_at)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `)
    _recycleBinTableReady = true
    return true
  } catch (error) {
    console.error('Failed to ensure opportunity_recycle_bin table exists:', error.message)
    return false
  }
}

// 赢单商机独立表（阶段为“赢单”时写入快照）
let _wonTableReady = false
async function ensureWonTable() {
  if (_wonTableReady) return true
  try {
    await sequelize.query(`
      CREATE TABLE IF NOT EXISTS opportunity_won (
        id VARCHAR(36) PRIMARY KEY,
        opportunity_id VARCHAR(36) NOT NULL,
        name VARCHAR(200) NOT NULL,
        customer_name VARCHAR(200),
        owner_name VARCHAR(100),
        type VARCHAR(20) DEFAULT 'key',
        won_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        snapshot JSON NOT NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY uk_opportunity_id (opportunity_id),
        INDEX idx_type (type),
        INDEX idx_won_at (won_at)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `)
    _wonTableReady = true
    return true
  } catch (error) {
    console.error('Failed to ensure opportunity_won table exists:', error.message)
    return false
  }
}

async function syncWonTable(opportunity) {
  await ensureWonTable()
  const id = opportunity.id
  if (opportunity.stage === '赢单') {
    const snapshot = opportunity.toJSON()
    await sequelize.query(
      `INSERT INTO opportunity_won
         (id, opportunity_id, name, customer_name, owner_name, type, won_at, snapshot, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, NOW(), ?, NOW(), NOW())
       ON DUPLICATE KEY UPDATE
         name = VALUES(name),
         customer_name = VALUES(customer_name),
         owner_name = VALUES(owner_name),
         type = VALUES(type),
         won_at = NOW(),
         snapshot = VALUES(snapshot),
         updated_at = NOW()`,
      {
        replacements: [
          uuidv4(),
          id,
          opportunity.name,
          opportunity.customerName || null,
          opportunity.ownerName || null,
          opportunity.type || 'key',
          JSON.stringify(snapshot),
        ],
      }
    )
  } else {
    await sequelize.query('DELETE FROM opportunity_won WHERE opportunity_id = ?', { replacements: [id] })
  }
}

// 将商机写入回收站独立表（关闭/输单时调用，保存当前完整快照）
async function moveToRecycleBin(opportunity, { reason, userId, userName } = {}) {
  await ensureRecycleBinTable()
  const id = opportunity.id
  const snapshot = opportunity.toJSON()
  await sequelize.query(
    `INSERT INTO opportunity_recycle_bin
       (id, opportunity_id, name, customer_name, owner_name, type, close_reason, closed_at, closed_by, closed_by_name, snapshot, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, NOW(), ?, ?, ?, NOW(), NOW())
     ON DUPLICATE KEY UPDATE
       name = VALUES(name),
       customer_name = VALUES(customer_name),
       owner_name = VALUES(owner_name),
       type = VALUES(type),
       close_reason = VALUES(close_reason),
       closed_at = NOW(),
       closed_by = VALUES(closed_by),
       closed_by_name = VALUES(closed_by_name),
       snapshot = VALUES(snapshot),
       updated_at = NOW()`,
    {
      replacements: [
        uuidv4(),
        id,
        opportunity.name,
        opportunity.customerName || null,
        opportunity.ownerName || null,
        opportunity.type || 'key',
        reason || null,
        userId || null,
        userName || null,
        JSON.stringify(snapshot),
      ],
    }
  )
}

// 获取商机列表
router.get('/', async (req, res) => {
  try {
    const {
      page = 1,
      pageSize = 50,
      keyword,
      level,
      stage,
      ownerId,
      region,
      province,
      ownerName,
      presalesOwner,
      sortField = 'createdAt',
      sortOrder = 'DESC',
    } = req.query

    // 赢单商机已进入赢单独立表，不再出现在【商机跟进】列表
    const where = { status: 1, type: 'key', stage: { [Op.ne]: '赢单' } }

    // 非管理员用户只能看到所属人或主责售前为自己姓名的商机
    const isAdmin = req.user?.role === 'admin'
    console.log('商机列表 - 用户角色:', req.user?.role, '是否管理员:', isAdmin)

    if (!isAdmin) {
      let userName = req.user?.name
      // 如果token中没有name，从数据库查询
      if (!userName && req.user?.userId) {
        const user = await User.findByPk(req.user.userId, { attributes: ['name'] })
        userName = user?.name
      }
      console.log('商机列表 - 用户名:', userName)
      if (userName) {
        where[Op.or] = [{ ownerId: userName }, { presalesOwner: userName }]
      }
    }

    console.log('商机列表 - 查询条件:', JSON.stringify(where))

    if (keyword) {
      where[Op.and] = where[Op.and] || []
      where[Op.and].push({
        [Op.or]: [{ name: { [Op.like]: `%${keyword}%` } }],
      })
    }
    if (level) where.level = level
    if (stage) where.stage = stage
    if (ownerId) where.ownerId = ownerId
    // 大区筛选（搜索输入，模糊匹配）
    if (region) where.region = { [Op.like]: `%${region}%` }
    // 省份筛选（搜索输入，模糊匹配）
    if (province) where.province = { [Op.like]: `%${province}%` }
    // 销售筛选（搜索输入，模糊匹配）
    if (ownerName) where.ownerName = { [Op.like]: `%${ownerName}%` }
    // 主责售前筛选（搜索输入，模糊匹配）
    if (presalesOwner) where.presalesOwner = { [Op.like]: `%${presalesOwner}%` }

    const { count, rows } = await Opportunity.findAndCountAll({
      where,
      include: [{ model: User, as: 'owner', attributes: ['id', 'name', 'avatar'] }],
      order: [[sortField, sortOrder], ['id', sortOrder]],
      limit: parseInt(pageSize),
      offset: (parseInt(page) - 1) * parseInt(pageSize),
    })

    // 获取自定义字段（用于下发给前端展示）
    const customFields = await CustomField.findAll({ where: { status: 1 } })

    const opportunities = rows.map(opp => {
      const oppData = opp.toJSON()
      // 税前预估毛利率 = 项目总毛利 / 预计签约金额 * 100%
      const profit = parseFloat(oppData.projectTotalProfit || oppData.profit || 0)
      const amount = parseFloat(oppData.predictedAmount || 0)
      oppData.grossMarginRate = amount > 0 ? parseFloat((profit / amount * 100).toFixed(1)) : null
      return oppData
    })

    // 计算总金额和总毛利（排除赢单/输单商机，不分页，跟随筛选条件）
    const totalWhere = { ...where }
    delete totalWhere[Op.or] // 权限过滤条件在Sum时需要单独处理
    const sumWhere = { ...totalWhere, stage: { [Op.notIn]: ['赢单', '输单'] } }
    const totalAmount = await Opportunity.sum('predictedAmount', { where: sumWhere }) || 0
    const totalProfit = await Opportunity.sum('profit', { where: sumWhere }) || 0

    // 统计公司级/事业部级商机数量
    const highLevelCount = await Opportunity.count({
      where: {
        ...sumWhere,
        [Op.or]: [
          { level: { [Op.in]: ['S', 'A'] } },
          { keyType: { [Op.in]: ['公司级', '事业部级'] } }
        ]
      }
    })

    // 聚合每条商机当前的活跃风险（来源 source='risk'，未关闭）
    const oppIds = opportunities.map(o => o.id)
    if (oppIds.length > 0) {
      const placeholders = oppIds.map(() => '?').join(',')
      const [riskRows] = await pool.query(
        `SELECT opportunity_id AS opportunityId,
                rule_id AS ruleId,
                rule_name AS ruleName,
                risk_level AS riskLevel
         FROM todos
         WHERE opportunity_id IN (${placeholders})
           AND source = 'risk'
           AND status NOT IN ('completed','cancelled')
         ORDER BY created_at DESC`,
        oppIds
      )

      // 按 opportunityId 聚合
      const riskMap = new Map()
      riskRows.forEach(r => {
        if (!riskMap.has(r.opportunityId)) {
          riskMap.set(r.opportunityId, {
            riskTypes: new Set(),
            riskRules: new Set(),
            riskLevel: null, // high/medium/low
            riskCount: 0,
          })
        }
        const item = riskMap.get(r.opportunityId)
        if (r.ruleName) item.riskTypes.add(r.ruleName)
        if (r.ruleId != null) item.riskRules.add(r.ruleId)
        // 取最严重等级
        const order = { urgent: 4, high: 3, medium: 2, low: 1 }
        if (r.riskLevel && (!item.riskLevel || order[r.riskLevel] > order[item.riskLevel])) {
          item.riskLevel = r.riskLevel
        }
        item.riskCount++
      })

      opportunities.forEach(o => {
        const agg = riskMap.get(o.id)
        if (agg) {
          o.riskTypes = Array.from(agg.riskTypes)
          o.riskRuleIds = Array.from(agg.riskRules)
          o.riskLevel = agg.riskLevel
          o.riskCount = agg.riskCount
        } else {
          o.riskTypes = []
          o.riskRuleIds = []
          o.riskLevel = null
          o.riskCount = 0
        }
      })
    }

    res.json({
      code: 0,
      message: 'success',
      data: {
        list: opportunities,
        total: count,
        totalAmount,
        totalProfit,
        highLevelCount,
        page: parseInt(page),
        pageSize: parseInt(pageSize),
        customFields: customFields,
      },
    })
  } catch (error) {
    console.error('Get opportunities error:', error)
    res.status(500).json({ code: 500, message: '获取商机列表失败' })
  }
})

// 数据统计（按人员和大区）
router.get('/statistics', async (req, res) => {
  try {
    const where = { status: 1, type: 'key' }

    // 非管理员用户只能看到所属人或主责售前为自己姓名的商机
    const isAdmin = req.user?.role === 'admin'
    if (!isAdmin) {
      let userName = req.user?.name
      // 如果token中没有name，从数据库查询
      if (!userName && req.user?.userId) {
        const user = await User.findByPk(req.user.userId, { attributes: ['name'] })
        userName = user?.name
      }
      if (userName) {
        where[Op.or] = [{ ownerId: userName }, { presalesOwner: userName }]
      }
    }

    const opportunities = await Opportunity.findAll({
      where,
      include: [{ model: User, as: 'owner', attributes: ['id', 'name', 'department'] }],
    })

    // 按负责人统计（使用所属人字段）
    const byOwner = {}
    // 按大区统计（使用opportunity的region字段）
    const byRegion = {}
    // 按阶段统计
    const byStage = {}
    // 按产品统计
    const byProduct = {}

    opportunities.forEach(opp => {
      // 使用所属人字段（ownerId是自由文本，存储的是姓名）
      const ownerName = opp.ownerId || '未分配'
      // 使用opportunity的region字段
      const region = opp.region || '未分配'
      const stage = opp.stage || '未知'
      const products = opp.products || ''
      const predictedAmount = parseFloat(opp.predictedAmount) || 0
      const profit = parseFloat(opp.profit) || 0

      // 按负责人统计（使用所属人）
      if (!byOwner[ownerName]) {
        byOwner[ownerName] = { count: 0, amount: 0, profit: 0 }
      }
      byOwner[ownerName].count++
      byOwner[ownerName].amount += predictedAmount
      byOwner[ownerName].profit += profit

      // 按大区统计（使用opportunity.region）
      if (!byRegion[region]) {
        byRegion[region] = { count: 0, amount: 0, profit: 0 }
      }
      byRegion[region].count++
      byRegion[region].amount += predictedAmount
      byRegion[region].profit += profit

      // 按阶段统计（增加毛利统计）
      if (!byStage[stage]) {
        byStage[stage] = { count: 0, amount: 0, profit: 0 }
      }
      byStage[stage].count++
      byStage[stage].amount += predictedAmount
      byStage[stage].profit += profit

      // 按产品统计
      if (products) {
        products.split(',').forEach(p => {
          const product = p.trim()
          if (product) {
            if (!byProduct[product]) {
              byProduct[product] = { count: 0, amount: 0 }
            }
            byProduct[product].count++
            byProduct[product].amount += predictedAmount
          }
        })
      }
    })

    // 转换为数组格式
    const ownerList = Object.entries(byOwner).map(([name, data]) => ({
      name,
      count: data.count,
      amount: data.amount,
      profit: data.profit,
    }))

    const regionList = Object.entries(byRegion).map(([region, data]) => ({
      region,
      count: data.count,
      amount: data.amount,
      profit: data.profit,
    }))

    const stageList = Object.entries(byStage).map(([stage, data]) => ({
      stage,
      count: data.count,
      amount: data.amount,
      profit: data.profit,
    }))

    const productList = Object.entries(byProduct).map(([product, data]) => ({
      product,
      count: data.count,
      amount: data.amount,
    }))

    // 计算总计
    const totalCount = opportunities.length
    const totalAmount = opportunities.reduce((sum, opp) => sum + (parseFloat(opp.predictedAmount) || 0), 0)
    const totalProfit = opportunities.reduce((sum, opp) => sum + (parseFloat(opp.profit) || 0), 0)

    res.json({
      code: 0,
      message: 'success',
      data: {
        totalCount,
        totalAmount,
        totalProfit,
        byOwner: ownerList,
        byRegion: regionList,
        byStage: stageList,
        byProduct: productList,
      },
    })
  } catch (error) {
    console.error('Get statistics error:', error)
    res.status(500).json({ code: 500, message: '获取统计数据失败' })
  }
})

// 重点商机分布洞察统计
router.get('/statistics/insights', async (req, res) => {
  try {
    const where = { status: 1, type: 'key' }

    // 非管理员用户只能看到所属人或主责售前为自己姓名的商机
    const isAdmin = req.user?.role === 'admin'
    if (!isAdmin) {
      let userName = req.user?.name
      if (!userName && req.user?.userId) {
        const user = await User.findByPk(req.user.userId, { attributes: ['name'] })
        userName = user?.name
      }
      if (userName) {
        where[Op.or] = [{ ownerId: userName }, { presalesOwner: userName }]
      }
    }

    const opportunities = await Opportunity.findAll({ where })

    // 重点商机: level 为 S 或 A
    const isKey = opp => opp.level === 'S' || opp.level === 'A'

    // 辅助: 构建维度统计
    const buildDimension = (groupKeyFn, nameFn) => {
      const groups = {}
      const allOpps = opportunities

      allOpps.forEach(opp => {
        const key = groupKeyFn(opp) || '未指定'
        if (!groups[key]) {
          groups[key] = { totalCount: 0, totalAmount: 0, keyCount: 0, keyAmount: 0 }
        }
        groups[key].totalCount++
        groups[key].totalAmount += Number(opp.predictedAmount) || 0
        if (isKey(opp)) {
          groups[key].keyCount++
          groups[key].keyAmount += Number(opp.predictedAmount) || 0
        }
      })

      const list = Object.entries(groups).map(([key, data]) => ({
        name: nameFn ? nameFn(key) : key,
        ...data,
      }))

      // 计算均值
      const groupCount = list.length
      const avgKeyCount = groupCount > 0 ? list.reduce((sum, g) => sum + g.keyCount, 0) / groupCount : 0
      const avgKeyAmount = groupCount > 0 ? list.reduce((sum, g) => sum + g.keyAmount, 0) / groupCount : 0

      // 标记是否低于平均，生成 tip
      return list.map(item => {
        const belowCount = item.keyCount < avgKeyCount
        const belowAmount = item.keyAmount < avgKeyAmount

        let tip = ''
        if (belowCount && belowAmount) {
          tip = '重点商机数量和金额均低于平均水平'
        } else if (belowCount) {
          tip = '重点商机数量低于平均水平'
        } else if (belowAmount) {
          tip = '重点商机金额低于平均水平'
        }

        return {
          ...item,
          avgKeyCount: Math.round(avgKeyCount * 100) / 100,
          avgKeyAmount: Math.round(avgKeyAmount * 100) / 100,
          belowAvgCount: belowCount,
          belowAvgAmount: belowAmount,
          tip,
        }
      })
    }

    const byRegion = buildDimension(opp => opp.region)
    const byOwner = buildDimension(opp => opp.ownerId)
    const byPresales = buildDimension(opp => opp.presalesOwner)

    res.json({
      code: 0,
      message: 'success',
      data: { byRegion, byOwner, byPresales },
    })
  } catch (error) {
    console.error('Get insights error:', error)
    res.status(500).json({ code: 500, message: '获取分布洞察数据失败' })
  }
})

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
    cb(null, `import_${Date.now()}${path.extname(file.originalname)}`)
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
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
})

// 下载导入模板
router.get('/download-template', async (req, res) => {
  try {
    const workbook = new ExcelJS.Workbook()
    const worksheet = workbook.addWorksheet('商机导入模板')

    // 定义表头（与看板字段一致）
    const headers = [
      { header: '商机名称*', key: 'name', width: 30 },
      { header: '客户名称', key: 'customerName', width: 25 },
      { header: '大区', key: 'region', width: 12 },
      { header: '省份', key: 'province', width: 10 },
      { header: '预测金额(元)*', key: 'predictedAmount', width: 15 },
      { header: '毛利(元)', key: 'profit', width: 12 },
      { header: '关联产品', key: 'products', width: 25 },
      { header: '项目阶段*', key: 'stage', width: 20 },
      { header: '所属人(姓名)', key: 'ownerName', width: 15 },
      { header: '主责售前(姓名)', key: 'presalesOwner', width: 15 },
      { header: '签单预测', key: 'expectedCloseDate', width: 15 },
      { header: '项目级别*', key: 'level', width: 12 },
      { header: '最新进展', key: 'currentProgress', width: 30 },
      { header: '下一步计划', key: 'nextPlan', width: 30 },
      { header: '项目风险', key: 'projectRisk', width: 12 },
      { header: '风险描述', key: 'riskDescription', width: 30 },
      { header: '风险应对措施', key: 'riskMeasures', width: 30 },
    ]

    worksheet.addRow(headers.map(h => h.header))

    // 设置表头样式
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

    // 添加示例数据行（灰色背景）
    const exampleData = [
      '示例商机',
      '示例客户公司',
      '华东',
      '浙江',
      1000000,
      200000,
      '产品A,产品B',
      '1-发现商机',
      '',
      '',
      'Q1A',
      'B',
      '',
      '',
      '',
      '',
      '',
    ]
    const exampleRow = worksheet.addRow(exampleData)
    exampleRow.eachCell(cell => {
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFF5F5F5' },
      }
      cell.font = { color: { argb: 'FF999999' } }
    })

    // 添加下拉选项说明
    worksheet.addRow([])
    worksheet.addRow(['【填写说明】'])
    worksheet.addRow(['大区选项:', '华东、华南、华北、西北、西南'])
    worksheet.addRow([
      '项目阶段选项:',
      '1-发现商机、2-参与客户需求调研、3-参与客户方案编写、4-参与客户投标、5-客户合同签订、6-项目立项、7-采购、赢单、输单',
    ])
    worksheet.addRow(['项目级别选项:', 'S(公司级)、A(事业部级)、B(大区级)、C(其它)'])
    worksheet.addRow(['签单预测选项:', 'Q1A、Q1B、Q1C、Q2A、Q2B、Q2C、Q3A、Q3B、Q3C、Q4A、Q4B、Q4C、其它'])
    worksheet.addRow(['项目风险选项:', '高风险、中风险、低风险、无风险'])
    worksheet.addRow(['*为必填项'])

    // 设置列宽
    worksheet.getColumn(1).width = 30
    worksheet.getColumn(2).width = 25
    worksheet.getColumn(3).width = 12
    worksheet.getColumn(4).width = 10
    worksheet.getColumn(5).width = 15
    worksheet.getColumn(6).width = 12
    worksheet.getColumn(7).width = 25
    worksheet.getColumn(8).width = 20
    worksheet.getColumn(9).width = 15
    worksheet.getColumn(10).width = 15
    worksheet.getColumn(11).width = 15
    worksheet.getColumn(12).width = 12
    worksheet.getColumn(13).width = 30
    worksheet.getColumn(14).width = 30
    worksheet.getColumn(15).width = 12
    worksheet.getColumn(16).width = 30
    worksheet.getColumn(17).width = 30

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
router.post('/upload-import', requireEditPermission, upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ code: 400, message: '请上传Excel文件' })
    }

    const { userId, userName } = req.user || {}
    const filePath = req.file.path

    // 读取Excel文件
    const workbook = new ExcelJS.Workbook()
    await workbook.xlsx.readFile(filePath)
    const worksheet = workbook.getWorksheet(1)

    // 获取表头（第一行）
    const headers = []
    worksheet.getRow(1).eachCell(cell => {
      headers.push(cell.value)
    })

    // 定义字段映射（兼容CRM导出格式和标准模板）
    const fieldMapping = {
      // 标准模板字段
      '商机名称*': 'name',
      客户名称: 'customerName',
      大区: 'region',
      省份: 'province',
      '预测金额(元)*': 'predictedAmount',
      '预测金额(万元)*': 'predictedAmount',
      预计签约金额: 'predictedAmount',
      '毛利(元)': 'profit',
      '毛利(万元)': 'profit',
      预计税后毛利: 'profit',
      关联产品: 'products',
      '项目阶段*': 'stage',
      所属人: 'ownerName',
      '所属人(姓名)': 'ownerName',
      主责售前: 'presalesOwner',
      '主责售前(姓名)': 'presalesOwner',
      签单预测: 'expectedCloseDate',
      '项目级别*': 'level',
      最新进展: 'currentProgress',
      下一步计划: 'nextPlan',
      项目风险: 'projectRisk',
      风险描述: 'riskDescription',
      风险应对措施: 'riskMeasures',
      // CRM导出字段
      商机名称: 'name',
      商机编码: 'opportunityCode',
      客户经理: 'ownerName',
      解决方案经理: 'presalesOwner',
      产品类型: 'products',
      地市: 'city',
      预计签约金额: 'predictedAmount',
      预计税后毛利: 'profit',
      预估项目总毛利: 'profit',
      商机阶段: 'stage',
      大单阶段: 'stage',
      上月阶段: 'lastMonthStage',
      上季度阶段: 'lastQuarterStage',
      商机状态: 'status',
      重点商机标记: 'keyFlag',
      重点商机级别: 'level',
      重点商机类型: 'keyType',
      重点商机健康度: 'healthDegree',
      输单原因: 'loseReason',
      输单描述: 'loseDescription',
      输单日期: 'loseDate',
      健康度判断依据: 'healthBasis',
      预计签约日期: 'expectedCloseDate',
      预计签收日期: 'expectedSignDate',
      最新跟进日期: 'lastFollowDate',
      未跟进天数: 'noFollowDays',
      创建日期: 'createdAt',
      当前支持度: 'supportLevel',
      签收把握度: 'signConfidence',
      运营商项目类型: 'operatorType',
      最终用户选择: 'endUserChoice',
      商机获取日期: 'opportunityDate',
      CRM最新跟进日期: 'crmFollowDate',
      一级行业: 'industry',
      是否大单项目: 'isBigProject',
      是否已转合同: 'isContracted',
      客户级别: 'customerLevel',
      公司类别: 'companyCategory',
      客户阶段: 'customerStage',
      部门: 'department',
      客户类型: 'customerType',
    }

    // CRM阶段值转换为系统阶段值
    const stageMapping = {
      发现: '1-发现商机',
      需求调研: '2-参与客户需求调研',
      方案编写: '3-参与客户方案编写',
      投标: '4-参与客户投标',
      合同签订: '5-客户合同签订',
      立项: '6-项目立项',
      采购: '7-采购',
      赢单: '赢单',
      输单: '输单',
      // 完整阶段名映射
      '1-发现商机': '1-发现商机',
      '2-参与客户需求调研': '2-参与客户需求调研',
      '3-参与客户方案编写': '3-参与客户方案编写',
      '4-参与客户投标': '4-参与客户投标',
      '5-客户合同签订': '5-客户合同签订',
      '6-项目立项': '6-项目立项',
      '7-采购': '7-采购',
    }

    // CRM级别值转换为系统级别值
    const levelMapping = {
      S: 'S',
      S级: 'S',
      A: 'A',
      A级: 'A',
      B: 'B',
      B级: 'B',
      C: 'C',
      C级: 'C',
      其它: 'C',
    }

    // 将 Excel 日期单元格转为 YYYY-MM-DD 字符串，避免 Invalid date 错误
    const formatDateCell = (val) => {
      if (val instanceof Date && !isNaN(val.getTime())) {
        return val.toISOString().slice(0, 10)
      }
      if (val instanceof Date) {
        return null // 无效日期视为 null
      }
      return val
    }

    // 检测是否是CRM导出文件（通过特定字段判断）
    const isCRMExport = headers.includes('商机编码') || headers.includes('客户经理') || headers.includes('产品类型')

    // CRM导出文件不验证必填字段，直接跳过
    const requiredHeaders = isCRMExport ? [] : ['商机名称*', '预测金额(元)*', '项目阶段*', '项目级别*']
    for (const required of requiredHeaders) {
      if (!headers.includes(required)) {
        fs.unlinkSync(filePath)
        return res.status(400).json({
          code: 400,
          message: `缺少必填列: ${required}，请使用标准模板`,
        })
      }
    }

    // 获取所有用户用于匹配所属人
    const users = await User.findAll({ where: { status: 1 } })
    const userNameToId = {}
    users.forEach(u => {
      userNameToId[u.name] = u.id
    })

    // 遍历数据行（跳过表头和说明行）
    const results = {
      success: 0,
      failed: 0,
      errors: [],
    }

    // 验证阶段、级别、大区等可选值
    const validStages = [...STAGES]
    const validLevels = [...LEVELS]
    const validRegions = [...REGIONS]
    const validPredictions = [...PREDICTIONS]
    const validRisks = [...RISKS]

    for (let rowNum = 2; rowNum <= worksheet.rowCount; rowNum++) {
      const row = worksheet.getRow(rowNum)
      if (rowNum <= 2) continue // 跳过表头和示例行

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

      // 跳过空行（CRM文件至少需要商机名称）
      if (isEmptyRow) continue
      if (isCRMExport && !rowData.name) continue // CRM文件只跳过name为空的行

      // 非CRM文件验证必填字段
      if (!isCRMExport) {
        if (!rowData.name) {
          results.failed++
          results.errors.push(`第${rowNum}行: 商机名称不能为空`)
          continue
        }
        if (!rowData.predictedAmount) {
          results.failed++
          results.errors.push(`第${rowNum}行: 预测金额不能为空`)
          continue
        }
        if (!rowData.stage) {
          results.failed++
          results.errors.push(`第${rowNum}行: 项目阶段不能为空`)
          continue
        }
        if (!rowData.level) {
          results.failed++
          results.errors.push(`第${rowNum}行: 项目级别不能为空`)
          continue
        }
      }

      // 验证字段值（非CRM文件）
      if (!isCRMExport) {
        if (rowData.region && !validRegions.includes(rowData.region)) {
          rowData.region = null
        }
        if (rowData.stage && !validStages.includes(rowData.stage)) {
          results.failed++
          results.errors.push(`第${rowNum}行: 项目阶段"${rowData.stage}"不在可选范围内`)
          continue
        }
        if (rowData.level && !validLevels.includes(rowData.level.toUpperCase())) {
          results.failed++
          results.errors.push(`第${rowNum}行: 项目级别"${rowData.level}"不在可选范围内(S/A/B/C)`)
          continue
        }
        if (rowData.expectedCloseDate && !validPredictions.includes(rowData.expectedCloseDate)) {
          rowData.expectedCloseDate = null
        }
        if (rowData.projectRisk && !validRisks.includes(rowData.projectRisk)) {
          rowData.projectRisk = null
        }
      }

      // CRM文件：应用阶段和级别映射转换
      if (isCRMExport) {
        // 转换阶段值
        if (rowData.stage) {
          const originalStage = String(rowData.stage).trim()
          rowData.stage = stageMapping[originalStage] || originalStage
        }
        // 转换级别值
        if (rowData.level) {
          const originalLevel = String(rowData.level).trim()
          rowData.level = levelMapping[originalLevel] || originalLevel
        }
      }

      // 处理金额字段（确保是数字）
      if (rowData.predictedAmount !== null && rowData.predictedAmount !== undefined) {
        rowData.predictedAmount = parseFloat(String(rowData.predictedAmount).replace(/,/g, '')) || 0
      }
      if (rowData.profit !== null && rowData.profit !== undefined) {
        rowData.profit = parseFloat(String(rowData.profit).replace(/,/g, '')) || 0
      }

      // 处理所属人名称转ID
      if (rowData.ownerName) {
        rowData.ownerId = userNameToId[rowData.ownerName] || null
        delete rowData.ownerName
      }

      // 清洗日期字段：将 Invalid date 字符串 / 无效 Date 对象转为 null
      const DATE_FIELDS = ['opportunityDate', 'expectedCloseDate', 'expectedSignDate', 'crmFollowDate', 'createDate', 'loseDate']
      DATE_FIELDS.forEach(f => {
        const v = rowData[f]
        if (v === undefined) return
        if (v instanceof Date) {
          rowData[f] = isNaN(v.getTime()) ? null : v.toISOString().slice(0, 10)
        } else {
          const s = String(v).trim()
          if (s === '' || s === 'Invalid date' || s === 'Invalid Date') {
            rowData[f] = null
          }
        }
      })
      // [DEBUG] 排查 opportunityDate 导入问题
      if (rowData.opportunityDate !== undefined || rowData.crmFollowDate !== undefined) {
        console.log(`[IMPORT-DEBUG] row ${rowNum}: opportunityDate=${rowData.opportunityDate}, crmFollowDate=${rowData.crmFollowDate}, expectedCloseDate=${rowData.expectedCloseDate}, loseDate=${rowData.loseDate}`)
      }

      try {
        await Opportunity.create({
          id: uuidv4(),
          ...rowData,
          level: rowData.level ? String(rowData.level).toUpperCase() : 'C',
          createdBy: userId,
          status: 1,
        })
        results.success++
      } catch (err) {
        results.failed++
        results.errors.push(`第${rowNum}行: ${err.message}`)
      }
    }

    // 删除上传的文件
    fs.unlinkSync(filePath)

    // 清除缓存
    await deleteCache('opportunities:list:*')

    // 记录日志
    await logOperation(
      userId,
      userName,
      'import',
      'opportunity',
      null,
      `导入成功${results.success}条，失败${results.failed}条`,
      JSON.stringify(results),
      req.ip
    )

    res.json({
      code: 0,
      message: `导入完成: 成功${results.success}条，失败${results.failed}条`,
      data: results,
    })
  } catch (error) {
    console.error('Import error:', error)
    // 如果文件存在则删除
    if (req.file && req.file.path && fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path)
    }
    res.status(500).json({ code: 500, message: '导入失败: ' + error.message })
  }
})

/**
 * GET /api/opportunities/regions
 * 获取所有大区列表（用于筛选下拉框）
 */
router.get('/regions', async (req, res) => {
  try {
    const regions = await Opportunity.findAll({
      attributes: [[Sequelize.fn('DISTINCT', Sequelize.col('region')), 'region']],
      where: { status: 1, type: 'key' },
      raw: true,
    })
    const list = regions.map(r => r.region).filter(Boolean).sort()
    res.json({ code: 0, message: 'success', data: list })
  } catch (error) {
    console.error('获取重点商机大区列表失败:', error)
    res.status(500).json({ code: 500, message: '获取大区列表失败' })
  }
})

/**
 * GET /api/opportunities/owner-names
 * 获取所有客户经理列表（用于筛选下拉框）
 */
router.get('/owner-names', async (req, res) => {
  try {
    const { region } = req.query
    const where = { status: 1, type: 'key' }
    // 当传入大区参数时，级联筛选该大区下的客户经理（用于【重点数据跟进】筛选联动）
    if (region) where.region = region
    const owners = await Opportunity.findAll({
      attributes: [[Sequelize.fn('DISTINCT', Sequelize.col('owner_name')), 'ownerName']],
      where,
      raw: true,
    })
    console.log('[owner-names] raw result:', JSON.stringify(owners))
    const list = owners.map(r => r.ownerName).filter(Boolean).sort()
    console.log('[owner-names] final list:', JSON.stringify(list))
    res.json({ code: 0, message: 'success', data: list })
  } catch (error) {
    console.error('获取重点商机客户经理列表失败:', error)
    res.status(500).json({ code: 500, message: '获取客户经理列表失败' })
  }
})

/**
 * GET /api/opportunities/presales-names
 * 获取所有主责售前列表（用于筛选下拉框）
 */
router.get('/presales-names', async (req, res) => {
  try {
    const { region } = req.query
    const where = { status: 1, type: 'key' }
    if (region) where.region = region
    const presales = await Opportunity.findAll({
      attributes: [[Sequelize.fn('DISTINCT', Sequelize.col('presales_owner')), 'presalesOwner']],
      where,
      raw: true,
    })
    const list = presales.map(r => r.presalesOwner).filter(Boolean).sort()
    res.json({ code: 0, message: 'success', data: list })
  } catch (error) {
    console.error('获取重点商机主责售前列表失败:', error)
    res.status(500).json({ code: 500, message: '获取主责售前列表失败' })
  }
})

router.get('/:id([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})', async (req, res) => {
  try {
    const { id } = req.params
    const opportunity = await Opportunity.findByPk(id, {
      include: [
        { model: User, as: 'owner', attributes: ['id', 'name', 'avatar'] },
        { model: User, as: 'creator', attributes: ['id', 'name'] },
      ],
    })

    if (!opportunity) {
      return res.status(404).json({ code: 404, message: '商机不存在' })
    }

    res.json({ code: 0, message: 'success', data: opportunity })
  } catch (error) {
    console.error('Get opportunity error:', error)
    res.status(500).json({ code: 500, message: '获取商机详情失败' })
  }
})

// 创建商机
router.post('/', requireEditPermission, async (req, res) => {
  try {
    const id = uuidv4()
    const { userId, userName } = req.user || {}

    const opportunity = await Opportunity.create({
      id,
      ...req.body,
      type: 'key',
      createdBy: userId,
      status: 1,
    })

    // 阶段为“赢单”时同步写入赢单独立表
    await syncWonTable(opportunity)

    // 记录日志
    await logOperation(userId, userName, 'create', 'opportunity', id, req.body.name, JSON.stringify(req.body), req.ip)

    // 清除缓存
    await deleteCache('opportunities:list:*')

    res.json({ code: 0, message: '创建成功', data: opportunity })
  } catch (error) {
    console.error('Create opportunity error:', error)
    res.status(500).json({ code: 500, message: '创建商机失败' })
  }
})

// 更新商机
router.put('/:id', requireEditPermission, async (req, res) => {
  try {
    const { id } = req.params
    const { userId, userName } = req.user || {}
    console.log('Update request body:', JSON.stringify(req.body))
    const opportunity = await Opportunity.findOne({ where: { id, type: 'key' } })

    if (!opportunity) {
      return res.status(404).json({ code: 404, message: '商机不存在' })
    }

    // 如果更新的是currentProgress，自动添加时间戳
    if (req.body.currentProgress !== undefined && req.body.currentProgress !== opportunity.currentProgress) {
      const timestamp = dayjs().format('YYYY-MM-DD HH:mm')
      const newEntry = `[${timestamp}] ${req.body.currentProgress}`
      const existingProgress = opportunity.currentProgress || ''
      req.body.currentProgress = existingProgress ? `${existingProgress}\n${newEntry}` : newEntry
      req.body.lastProgressUpdate = new Date()
    }

    console.log('Updating with data:', JSON.stringify(req.body))
    await opportunity.update(req.body)

    // 阶段为“赢单”时同步写入赢单独立表，离开赢单则移除
    await syncWonTable(opportunity)

    // 阶段为“输单”时相当于关闭商机，自动移入回收站（从跟进列表移除）
    if (opportunity.stage === '输单') {
      await moveToRecycleBin(opportunity, { reason: '输单', userId, userName })
      await opportunity.update({ status: 0, closeReason: '输单' })
    }

    // 记录日志
    await logOperation(
      userId,
      userName,
      'update',
      'opportunity',
      id,
      opportunity.name,
      JSON.stringify(req.body),
      req.ip
    )

    // 清除缓存
    await deleteCache('opportunities:list:*')

    res.json({ code: 0, message: '更新成功', data: opportunity })
  } catch (error) {
    console.error('Update opportunity error:', error)
    res.status(500).json({ code: 500, message: '更新商机失败' })
  }
})

// 关闭商机
router.put('/:id/close', requireEditPermission, async (req, res) => {
  try {
    const { id } = req.params
    const { reason } = req.body
    const { userId, userName } = req.user || {}
    const opportunity = await Opportunity.findByPk(id)

    if (!opportunity) {
      return res.status(404).json({ code: 404, message: '商机不存在' })
    }

    // 检查权限：负责人或管理员可以关闭
    const isOwner = opportunity.ownerId === req.user?.userId
    const isAdmin = req.user?.role === 'admin'

    if (!isOwner && !isAdmin) {
      return res.status(403).json({ code: 403, message: '只有商机负责人或管理员可以关闭商机' })
    }

    // 如果商机已关闭，不再重复关闭
    if (opportunity.stage === '已关闭') {
      return res.status(400).json({ code: 400, message: '商机已经关闭' })
    }

    // 写入回收站独立表（保存关闭前完整快照，便于恢复）
    await moveToRecycleBin(opportunity, { reason, userId, userName })

    await opportunity.update({ stage: '已关闭', status: 0, closeReason: reason || null })

    // 已关闭的商机不再属于赢单，从赢单独立表移除
    await syncWonTable(opportunity)

    // 记录日志
    await logOperation(userId, userName, 'close', 'opportunity', id, opportunity.name, `关闭原因: ${reason}`, req.ip)

    res.json({ code: 0, message: '商机已关闭', data: opportunity })
  } catch (error) {
    console.error('Close opportunity error:', error)
    res.status(500).json({ code: 500, message: '关闭商机失败' })
  }
})

// 设置商机为赢单
router.put('/:id/win', requireEditPermission, async (req, res) => {
  try {
    const { id } = req.params
    const { userId, userName } = req.user || {}
    const opportunity = await Opportunity.findOne({ where: { id, type: 'key' } })

    if (!opportunity) {
      return res.status(404).json({ code: 404, message: '商机不存在' })
    }

    // 检查权限：负责人或管理员可以设置赢单
    const isOwner = opportunity.ownerId === req.user?.userId
    const isAdmin = req.user?.role === 'admin'

    if (!isOwner && !isAdmin) {
      return res.status(403).json({ code: 403, message: '只有商机负责人或管理员可以设置赢单' })
    }

    await opportunity.update({ stage: '赢单', status: 1 })

    // 同步写入赢单独立表
    await syncWonTable(opportunity)

    // 记录日志
    await logOperation(userId, userName, 'win', 'opportunity', id, opportunity.name, '设置赢单', req.ip)

    // 清除缓存
    await deleteCache('opportunities:list:*')

    res.json({ code: 0, message: '已设置为赢单', data: opportunity })
  } catch (error) {
    console.error('Win opportunity error:', error)
    res.status(500).json({ code: 500, message: '设置赢单失败' })
  }
})

// 删除商机
router.delete('/:id([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})', requireEditPermission, async (req, res) => {
  try {
    const { id } = req.params
    const { userId, userName } = req.user || {}
    const opportunity = await Opportunity.findOne({ where: { id, type: 'key' } })

    if (!opportunity) {
      return res.status(404).json({ code: 404, message: '商机不存在' })
    }

    await opportunity.update({ status: 0 })

    // 记录日志
    await logOperation(userId, userName, 'delete', 'opportunity', id, opportunity.name, null, req.ip)

    res.json({ code: 0, message: '删除成功' })
  } catch (error) {
    console.error('Delete opportunity error:', error)
    res.status(500).json({ code: 500, message: '删除商机失败' })
  }
})

// 更新进展
router.put('/:id/progress', requireEditPermission, async (req, res) => {
  try {
    const { id } = req.params
    const { id: userId } = req.user || {}
    const { currentProgress, nextPlan, risks } = req.body

    const opportunity = await Opportunity.findByPk(id)
    if (!opportunity) {
      return res.status(404).json({ code: 404, message: '商机不存在' })
    }

    // 记录历史
    if (currentProgress !== undefined && currentProgress !== opportunity.currentProgress) {
      await ProgressHistory.create({
        id: uuidv4(),
        opportunityId: id,
        fieldName: 'currentProgress',
        oldValue: opportunity.currentProgress,
        newValue: currentProgress,
        operatorId: userId,
      })
    }

    await opportunity.update({
      currentProgress,
      nextPlan,
      risks,
      lastProgressUpdate: new Date(),
    })

    res.json({ code: 0, message: '更新成功', data: opportunity })
  } catch (error) {
    console.error('Update progress error:', error)
    res.status(500).json({ code: 500, message: '更新进展失败' })
  }
})

// 获取进展历史
router.get('/:id/progress-history', async (req, res) => {
  try {
    const { id } = req.params

    const history = await ProgressHistory.findAll({
      where: { opportunityId: id },
      include: [{ model: User, as: 'operator', attributes: ['id', 'name'] }],
      order: [['createdAt', 'DESC']],
    })

    res.json({ code: 0, message: 'success', data: history })
  } catch (error) {
    console.error('Get progress history error:', error)
    res.status(500).json({ code: 500, message: '获取进展历史失败' })
  }
})

// 批量删除
router.post('/batch-delete', requireEditPermission, async (req, res) => {
  try {
    const { ids } = req.body
    await Opportunity.update({ status: 0 }, { where: { id: ids } })
    res.json({ code: 0, message: '批量删除成功' })
  } catch (error) {
    console.error('Batch delete error:', error)
    res.status(500).json({ code: 500, message: '批量删除失败' })
  }
})

// 获取回收站商机列表（仅管理员）
router.get('/recycle-bin/list', async (req, res) => {
  try {
    // 只有管理员可以查看回收站
    if (req.user?.role !== 'admin') {
      return res.status(403).json({ code: 403, message: '需要管理员权限' })
    }

    const { page = 1, pageSize = 50, keyword } = req.query
    const limit = parseInt(pageSize)
    const offset = (parseInt(page) - 1) * limit

    await ensureRecycleBinTable()

    let whereSql = "WHERE type = 'key'"
    const whereParams = []
    if (keyword) {
      whereSql += ' AND (name LIKE ? OR customer_name LIKE ?)'
      whereParams.push(`%${keyword}%`, `%${keyword}%`)
    }

    const countRows = await sequelize.query(
      `SELECT COUNT(*) AS total FROM opportunity_recycle_bin ${whereSql}`,
      { replacements: whereParams, type: Sequelize.QueryTypes.SELECT }
    )
    const total = parseInt(countRows[0].total || 0)

    const [rows] = await sequelize.query(
      `SELECT * FROM opportunity_recycle_bin ${whereSql} ORDER BY closed_at DESC LIMIT ? OFFSET ?`,
      { replacements: [...whereParams, limit, offset] }
    )

    const list = rows.map((r) => {
      let snap = r.snapshot
      if (typeof snap === 'string') {
        try { snap = JSON.parse(snap) } catch { snap = {} }
      }
      snap = snap || {}
      return {
        ...snap,
        id: r.opportunity_id,
        name: r.name,
        customerName: r.customer_name ?? snap.customerName,
        ownerName: r.owner_name ?? snap.ownerName,
        closeReason: r.close_reason,
        closedAt: r.closed_at,
        updatedAt: r.closed_at,
      }
    })

    res.json({
      code: 0,
      message: 'success',
      data: {
        list,
        total,
        page: parseInt(page),
        pageSize: limit,
      },
    })
  } catch (error) {
    console.error('Get recycle bin error:', error)
    res.status(500).json({ code: 500, message: '获取回收站失败' })
  }
})

// 获取赢单商机列表（仅管理员）
router.get('/won/list', async (req, res) => {
  try {
    // 只有管理员可以查看赢单光荣榜
    if (req.user?.role !== 'admin') {
      return res.status(403).json({ code: 403, message: '需要管理员权限' })
    }

    const { page = 1, pageSize = 50, keyword } = req.query
    const limit = parseInt(pageSize)
    const offset = (parseInt(page) - 1) * limit

    await ensureWonTable()

    let whereSql = "WHERE type = 'key'"
    const whereParams = []
    if (keyword) {
      whereSql += ' AND (name LIKE ? OR customer_name LIKE ?)'
      whereParams.push(`%${keyword}%`, `%${keyword}%`)
    }

    const countRows = await sequelize.query(
      `SELECT COUNT(*) AS total FROM opportunity_won ${whereSql}`,
      { replacements: whereParams, type: Sequelize.QueryTypes.SELECT }
    )
    const total = parseInt(countRows[0].total || 0)

    const [rows] = await sequelize.query(
      `SELECT * FROM opportunity_won ${whereSql} ORDER BY won_at DESC LIMIT ? OFFSET ?`,
      { replacements: [...whereParams, limit, offset] }
    )

    const list = rows.map((r) => {
      let snap = r.snapshot
      if (typeof snap === 'string') {
        try { snap = JSON.parse(snap) } catch { snap = {} }
      }
      snap = snap || {}
      return {
        ...snap,
        id: r.opportunity_id,
        name: r.name,
        customerName: r.customer_name ?? snap.customerName,
        ownerName: r.owner_name ?? snap.ownerName,
        wonAt: r.won_at,
        updatedAt: r.won_at,
      }
    })

    res.json({
      code: 0,
      message: 'success',
      data: {
        list,
        total,
        page: parseInt(page),
        pageSize: limit,
      },
    })
  } catch (error) {
    console.error('Get won list error:', error)
    res.status(500).json({ code: 500, message: '获取赢单商机失败' })
  }
})

// 恢复商机（仅管理员）
router.post('/:id/restore', requireEditPermission, async (req, res) => {
  try {
    // 只有管理员可以恢复
    if (req.user?.role !== 'admin') {
      return res.status(403).json({ code: 403, message: '需要管理员权限' })
    }

    const { id } = req.params
    const { userId, userName } = req.user || {}

    await ensureRecycleBinTable()
    const [binRows] = await sequelize.query(
      'SELECT * FROM opportunity_recycle_bin WHERE opportunity_id = ? LIMIT 1',
      { replacements: [id] }
    )
    const bin = binRows[0]
    if (!bin) {
      return res.status(404).json({ code: 404, message: '回收站中未找到该商机' })
    }

    let snap = bin.snapshot
    if (typeof snap === 'string') {
      try { snap = JSON.parse(snap) } catch { snap = {} }
    }
    snap = snap || {}

    const opportunity = await Opportunity.findByPk(id)
    if (!opportunity) {
      return res.status(404).json({ code: 404, message: '商机不存在' })
    }

    // 用关闭前快照恢复（不覆盖主键/时间戳/状态）
    const restoreData = { ...snap }
    delete restoreData.id
    delete restoreData.createdAt
    delete restoreData.updatedAt
    delete restoreData.status
    delete restoreData.closeReason
    restoreData.status = 1
    restoreData.closeReason = null

    await opportunity.update(restoreData)

    // 恢复后按快照阶段同步赢单独立表（若恢复为“赢单”则写回，否则移除）
    await syncWonTable(opportunity)

    // 从回收站删除
    await sequelize.query('DELETE FROM opportunity_recycle_bin WHERE opportunity_id = ?', { replacements: [id] })

    // 记录日志
    await logOperation(userId, userName, 'restore', 'opportunity', id, opportunity.name, null, req.ip)

    res.json({ code: 0, message: '恢复成功', data: opportunity })
  } catch (error) {
    console.error('Restore opportunity error:', error)
    res.status(500).json({ code: 500, message: '恢复商机失败' })
  }
})

// 永久删除商机（仅管理员）
router.delete('/:id/permanent', requireEditPermission, async (req, res) => {
  try {
    // 只有管理员可以永久删除
    if (req.user?.role !== 'admin') {
      return res.status(403).json({ code: 403, message: '需要管理员权限' })
    }

    const { id } = req.params
    const { userId, userName } = req.user || {}

    // 从回收站删除
    await ensureRecycleBinTable()
    await sequelize.query('DELETE FROM opportunity_recycle_bin WHERE opportunity_id = ?', { replacements: [id] })

    // 从商机表彻底删除
    const opportunity = await Opportunity.findOne({ where: { id, type: 'key' } })
    if (opportunity) {
      await logOperation(userId, userName, 'delete', 'opportunity', id, opportunity.name, '永久删除', req.ip)
      await opportunity.destroy({ force: true })
    }

    res.json({ code: 0, message: '永久删除成功' })
  } catch (error) {
    console.error('Permanent delete error:', error)
    res.status(500).json({ code: 500, message: '永久删除失败' })
  }
})

// 获取商机综合详情（含风险信息 + 待办列表）
router.get('/:id/detail', async (req, res) => {
  try {
    const { id } = req.params

    // 1. 商机基本信息
    const opportunity = await Opportunity.findByPk(id, {
      include: [
        { model: User, as: 'owner', attributes: ['id', 'name', 'avatar'] },
        { model: User, as: 'creator', attributes: ['id', 'name'] },
      ],
    })
    if (!opportunity) {
      return res.status(404).json({ code: 404, message: '商机不存在' })
    }

    // 2. 当前活跃风险（由风险规则产生的、未关闭的待办）
    const [activeRisks] = await pool.query(
      `SELECT id, content, due_date AS dueDate, assignee_id AS assigneeId, status, priority,
              risk_level AS riskLevel, rule_id AS ruleId, rule_name AS ruleName,
              source, remark, created_at AS createdAt, completed_at AS completedAt
       FROM todos
       WHERE opportunity_id = ? AND source = 'risk' AND status NOT IN ('completed','cancelled')
       ORDER BY created_at DESC`,
      [id]
    )

    // 3. 该商机所有待办
    const [todos] = await pool.query(
      `SELECT id, content, due_date AS dueDate, assignee_id AS assigneeId, status, priority,
              type, risk_level AS riskLevel, source, remark, created_at AS createdAt,
              completed_at AS completedAt, created_by AS createdBy
       FROM todos
       WHERE opportunity_id = ?
       ORDER BY created_at DESC`,
      [id]
    )

    res.json({
      code: 0,
      message: 'success',
      data: {
        opportunity,
        activeRisks,
        todos,
      },
    })
  } catch (error) {
    console.error('Get opportunity detail error:', error)
    res.status(500).json({ code: 500, message: '获取商机详情失败: ' + error.message })
  }
})

// 商机跟进记录
router.get('/:id/followups', async (req, res) => {
  try {
    const { id } = req.params
    const followups = await TodoFollowup.findAll({
      where: { opportunityId: id },
      include: [
        { model: User, as: 'creator', attributes: ['id', 'name', 'avatar'] },
      ],
      order: [['followupAt', 'DESC']],
    })
    res.json({ code: 0, message: 'success', data: followups })
  } catch (error) {
    console.error('获取跟进记录失败:', error)
    res.status(500).json({ code: 500, message: '获取跟进记录失败' })
  }
})

// 查询单条商机跟进记录
router.get('/:id/followups/:followupId', async (req, res) => {
  try {
    const { id, followupId } = req.params
    const followup = await TodoFollowup.findOne({
      where: { id: followupId, opportunityId: id },
      include: [
        { model: User, as: 'creator', attributes: ['id', 'name', 'avatar'] },
      ],
    })
    if (!followup) {
      return res.status(404).json({ code: 404, message: '跟进记录不存在' })
    }
    res.json({ code: 0, message: 'success', data: followup })
  } catch (error) {
    console.error('获取跟进记录失败:', error)
    res.status(500).json({ code: 500, message: '获取跟进记录失败' })
  }
})

router.post('/:id/followups', requireEditPermission, async (req, res) => {
  try {
    const { id } = req.params
    const { userId, userName } = req.user || {}
    const { type = 'progress', content, progressStatus, nextProgress, nextPlan, followupAt } = req.body || {}

    if (!content || !content.trim()) {
      return res.status(400).json({ code: 400, message: '跟进内容不能为空' })
    }

    const opportunity = await Opportunity.findByPk(id)
    if (!opportunity) {
      return res.status(404).json({ code: 404, message: '商机不存在' })
    }

    const followupAtValue = followupAt ? new Date(followupAt) : new Date()
    const weekNumber = (() => {
      const d = new Date(followupAtValue)
      const yearStart = new Date(d.getFullYear(), 0, 1)
      const weekNum = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + yearStart.getDay() + 1) / 7)
      return `${d.getFullYear()}-W${String(weekNum).padStart(2, '0')}`
    })()

    const record = await TodoFollowup.create({
      id: uuidv4(),
      todoId: id,
      type,
      content: content.trim(),
      progressStatus: progressStatus || null,
      nextProgress: nextProgress || null,
      nextPlan: nextPlan || null,
      weekNumber,
      followupAt: followupAtValue,
      createdBy: userId || 'system',
      opportunityId: id,
    })

    // 如果是"问题待办"类型，同步创建待办事项到待办列表
    if (type === 'issue') {
      const newTodoId = uuidv4()
      await Todo.create({
        id: newTodoId,
        content: content.trim(),
        status: 'pending',
        priority: 'medium',
        opportunityId: id,
        type: 'followup',
        createdBy: userId || 'system',
        source: 'manual',
        weekNumber,
      })

      // 同步到 key_todos 表，确保【重点商机待办】模块能显示该数据
      try {
        await KeyTodo.findOrCreate({
          where: { id: newTodoId },
          defaults: {
            id: newTodoId,
            content: content.trim(),
            status: 'pending',
            priority: 'medium',
            opportunityId: id,
            type: 'followup',
            createdBy: userId || 'system',
            source: 'manual',
            weekNumber,
          },
        })
      } catch (syncErr) {
        console.warn('同步问题待办到 key_todos 失败:', syncErr.message)
      }
    }

    // 同步更新商机的最新进展
    if (nextProgress) {
      const now = dayjs().format('YYYY-MM-DD HH:mm')
      await opportunity.update({ currentProgress: `[${now}] ${nextProgress}` })
    }

    res.json({ code: 0, message: '跟进记录已添加', data: record })
  } catch (error) {
    console.error('添加跟进记录失败:', error)
    res.status(500).json({ code: 500, message: '添加跟进记录失败: ' + error.message })
  }
})

// 更新商机跟进记录
router.put('/:id/followups/:followupId', requireEditPermission, async (req, res) => {
  try {
    const { id, followupId } = req.params
    const { type, content, nextPlan, followupAt } = req.body || {}

    const followup = await TodoFollowup.findOne({ where: { id: followupId, opportunityId: id } })
    if (!followup) {
      return res.status(404).json({ code: 404, message: '跟进记录不存在' })
    }

    if (content !== undefined && (!content || !content.trim())) {
      return res.status(400).json({ code: 400, message: '跟进内容不能为空' })
    }

    const originalContent = followup.content
    const originalType = followup.type

    const updateData = {}
    if (type !== undefined) updateData.type = type
    if (content !== undefined) updateData.content = content.trim()
    if (nextPlan !== undefined) updateData.nextPlan = nextPlan || null
    if (followupAt !== undefined) updateData.followupAt = followupAt ? new Date(followupAt) : followup.followupAt

    await followup.update(updateData)

    // 如果原记录是"问题待办"类型，同步【重点商机待办】及待办列表里对应的数据
    if (originalType === 'issue') {
      const linkWhere = {
        opportunityId: id,
        type: 'followup',
        source: 'manual',
        content: originalContent,
      }
      const newType = type !== undefined ? type : originalType
      if (newType === 'issue') {
        const newContent = content !== undefined ? content.trim() : originalContent
        try {
          await KeyTodo.update({ content: newContent }, { where: linkWhere })
        } catch (syncErr) {
          console.warn('同步更新 key_todos 失败:', syncErr.message)
        }
        try {
          await Todo.update({ content: newContent }, { where: linkWhere })
        } catch (syncErr) {
          console.warn('同步更新 todos 失败:', syncErr.message)
        }
      } else {
        try {
          await KeyTodo.destroy({ where: linkWhere })
        } catch (syncErr) {
          console.warn('同步删除 key_todos 失败:', syncErr.message)
        }
        try {
          await Todo.destroy({ where: linkWhere })
        } catch (syncErr) {
          console.warn('同步删除 todos 失败:', syncErr.message)
        }
      }
    }

    res.json({ code: 0, message: '跟进记录已更新', data: followup })
  } catch (error) {
    console.error('更新跟进记录失败:', error)
    res.status(500).json({ code: 500, message: '更新跟进记录失败: ' + error.message })
  }
})

// 删除商机跟进记录
router.delete('/:id/followups/:followupId', requireEditPermission, async (req, res) => {
  try {
    const { id, followupId } = req.params

    const followup = await TodoFollowup.findOne({ where: { id: followupId, opportunityId: id } })
    if (!followup) {
      return res.status(404).json({ code: 404, message: '跟进记录不存在' })
    }

    // 如果是"问题待办"类型，同步删除【重点商机待办】及待办列表里对应的数据
    if (followup.type === 'issue') {
      const linkWhere = {
        opportunityId: id,
        type: 'followup',
        source: 'manual',
        content: followup.content,
      }
      try {
        await KeyTodo.destroy({ where: linkWhere })
      } catch (syncErr) {
        console.warn('同步删除 key_todos 失败:', syncErr.message)
      }
      try {
        await Todo.destroy({ where: linkWhere })
      } catch (syncErr) {
        console.warn('同步删除 todos 失败:', syncErr.message)
      }
    }

    await followup.destroy()

    res.json({ code: 0, message: '跟进记录已删除', data: null })
  } catch (error) {
    console.error('删除跟进记录失败:', error)
    res.status(500).json({ code: 500, message: '删除跟进记录失败: ' + error.message })
  }
})

// 数据质量分析报告：统计各字段空值率/重复率，标记低价值字段
router.get('/quality-report', async (req, res) => {
  try {
    const [opportunities] = await pool.query('SELECT * FROM opportunities WHERE status = 1')
    const total = opportunities.length
    if (total === 0) {
      return res.json({ code: 200, data: { total: 0, lowValueFields: [], fieldStats: [] } })
    }

    // 需要检查的字段列表
    const fieldsToCheck = [
      { name: 'big_deal_stage', label: '大单阶段', threshold: 0.9 },
      { name: 'big_deal_progress', label: '大单进展', threshold: 0.9 },
      { name: 'opportunity_date', label: '商机获取日期', threshold: 0.5 },
      { name: 'crm_follow_date', label: 'CRM最新跟进日期', threshold: 0.5 },
      { name: 'key_flag', label: '重点商机标记', threshold: 0.5 },
      { name: 'key_type', label: '重点商机类型', threshold: 0.5 },
      { name: 'crm_key_flag', label: 'CRM重点商机标记', threshold: 0.5 },
      { name: 'key_health', label: '重点商机健康度', threshold: 0.5 },
      { name: 'lose_description', label: '输单原因', threshold: 0.9 },
      { name: 'lose_date', label: '输单日期', threshold: 0.9 },
      { name: 'health_basis', label: '健康度判断依据', threshold: 0.9 },
      { name: 'last_month_stage', label: '上月阶段', threshold: 0.9 },
      { name: 'last_quarter_stage', label: '上季度阶段', threshold: 0.9 },
    ]

    const fieldStats = []
    const lowValueFields = []

    for (const field of fieldsToCheck) {
      let nullCount = 0
      let emptyCount = 0
      const values = new Set()

      for (const opp of opportunities) {
        const val = opp[field.name]
        if (val === null || val === undefined) {
          nullCount++
        } else if (String(val).trim() === '' || String(val) === '0') {
          emptyCount++
        }
        if (val !== null && val !== undefined && String(val).trim() !== '') {
          values.add(String(val).trim())
        }
      }

      const nullRate = parseFloat(((nullCount + emptyCount) / total).toFixed(2))
      const distinctCount = values.size
      const nonEmptyCount = total - nullCount - emptyCount
      const duplicateRate = nonEmptyCount > 0
        ? parseFloat(((nonEmptyCount - distinctCount) / nonEmptyCount).toFixed(2))
        : 0

      const isLowValue = nullRate >= field.threshold || (nonEmptyCount > 0 && distinctCount <= 2 && duplicateRate > 0.5)

      const stat = {
        field: field.name,
        label: field.label,
        total,
        nullCount: nullCount + emptyCount,
        nullRate,
        distinctCount,
        duplicateRate,
        isLowValue,
      }
      fieldStats.push(stat)

      if (isLowValue) {
        lowValueFields.push(stat)
      }
    }

    res.json({
      code: 200,
      data: {
        total,
        fieldStats,
        lowValueFields,
      },
    })
  } catch (error) {
    console.error('Quality report error:', error)
    res.status(500).json({ code: 500, message: '数据质量分析失败' })
  }
})

// 导出全部重点商机为 Excel
router.get('/export', async (req, res) => {
  try {
    // 与【商机跟进】列表保持一致：仅导出当前跟进中的重点商机，排除已赢单商机（赢单数据在赢单独立表中）
    const rows = await Opportunity.findAll({
      where: { type: 'key', status: 1, stage: { [Op.ne]: '赢单' } },
      order: [['level', 'ASC'], ['predictedAmount', 'DESC']],
      raw: true,
    })

    const workbook = new ExcelJS.Workbook()
    const sheet = workbook.addWorksheet('重点商机')

    sheet.columns = [
      { header: '序号', key: 'index', width: 6 },
      { header: '商机名称', key: 'name', width: 28 },
      { header: '客户名称', key: 'customerName', width: 22 },
      { header: '客户经理', key: 'ownerName', width: 12 },
      { header: '大区', key: 'region', width: 12 },
      { header: '省份', key: 'province', width: 10 },
      { header: '预计签约金额(元)', key: 'predictedAmount', width: 18 },
      { header: '预计毛利(元)', key: 'profit', width: 16 },
      { header: '关联产品', key: 'products', width: 20 },
      { header: '商机阶段', key: 'stage', width: 14 },
      { header: '主责售前', key: 'presalesOwner', width: 12 },
      { header: '签单预测', key: 'expectedCloseDate', width: 14 },
      { header: '项目级别', key: 'level', width: 10 },
      { header: '最新进展', key: 'currentProgress', width: 30 },
      { header: '项目风险', key: 'projectRisk', width: 12 },
      { header: '风险描述', key: 'riskDescription', width: 24 },
      { header: '风险措施', key: 'riskMeasures', width: 24 },
      { header: '下步计划', key: 'nextPlan', width: 24 },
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
        ownerName: row.ownerName || row.ownerId || '',
        region: row.region || '',
        province: row.province || '',
        predictedAmount: Number(row.predictedAmount) || 0,
        profit: Number(row.profit) || 0,
        products: row.products || '',
        stage: row.stage || '',
        presalesOwner: row.presalesOwner || '',
        expectedCloseDate: row.expectedCloseDate || '',
        level: row.level || '',
        currentProgress: row.currentProgress || '',
        projectRisk: row.projectRisk || '',
        riskDescription: row.riskDescription || '',
        riskMeasures: row.riskMeasures || '',
        nextPlan: row.nextPlan || '',
      })
    })

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    res.setHeader('Content-Disposition', `attachment; filename="key_opportunities_${dayjs().format('YYYYMMDD_HHmmss')}.xlsx"`)
    await workbook.xlsx.write(res)
    res.end()
  } catch (error) {
    console.error('[opportunity] export error:', error)
    res.status(500).json({ code: 500, message: '导出失败' })
  }
})

// 非 UUID 参数或未匹配路由 → 404
router.all('*', (req, res) => {
  res.status(404).json({ code: 404, message: 'Not found' })
})

export default router
