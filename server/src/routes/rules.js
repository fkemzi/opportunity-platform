import express from 'express'
import mysql from 'mysql2/promise'
import { v4 as uuidv4 } from 'uuid'

const router = express.Router()

// 创建数据库连接池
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

// ========== 重点商机判定规则 ==========

// 获取重点商机判定规则列表
router.get('/key-rules', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM key_opportunity_rules ORDER BY priority DESC, id ASC')
    res.json({ code: 200, data: rows })
  } catch (error) {
    console.error('Get key rules error:', error)
    res.status(500).json({ code: 500, message: '获取规则列表失败' })
  }
})

// 创建重点商机判定规则
router.post('/key-rules', async (req, res) => {
  try {
    console.log('[DEBUG] POST /key-rules body:', JSON.stringify(req.body))
    const { name, field, operator, value, logic = 'AND', priority = 0, remark, enabled = 1 } = req.body
    console.log('[DEBUG] parsed enabled:', enabled, 'type:', typeof enabled)

    if (!name || !field || !operator || value === undefined) {
      return res.status(400).json({ code: 400, message: '缺少必填字段' })
    }

    const [result] = await pool.query(
      `INSERT INTO key_opportunity_rules (name, field, operator, value, logic, priority, remark, enabled)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [name, field, operator, String(value), logic, priority, remark || null, enabled ? 1 : 0]
    )
    console.log('[DEBUG] inserted enabled:', enabled ? 1 : 0)

    res.json({ code: 200, data: { id: result.insertId }, message: '创建成功' })
  } catch (error) {
    console.error('Create key rule error:', error)
    res.status(500).json({ code: 500, message: '创建规则失败' })
  }
})

// 更新重点商机判定规则
router.put('/key-rules/:id', async (req, res) => {
  try {
    const { id } = req.params
    const { name, field, operator, value, logic, priority, enabled, remark } = req.body

    // 构建动态更新字段
    const updates = []
    const params = []

    if (name !== undefined) {
      updates.push('name = ?')
      params.push(name)
    }
    if (field !== undefined) {
      updates.push('field = ?')
      params.push(field)
    }
    if (operator !== undefined) {
      updates.push('operator = ?')
      params.push(operator)
    }
    if (value !== undefined) {
      updates.push('value = ?')
      params.push(String(value))
    }
    if (logic !== undefined) {
      updates.push('logic = ?')
      params.push(logic)
    }
    if (priority !== undefined) {
      updates.push('priority = ?')
      params.push(priority)
    }
    if (enabled !== undefined) {
      updates.push('enabled = ?')
      params.push(enabled ? 1 : 0)
    }
    if (remark !== undefined) {
      updates.push('remark = ?')
      params.push(remark)
    }

    if (updates.length === 0) {
      return res.status(400).json({ code: 400, message: '没有需要更新的字段' })
    }

    params.push(id)
    await pool.query(`UPDATE key_opportunity_rules SET ${updates.join(', ')} WHERE id = ?`, params)

    res.json({ code: 200, message: '更新成功' })
  } catch (error) {
    console.error('Update key rule error:', error)
    res.status(500).json({ code: 500, message: '更新规则失败' })
  }
})

// 删除重点商机判定规则
router.delete('/key-rules/:id', async (req, res) => {
  try {
    const { id } = req.params
    await pool.query('DELETE FROM key_opportunity_rules WHERE id = ?', [id])
    res.json({ code: 200, message: '删除成功' })
  } catch (error) {
    console.error('Delete key rule error:', error)
    res.status(500).json({ code: 500, message: '删除规则失败' })
  }
})

// ========== 风险判定规则 ==========

// 获取风险判定规则列表
router.get('/risk-rules', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM risk_rules ORDER BY level DESC, id ASC')
    res.json({ code: 200, data: rows })
  } catch (error) {
    console.error('Get risk rules error:', error)
    res.status(500).json({ code: 500, message: '获取风险规则列表失败' })
  }
})

// 创建风险判定规则
router.post('/risk-rules', async (req, res) => {
  try {
    const { name, type, field, operator, value, params, level = 'medium', enabled = 1, remark } = req.body

    if (!name || !type) {
      return res.status(400).json({ code: 400, message: '缺少必填字段' })
    }

    const [result] = await pool.query(
      `INSERT INTO risk_rules (name, type, field, operator, value, params, level, enabled, remark)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        name,
        type,
        field || null,
        operator || null,
        value || null,
        params ? JSON.stringify(params) : null,
        level,
        enabled ? 1 : 0,
        remark || null,
      ]
    )

    res.json({ code: 200, data: { id: result.insertId }, message: '创建成功' })
  } catch (error) {
    console.error('Create risk rule error:', error)
    res.status(500).json({ code: 500, message: '创建风险规则失败' })
  }
})

