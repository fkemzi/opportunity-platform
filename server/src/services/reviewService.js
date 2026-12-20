/**
 * 复核服务 — 复核流程编排, 审批通过写入重点商机
 *
 * 流程:
 * 1. 筛选阶段: pending → selected/rejected (批量操作)
 * 2. 审批阶段: selected → approved (触发写入重点商机表)
 * 3. 二次去重: 写入前再次检查重点商机表是否有重复
 */
import { v4 as uuidv4 } from 'uuid'
import { ReviewOpportunity, Opportunity, ImportBatch } from '../models/index.js'
import { sequelize } from '../config/database.js'
import { Op } from 'sequelize'

const LOG_PREFIX = '[复核服务]'

/**
 * 获取批次内复核统计
 * @param {string} batchId
 * @returns {Object} { total, pending, selected, approved, rejected }
 */
export async function getBatchStats(batchId) {
  const stats = await ReviewOpportunity.findAll({
    where: { batchId },
    attributes: [
      'reviewStatus',
      [sequelize.fn('COUNT', sequelize.col('id')), 'count'],
    ],
    group: ['review_status'],
  })

  const result = { total: 0, pending: 0, selected: 0, approved: 0, rejected: 0 }
  for (const s of stats) {
    const count = parseInt(s.getDataValue('count'), 10)
    result[s.reviewStatus] = count
    result.total += count
  }
  return result
}

/**
 * 批量更新复核状态 (pending → selected / rejected)
 *
 * @param {Array<string>} ids 复核商机 ID 列表
 * @param {string} newStatus 目标状态: selected | rejected | pending
 * @param {Object} reviewer 复核人信息 { userId, userName }
 * @param {string} notes 复核备注(可选)
 * @returns {Object} { affectedCount, updatedIds }
 */
export async function batchUpdateStatus(ids, newStatus, reviewer, notes) {
  if (!ids || ids.length === 0) return { affectedCount: 0, updatedIds: [] }

  const validStatuses = ['selected', 'rejected', 'pending']
  if (!validStatuses.includes(newStatus)) {
    throw new Error(`无效的复核状态: ${newStatus}, 允许: ${validStatuses.join(', ')}`)
  }

  const now = new Date()
  const updateData = {
    reviewStatus: newStatus,
    reviewerId: reviewer.userId || null,
    reviewerName: reviewer.userName || null,
    reviewedAt: now,
  }

  if (notes !== undefined) {
    updateData.reviewNotes = notes
  }

  const [affectedCount] = await ReviewOpportunity.update(updateData, {
    where: { id: ids },
  })

  console.log(
    `${LOG_PREFIX} 批量复核: ${ids.length} 条 → "${newStatus}", 实际更新 ${affectedCount} 条`
  )

  return { affectedCount, updatedIds: ids }
}

/**
 * 审批通过: 将复核通过的商机写入重点商机表
 *
 * 步骤:
 * 1. 二次去重 (检查是否已被其他人写入)
 * 2. INSERT INTO opportunities (type='key')
 * 3. 回写 review_opportunities.promoted_to_id
 * 4. 更新 review_opportunities.status = 'approved'
 *
 * @param {Array<string>} ids 待审批的复核商机 ID 列表
 * @param {Object} operator 操作人 { userId, userName }
 * @returns {Object} { promoted, skipped, errors }
 */