// 更新风险判定规则
router.put('/risk-rules/:id', async (req, res) => {
  try {
    const { id } = req.params
    const { name, type, field, operator, value, params, level, enabled, remark } = req.body

    await pool.query(
      `UPDATE risk_rules 
       SET name = COALESCE(?, name),
           type = COALESCE(?, type),
           field = COALESCE(?, field),
           operator = COALESCE(?, operator),
           value = COALESCE(?, value),
           params = COALESCE(?, params),
           level = COALESCE(?, level),
           enabled = COALESCE(?, enabled),
           remark = COALESCE(?, remark)
       WHERE id = ?`,
      [name, type, field, operator, value, params ? JSON.stringify(params) : null, level, enabled, remark, id]
    )

    res.json({ code: 200, message: '更新成功' })
  } catch (error) {
    console.error('Update risk rule error:', error)
    res.status(500).json({ code: 500, message: '更新风险规则失败' })
  }
})

// 删除风险判定规则
router.delete('/risk-rules/:id(\\d+)', async (req, res) => {
  try {
    const { id } = req.params
    await pool.query('DELETE FROM risk_rules WHERE id = ?', [id])
    res.json({ code: 200, message: '删除成功' })
  } catch (error) {
    console.error('Delete risk rule error:', error)
    res.status(500).json({ code: 500, message: '删除风险规则失败' })
  }
})

// ========== 判定执行 ==========

// 全部规则并行使用 OR 逻辑：任一条匹配即判定通过
// 规则按 priority DESC / id ASC 排序
function evaluateRuleChain(opportunity, rules, customFieldValues) {
  if (rules.length === 0) return { matched: false, results: [] }
  const results = []
  let matched = false
  for (let i = 0; i < rules.length; i++) {
    const rule = rules[i]
    const match = evaluateRule(opportunity, rule, customFieldValues)
    results.push({ ruleId: rule.id, ruleName: rule.name, matched: match, logic: 'OR' })
    if (match) matched = true
  }
  return { matched, results }
}

// 根据规则判定商机是否为重点
router.post('/evaluate/:opportunityId', async (req, res) => {
  try {
    const { opportunityId } = req.params
    const { type = 'key' } = req.body

    const tableName = type === 'key' ? 'key_opportunity_rules' : 'risk_rules'
    const [rules] = await pool.query(`SELECT * FROM ${tableName} WHERE enabled = 1 ORDER BY priority DESC, id ASC`)

    const [opportunities] = await pool.query('SELECT * FROM opportunities WHERE id = ?', [opportunityId])

    if (opportunities.length === 0) {
      return res.status(404).json({ code: 404, message: '商机不存在' })
    }

    const opportunity = opportunities[0]

    let isMatch
    let ruleResults
    if (type === 'key') {
      const chain = evaluateRuleChain(opportunity, rules)
      isMatch = chain.matched
      ruleResults = chain.results
    } else {
      // 风险规则：任一命中即判定
      ruleResults = rules.map(rule => {
        const matched = evaluateRule(opportunity, rule)
        return { ruleId: rule.id, ruleName: rule.name, matched }
      })
      isMatch = ruleResults.some(r => r.matched)
    }

    res.json({
      code: 200,
      data: {
        opportunityId,
        type,
        matched: isMatch,
        ruleResults,
        opportunity,
      },
    })
  } catch (error) {
    console.error('Evaluate opportunity error:', error)
    res.status(500).json({ code: 500, message: '判定执行失败' })
  }
})