export async function approveOpportunities(ids, operator) {
  if (!ids || ids.length === 0) {
    return { promoted: [], skipped: [], errors: [] }
  }

  // 取选中的复核记录
  const reviewRecords = await ReviewOpportunity.findAll({
    where: { id: ids, reviewStatus: 'selected' },
  })

  if (reviewRecords.length === 0) {
    console.log(`${LOG_PREFIX} 审批: 无 selected 状态的记录可审批`)
    return { promoted: [], skipped: [], errors: [] }
  }

  // 获取重点商机表现有列表（按商机名去重）——仅正常跟进中的记录（status=1 且非赢单）
  const existingOpps = await Opportunity.findAll({
    where: { type: 'key', status: 1, stage: { [Op.ne]: '赢单' } },
    attributes: ['id', 'name', 'customerName'],
    raw: true,
  })
  // 构建 name → opportunity 映射，用于按商机名称去重
  const nameMap = new Map()
  for (const opp of existingOpps) {
    if (opp.name) {
      nameMap.set(opp.name.trim(), opp)
    }
  }

  // 获取已存在于【赢单光荣榜】（stage='赢单'）与【商机回收站】（status=0）的重点商机（按商机名）
  // 用途：升级时若商机名已存在于光荣榜/回收站，则【重点跟进】列表需去重该商机，不再重复写入
  const terminalOpps = await Opportunity.findAll({
    where: {
      type: 'key',
      [Op.or]: [{ stage: '赢单' }, { status: 0 }],
    },
    attributes: ['id', 'name', 'stage'],
    raw: true,
  })
  const terminalNameMap = new Map()
  for (const opp of terminalOpps) {
    if (opp.name) {
      terminalNameMap.set(opp.name.trim(), opp)
    }
  }

  const now = new Date()
  const promoted = []
  const skipped = []
  const errors = []

  const t = await sequelize.transaction()

  try {
    for (const record of reviewRecords) {
      try {
        const recordData = record.toJSON()
        recordData.__hash = recordData.duplicateHash

        // 构建 opportunities 数据（UPDATE 和 INSERT 共用）
        const oppData = {
          name: recordData.name,
          customerName: recordData.customerName,
          region: recordData.region,
          province: recordData.province,
          city: recordData.city,
          predictedAmount: recordData.predictedAmount || 0,
          profit: recordData.profit || 0,
          projectTotalProfit: recordData.projectTotalProfit || 0,
          products: recordData.products,
          productType: recordData.productType,
          stage: recordData.stage || '1-发现商机',
          level: recordData.level || 'C',
          ownerName: recordData.ownerName,
          presalesOwner: recordData.presalesOwner,
          expectedCloseDate: recordData.expectedCloseDate,
          expectedSignDate: recordData.expectedSignDate,
          solutionManager: recordData.solutionManager,
          competitors: recordData.competitors,
          currentProgress: recordData.currentProgress,
          nextPlan: recordData.nextPlan,
          risks: recordData.risks,
          projectRisk: recordData.projectRisk,
          requirementScenario: recordData.requirementScenario,
          customerType: recordData.customerType,
          customerLevel: recordData.customerLevel,
          companyCategory: recordData.companyCategory,
          level1Industry: recordData.level1Industry,
          opportunitySource: recordData.opportunitySource,
          department: recordData.department,
          opportunityDate: recordData.opportunityDate,
          crmFollowDate: recordData.crmFollowDate,
          receiveConfidence: recordData.receiveConfidence,
          contractConfidence: recordData.contractConfidence,
          operatorProjectType: recordData.operatorProjectType,
          isBigDeal: recordData.isBigDeal || 0,
          bigDealStage: recordData.bigDealStage,
          contractPath: recordData.contractPath,
          l1l2: recordData.l1l2,
          crmId: recordData.crmId,
          opportunityCode: recordData.opportunityCode,
          unfollowedDays: recordData.unfollowedDays || 0,
          reviewBatchId: recordData.batchId,
          reviewSourceId: recordData.id,
          importedAt: now,
        }

        // 按商机名称二次去重
        const recordName = (recordData.name || '').trim()
        const existingOpp = nameMap.get(recordName)

        if (existingOpp) {
          // 已存在 → 用最新数据更新重点商机表
          const matchId = existingOpp.id
          await Opportunity.update(
            oppData,
            { where: { id: matchId }, transaction: t }
          )

          // 回写复核表
          await ReviewOpportunity.update(
            {
              reviewStatus: 'approved',
              promotedToId: matchId,
              duplicateInKey: 1,
              keyMatchId: matchId,
              approvedAt: now,
              reviewerId: operator.userId,
              reviewerName: operator.userName,
            },
            { where: { id: record.id }, transaction: t }
          )

          promoted.push({
            id: record.id,
            name: record.name,
            promotedId: matchId,
            action: 'updated',
          })
          console.log(`${LOG_PREFIX} 审批 - 更新已存在的重点商机: ${record.name} (id: ${matchId})`)
          continue
        }

        // 需求场景：商机名已存在于【赢单光荣榜】或【商机回收站】→ 去重跳过，
        // 避免【重点跟进】列表出现与光荣榜/回收站重复的商机数据
        const terminalOpp = terminalNameMap.get(recordName)
        if (terminalOpp) {
          const terminalLabel = terminalOpp.stage === '赢单' ? '赢单光荣榜' : '商机回收站'
          await ReviewOpportunity.update(
            {
              reviewStatus: 'approved',
              duplicateInKey: 1,
              keyMatchId: terminalOpp.id,
              approvedAt: now,
              reviewerId: operator.userId,
              reviewerName: operator.userName,
            },
            { where: { id: record.id }, transaction: t }
          )
          // 防止同一批次后续同名记录重复处理
          terminalNameMap.set(recordName, terminalOpp)
          skipped.push({ id: record.id, name: record.name, reason: `已存在于【${terminalLabel}】, 已去重跳过` })
          console.log(`${LOG_PREFIX} 审批 - 去重跳过(已存在${terminalLabel}): ${record.name} (id: ${terminalOpp.id})`)
          continue
        }

        // 不存在 → 新建重点商机
        const oppId = uuidv4()

        await Opportunity.create(
          { ...oppData, id: oppId, type: 'key', status: 1, createdBy: operator.userId || recordData.createdBy },
          { transaction: t }
        )

        // 回写复核表
        await ReviewOpportunity.update(
          {
            reviewStatus: 'approved',
            promotedToId: oppId,
            approvedAt: now,
            reviewerId: operator.userId,
            reviewerName: operator.userName,
          },
          { where: { id: record.id }, transaction: t }
        )

        promoted.push({ id: record.id, name: record.name, promotedId: oppId, action: 'created' })

        // 将新插入的记录加入 nameMap，防止同一批次后续记录重复
        nameMap.set(recordName, { id: oppId, name: recordData.name })
      } catch (rowErr) {
        console.error(`${LOG_PREFIX} 审批记录 ${record.id} 失败:`, rowErr.message)
        errors.push({ id: record.id, name: record.name, error: rowErr.message })
      }
    }

    await t.commit()

    const createdCount = promoted.filter(p => p.action === 'created').length
    const updatedCount = promoted.filter(p => p.action === 'updated').length
    console.log(
      `${LOG_PREFIX} 审批完成: 新增 ${createdCount} 条、更新 ${updatedCount} 条重点商机, ${errors.length} 条失败`
    )

    return { promoted, skipped, errors }
  } catch (txErr) {
    await t.rollback()
    console.error(`${LOG_PREFIX} 审批事务失败:`, txErr.message)
    throw txErr
  }
}

/**
 * 清空批次内复核商机
 * 仅清空 review_opportunities 表中该批次的数据
 *
 * @param {string} batchId
 * @returns {number} 删除条数
 */
export async function clearBatch(batchId) {
  const count = await ReviewOpportunity.destroy({
    where: { batchId },
  })
  console.log(`${LOG_PREFIX} 清空批次 ${batchId}: 删除了 ${count} 条复核记录`)
  return count
}