// 批量判定商机
router.post('/evaluate-batch', async (req, res) => {
  try {
    const { opportunityIds, type = 'key' } = req.body

    if (!opportunityIds || !Array.isArray(opportunityIds)) {
      return res.status(400).json({ code: 400, message: '请提供商机ID列表' })
    }

    const tableName = type === 'key' ? 'key_opportunity_rules' : 'risk_rules'
    const [rules] = await pool.query(`SELECT * FROM ${tableName} WHERE enabled = 1 ORDER BY priority DESC, id ASC`)

    const placeholders = opportunityIds.map(() => '?').join(',')
    const [opportunities] = await pool.query(`SELECT * FROM opportunities WHERE id IN (${placeholders})`, opportunityIds)

    const results = opportunities.map(opp => {
      let isMatch
      let ruleResults
      if (type === 'key') {
        const chain = evaluateRuleChain(opp, rules)
        isMatch = chain.matched
        ruleResults = chain.results
      } else {
        ruleResults = rules.map(rule => ({
          ruleId: rule.id,
          ruleName: rule.name,
          matched: evaluateRule(opp, rule),
        }))
        isMatch = ruleResults.some(r => r.matched)
      }

      return {
        opportunityId: opp.id,
        opportunityName: opp.name,
        matched: isMatch,
        ruleResults,
      }
    })

    res.json({
      code: 200,
      data: {
        total: opportunities.length,
        matched: results.filter(r => r.matched).length,
        results,
      },
    })
  } catch (error) {
    console.error('Batch evaluate error:', error)
    res.status(500).json({ code: 500, message: '批量判定失败' })
  }
})

// 字段名映射：驼峰格式 -> 数据库下划线格式
const fieldNameMap = {
  name: 'name',
  predictedAmount: 'predicted_amount',
  profit: 'profit',
  level: 'level',
  stage: 'stage',
  region: 'region',
  customerName: 'customer_name',
  customerType: 'customer_type',
  customerLevel: 'customer_level',
  productType: 'product_type',
  l1l2: 'l1l2',
  department: 'department',
  city: 'city',
  province: 'province',
}

// 规则判定函数
function evaluateRule(opportunity, rule, customFieldValues) {
  // 支持自定义字段：field 以 "cf:" 开头 → 从 customFieldValues 取值
  if (typeof rule.field === 'string' && rule.field.startsWith('cf:')) {
    const fieldCode = rule.field.slice(3) // 去掉 "cf:" 前缀
    if (!customFieldValues || !customFieldValues[fieldCode]) return false
    const fieldValue = String(customFieldValues[fieldCode] || '').toLowerCase()
    const valueStr = String(rule.value || '').toLowerCase()
    switch (rule.operator) {
      case '=':
      case '==':
        return fieldValue === valueStr
      case '!=':
        return fieldValue !== valueStr
      case 'contains':
        return fieldValue.includes(valueStr)
      case 'notContains':
        return !fieldValue.includes(valueStr)
      case 'notEmpty':
        return fieldValue.length > 0
      case 'isEmpty':
        return fieldValue.length === 0
      default:
        return false
    }
  }
  
  // 获取数据库字段名
  const dbField = fieldNameMap[rule.field] || rule.field
  const fieldValue = opportunity[dbField]

  if (fieldValue === undefined || fieldValue === null) {
    console.log(`自动升级调试 - 字段 ${rule.field} (db: ${dbField}) 值为空`)
    return false
  }

  const compareValue = rule.value
  const fieldNum = parseFloat(fieldValue)
  const compareNum = parseFloat(compareValue)
  const fieldStr = String(fieldValue).toLowerCase()
  const valueStr = String(compareValue).toLowerCase()

  // 对于金额字段，需要处理单位转换
  // 数据库存储的是"元"，规则配置可能是"万元"
  // 如果数据值远大于规则值（比如 > 10000 且规则值 < 10000），认为是元 vs 万元
  let normalizedFieldValue = fieldNum
  let normalizedCompareValue = compareNum

  // 金额字段特殊处理：数据库统一以"元"存储，规则值 <= 10000 时视为"万元"
  if (dbField === 'predicted_amount' || dbField === 'profit') {
    if (compareNum <= 10000 && compareNum > 0) {
      normalizedCompareValue = compareNum * 10000
    }
  }

  let result = false
  switch (rule.operator) {
    case '>=':
      result = normalizedFieldValue >= normalizedCompareValue
      break
    case '<=':
      result = normalizedFieldValue <= normalizedCompareValue
      break
    case '>':
      result = normalizedFieldValue > normalizedCompareValue
      break
    case '<':
      result = normalizedFieldValue < normalizedCompareValue
      break
    case '=':
    case '==':
      result = fieldStr === valueStr
      break
    case '!=':
      result = fieldStr !== valueStr
      break
    case 'in':
      result = valueStr
        .split(',')
        .map(v => v.trim())
        .includes(fieldStr)
      break
    case 'notIn':
      result = !valueStr
        .split(',')
        .map(v => v.trim())
        .includes(fieldStr)
      break
    case 'contains':
      result = fieldStr.includes(valueStr)
      break
    case 'notContains':
      result = !fieldStr.includes(valueStr)
      break
    default:
      result = false
  }

  return result
}

// 自动升级符合条件的商机为重点项目
router.post('/auto-upgrade', async (req, res) => {
  try {
    const [rules] = await pool.query(
      'SELECT * FROM key_opportunity_rules WHERE enabled = 1 ORDER BY priority DESC, id ASC'
    )

    console.log('自动升级 - 获取到的规则:', rules.length, '条')
    if (rules.length > 0) {
      console.log('自动升级 - 规则详情:')
      rules.forEach((rule, index) => {
        console.log(`  规则${index + 1}: ${rule.name} (字段: ${rule.field}, 操作: ${rule.operator}, 值: ${rule.value}, 关系: ${rule.logic || 'AND'})`)
      })
    }

    if (rules.length === 0) {
      return res.json({ code: 200, message: '没有启用的规则', data: { upgradedCount: 0, totalScanned: 0 } })
    }

    const [opportunities] = await pool.query(`SELECT * FROM opportunities WHERE type = 'normal' AND status = 1`)
    console.log('自动升级 - 获取到的普通商机:', opportunities.length, '条')

    // 加载所有商机的自定义字段值，用于 cf: 开头的规则判定
    let oppCustomFieldValues = {}
    if (opportunities.length > 0) {
      const cfRules = rules.filter(r => typeof r.field === 'string' && r.field.startsWith('cf:'))
      if (cfRules.length > 0) {
        const oppIds = opportunities.map(o => o.id)
        const cfPlaceholders = oppIds.map(() => '?').join(',')
        const cfCodes = cfRules.map(r => r.field.slice(3))
        const cfCodePlaceholders = cfCodes.map(() => '?').join(',')
        const [cfValues] = await pool.query(
          `SELECT v.opportunity_id, cf.field_code, v.value AS field_value
           FROM opportunity_custom_field_values v
           JOIN custom_fields cf ON cf.id = v.field_id
           WHERE v.opportunity_id IN (${cfPlaceholders}) AND cf.field_code IN (${cfCodePlaceholders})`,
          [...oppIds, ...cfCodes]
        )
        for (const row of cfValues) {
          if (!oppCustomFieldValues[row.opportunity_id]) {
            oppCustomFieldValues[row.opportunity_id] = {}
          }
          oppCustomFieldValues[row.opportunity_id][row.field_code] = row.field_value
        }
        console.log('自动升级 - 加载了', Object.keys(oppCustomFieldValues).length, '个商机的自定义字段值')
      }
    }

    const toUpgrade = [] // { id, reason }
    const failedDetails = []

    for (let i = 0; i < opportunities.length; i++) {
      const opp = opportunities[i]
      const cfValues = oppCustomFieldValues[opp.id]
      const chain = evaluateRuleChain(opp, rules, cfValues)

      if (chain.matched) {
        // 构建命中原因：收集所有命中的规则描述
        const matchedRules = chain.results.filter(r => r.matched)
        const reasons = matchedRules.map(r => {
          const rule = rules.find(rr => rr.id === r.ruleId)
          if (!rule) return r.ruleName
          switch (rule.field) {
            case 'predictedAmount': {
              const amtRaw = parseFloat(opp.predicted_amount || 0)
              const amt = amtRaw > 10000 ? (amtRaw / 10000).toFixed(0) : amtRaw.toFixed(0)
              const unit = amtRaw > 10000 ? '万' : '元'
              const thresholdRaw = parseFloat(rule.value)
              // 若数据是元(>10000)且规则值是万元(<=10000)，规则值即为万元
              const threshold = thresholdRaw <= 10000
                ? thresholdRaw.toFixed(0)
                : (thresholdRaw / 10000).toFixed(0)
              return `签约金额${amt}${unit}≥${threshold}万`
            }
            case 'profit': {
              const profitRaw = parseFloat(opp.profit || 0)
              const profit = profitRaw > 10000 ? (profitRaw / 10000).toFixed(0) : profitRaw.toFixed(0)
              const unit = profitRaw > 10000 ? '万' : '元'
              const thresholdRaw = parseFloat(rule.value)
              const threshold = thresholdRaw <= 10000
                ? thresholdRaw.toFixed(0)
                : (thresholdRaw / 10000).toFixed(0)
              return `税后毛利${profit}${unit}≥${threshold}万`
            }
            case 'name':
              return `智算项目`
            default:
              return rule.name
          }
        })
        toUpgrade.push({ id: opp.id, reason: reasons.join('；') })
      } else if (failedDetails.length < 5) {
        // 找到第一条未通过的非 OR 规则
        const firstFail = chain.results.find(r => !r.matched && r.logic !== 'OR')
        const lastResult = chain.results[chain.results.length - 1]
        failedDetails.push({
          oppId: opp.id,
          oppName: opp.name || `商机${opp.id}`,
          failedRule: firstFail ? `规则"${firstFail.ruleName}"` : '评估链',
          reason: firstFail
            ? `未通过: ${firstFail.ruleName}`
            : `链式判定结果=失败，参与规则=${chain.results.map(r => `${r.ruleName}(${r.matched ? '✓' : '✗'})`).join(', ')}`,
        })
      }
    }

    console.log('自动升级 - 符合条件的商机:', toUpgrade.length, '条')
    if (failedDetails.length > 0) {
      console.log('自动升级 - 前5个商机未匹配原因:')
      failedDetails.forEach((detail, index) => {
        console.log(`  ${index + 1}. [${detail.oppName}] ${detail.failedRule}: ${detail.reason}`)
      })
    }

    // 获取当前用户信息
    const userId = req.user?.userId
    const userName = req.user?.name || '系统自动升级'

    let batchId = null
    let reviewInsertCount = 0
    let reviewUpdateCount = 0

    // 写入复核商机池（不再直接升级到重点商机表）
    if (toUpgrade.length > 0) {
      const upgradeIds = toUpgrade.map(item => item.id)
      const idsPlaceholders = upgradeIds.map(() => '?').join(',')

      // 1. 创建复核批次
      batchId = uuidv4()
      const batchName = `系统自动升级_${new Date().toISOString().slice(0, 10)}`
      await pool.query(
        `INSERT INTO import_batches (id, batch_name, total_count, success_count, duplicate_count, key_duplicate_count, status, imported_by, imported_at, created_at, updated_at)
         VALUES (?, ?, ?, 0, 0, 0, 'completed', ?, NOW(), NOW(), NOW())`,
        [batchId, batchName, toUpgrade.length, userId || null]
      )
      console.log(`自动升级 - 已创建复核批次: ${batchId} (${batchName})`)

      // 2. 获取符合条件商机的完整数据
      const [matchedOpps] = await pool.query(
        `SELECT * FROM opportunities WHERE id IN (${idsPlaceholders})`,
        upgradeIds
      )

      // 3. 按商机名检测去重后写入 review_opportunities 表（复核池）
      //    若同名商机已存在 → 更新；不存在 → 新增
      for (const opp of matchedOpps) {
        try {
          // 查询复核池中是否已存在同名商机（同时获取当前状态用于判断是否需要恢复）
          const [existing] = await pool.query(
            'SELECT id, review_status FROM review_opportunities WHERE name = ? LIMIT 1',
            [opp.name]
          )

          if (existing.length > 0) {
            // 已存在 → 更新商机数据
            const existingId = existing[0].id
            const currentStatus = existing[0].review_status
            // 已通过 → 已选中（重新走复核流程）；已选中/已淘汰/待复核 等保持原状态不变
            const newStatus = currentStatus === 'approved' ? 'selected' : currentStatus
            await pool.query(
              `UPDATE review_opportunities SET
                batch_id = ?, customer_name = ?, region = ?, province = ?, city = ?, district = ?,
                predicted_amount = ?, profit = ?, project_total_profit = ?, products = ?, product_type = ?,
                stage = ?, level = ?, owner_name = ?, presales_owner = ?,
                expected_close_date = ?, expected_sign_date = ?, solution_manager = ?, competitors = ?,
                current_progress = ?, next_plan = ?, risks = ?, project_risk = ?,
                requirement_scenario = ?, customer_type = ?, customer_level = ?, company_category = ?, level1_industry = ?,
                opportunity_source = ?, department = ?, opportunity_date = ?, crm_follow_date = ?,
                receive_confidence = ?, contract_confidence = ?, operator_project_type = ?,
                is_big_deal = ?, big_deal_stage = ?, big_deal_progress = ?, contract_path = ?,
                l1l2 = ?, crm_id = ?, opportunity_code = ?,
                final_user = ?, shared_person = ?, budget_approved = ?, customer_won = ?, is_contracted = ?, is_pure_cooperation = ?,
                opportunity_provider = ?, current_support = ?, org_category = ?,
                key_flag = ?, crm_key_flag = ?, key_health = ?, health_basis = ?, key_type = ?,
                lose_description = ?, lose_date = ?, create_date = ?,
                month_value = ?, year_value = ?, quarter = ?, unfollowed_days = ?,
                crm_status = ?, last_month_stage = ?, last_quarter_stage = ?, customer_stage = ?,
                review_status = ?, updated_at = NOW()
              WHERE id = ?`,
              [
                batchId,
                opp.customer_name, opp.region, opp.province, opp.city, opp.district,
                opp.predicted_amount || 0, opp.profit || 0, opp.project_total_profit || 0, opp.products, opp.product_type,
                opp.stage || '1-发现商机', opp.level || 'C', opp.owner_name, opp.presales_owner,
                opp.expected_close_date, opp.expected_sign_date, opp.solution_manager, opp.competitors,
                opp.current_progress, opp.next_plan, opp.risks, opp.project_risk || '无风险',
                opp.requirement_scenario, opp.customer_type, opp.customer_level, opp.company_category, opp.level1_industry,
                opp.opportunity_source, opp.department, opp.opportunity_date, opp.crm_follow_date,
                opp.receive_confidence, opp.contract_confidence, opp.operator_project_type,
                opp.is_big_deal || 0, opp.big_deal_stage, opp.big_deal_progress, opp.contract_path,
                opp.l1l2, opp.crm_id, opp.opportunity_code,
                opp.final_user, opp.shared_person, opp.budget_approved, opp.customer_won || 0, opp.is_contracted || 0, opp.is_pure_cooperation || 0,
                opp.opportunity_provider, opp.current_support, opp.org_category,
                opp.key_flag || 0, opp.crm_key_flag, opp.key_health, opp.health_basis, opp.key_type,
                opp.lose_description, opp.lose_date, opp.create_date,
                opp.month_value, opp.year_value, opp.quarter, opp.unfollowed_days || 0,
                opp.crm_status, opp.last_month_stage, opp.last_quarter_stage, opp.customer_stage,
                newStatus, existingId
              ]
            )
            reviewUpdateCount++
            console.log(`自动升级 - 更新已存在的复核商机: ${opp.name} (id: ${existingId}, 旧状态: ${currentStatus}, 新状态: ${newStatus})`)
          } else {
            // 不存在 → 新增
            await pool.query(
              `INSERT INTO review_opportunities (
               id, batch_id, name, customer_name, region, province, city, district,
               predicted_amount, profit, project_total_profit, products, product_type,
               stage, level, owner_name, presales_owner,
               expected_close_date, expected_sign_date, solution_manager, competitors,
               current_progress, next_plan, risks, project_risk,
               requirement_scenario, customer_type, customer_level, company_category, level1_industry,
               opportunity_source, department, opportunity_date, crm_follow_date,
               receive_confidence, contract_confidence, operator_project_type,
               is_big_deal, big_deal_stage, big_deal_progress, contract_path,
               l1l2, crm_id, opportunity_code,
               final_user, shared_person, budget_approved, customer_won, is_contracted, is_pure_cooperation,
               opportunity_provider, current_support, org_category,
               key_flag, crm_key_flag, key_health, health_basis, key_type,
               lose_description, lose_date, create_date,
               month_value, year_value, quarter, unfollowed_days,
               crm_status, last_month_stage, last_quarter_stage, customer_stage,
               created_by, review_status, created_at, updated_at
             ) VALUES (
               UUID(), ?, ?, ?, ?, ?, ?, ?,
               ?, ?, ?, ?, ?,
               ?, ?, ?, ?,
               ?, ?, ?, ?,
               ?, ?, ?, ?,
               ?, ?, ?, ?, ?,
               ?, ?, ?, ?,
               ?, ?, ?,
               ?, ?, ?, ?,
               ?, ?, ?,
               ?, ?, ?, ?, ?, ?,
               ?, ?, ?,
               ?, ?, ?, ?, ?,
               ?, ?, ?,
               ?, ?, ?, ?,
               ?, ?, ?, ?,
               ?, 'pending', NOW(), NOW()
             )`,
              [
                batchId,
                opp.name, opp.customer_name, opp.region, opp.province, opp.city, opp.district,
                opp.predicted_amount || 0, opp.profit || 0, opp.project_total_profit || 0, opp.products, opp.product_type,
                opp.stage || '1-发现商机', opp.level || 'C', opp.owner_name, opp.presales_owner,
                opp.expected_close_date, opp.expected_sign_date, opp.solution_manager, opp.competitors,
                opp.current_progress, opp.next_plan, opp.risks, opp.project_risk || '无风险',
                opp.requirement_scenario, opp.customer_type, opp.customer_level, opp.company_category, opp.level1_industry,
                opp.opportunity_source, opp.department, opp.opportunity_date, opp.crm_follow_date,
                opp.receive_confidence, opp.contract_confidence, opp.operator_project_type,
                opp.is_big_deal || 0, opp.big_deal_stage, opp.big_deal_progress, opp.contract_path,
                opp.l1l2, opp.crm_id, opp.opportunity_code,
                opp.final_user, opp.shared_person, opp.budget_approved, opp.customer_won || 0, opp.is_contracted || 0, opp.is_pure_cooperation || 0,
                opp.opportunity_provider, opp.current_support, opp.org_category,
                opp.key_flag || 0, opp.crm_key_flag, opp.key_health, opp.health_basis, opp.key_type,
                opp.lose_description, opp.lose_date, opp.create_date,
                opp.month_value, opp.year_value, opp.quarter, opp.unfollowed_days || 0,
                opp.crm_status, opp.last_month_stage, opp.last_quarter_stage, opp.customer_stage,
                opp.created_by
              ]
            )
            reviewInsertCount++
          }
        } catch (err) {
          console.error(`自动升级 - 写入复核池失败 (商机: ${opp.name}):`, err.message)
        }
      }

      // 更新批次统计
      const totalCount = reviewInsertCount + reviewUpdateCount
      await pool.query(
        `UPDATE import_batches SET success_count = ? WHERE id = ?`,
        [totalCount, batchId]
      )

      console.log(`自动升级 - 新增 ${reviewInsertCount} 条、更新 ${reviewUpdateCount} 条复核商机（批次 ${batchId}）`)
    }

    res.json({
      code: 200,
      message: '自动升级完成',
      data: {
        upgradedCount: toUpgrade.length,
        insertedCount: reviewInsertCount,
        updatedCount: reviewUpdateCount,
        totalScanned: opportunities.length,
        matchedRules: rules.length,
        reviewBatchId: toUpgrade.length > 0 ? batchId : null,
        failedSample: failedDetails,
      },
    })
  } catch (error) {
    console.error('Auto upgrade error:', error)
    res.status(500).json({ code: 500, message: '自动升级失败: ' + (error.message || error) })
  }
})

export default router
