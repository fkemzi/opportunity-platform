/**
 * 导入服务 — 从 import.js 抽取导入逻辑, 增加批次管理和去重
 *
 * 流程:
 * 1. 创建导入批次
 * 2. 解析 Excel 数据并转换
 * 3. 全字段 MD5 去重 (同批次 + 跨重点商机表)
 * 4. 写入 review_opportunities 复核池
 * 5. 更新批次统计
 */
import fs from 'fs'
import path from 'path'
import { v4 as uuidv4 } from 'uuid'
import { ImportBatch, ReviewOpportunity, Opportunity } from '../models/index.js'
import { sequelize } from '../config/database.js'
import { computeHash, dedupWithinBatch, dedupAgainstKeyTable } from './dedupService.js'

const LOG_PREFIX = '[导入服务]'

/**
 * 创建新批次
 * @param {Object} params { batchName, fileName, filePath, userId }
 * @returns {Object} 创建的批次对象
 */
export async function createBatch({ batchName, fileName, filePath, userId }) {
  const id = uuidv4()
  const batch = await ImportBatch.create({
    id,
    batchName: batchName || `导入_${new Date().toISOString().slice(0, 10)}`,
    fileName: fileName || null,
    filePath: filePath || null,
    status: 'importing',
    totalCount: 0,
    successCount: 0,
    duplicateCount: 0,
    keyDuplicateCount: 0,
    importedBy: userId || null,
    importedAt: new Date(),
  })
  console.log(`${LOG_PREFIX} 批次创建: ${batch.id} (${batch.batchName})`)
  return batch
}

/**
 * 获取重点商机表现有哈希列表
 * @returns {Array<{hash, id, name}>}
 */
async function getKeyOpportunityHashes() {
  const keyOpps = await Opportunity.findAll({
    where: { type: 'key', status: 1 },
    attributes: ['id', 'name', 'customerName', 'region', 'province', 'city', 'predictedAmount', 'profit', 'stage', 'level', 'presalesOwner', 'products', 'competitors', 'crmId', 'opportunityCode'],
    raw: true,
  })

  return keyOpps.map(o => ({
    hash: computeHash({
      name: o.name,
      customerName: o.customerName,
      region: o.region,
      province: o.province,
      city: o.city,
      predictedAmount: o.predictedAmount,
      profit: o.profit,
      stage: o.stage,
      level: o.level,
      presalesOwner: o.presalesOwner,
      products: o.products,
      competitors: o.competitors,
      crmId: o.crmId,
      opportunityCode: o.opportunityCode,
    }),
    id: o.id,
    name: o.name,
  }))
}

/**
 * 将转换后的商机数据导入复核池
 *
 * @param {Object} params
 * @param {Array} params.records 已转换的商机数据数组 (含 __hash)
 * @param {string} params.batchId 批次 ID
 * @param {string} params.userId 操作人 ID
 * @returns {Object} { reviewIds, summary }
 */
export async function importToReviewPool({ records, batchId, userId }) {
  if (!records || records.length === 0) {
    throw new Error('没有可导入的数据')
  }

  // 1. 计算哈希
  for (const record of records) {
    if (!record.__hash) {
      record.__hash = computeHash(record)
    }
  }

  // 2. 同批次去重
  const withinBatchResult = dedupWithinBatch(records)
  const uniqueRecords = withinBatchResult.unique
  const batchDupCount = withinBatchResult.summary.duplicateCount

  // 3. 跨重点商机表去重
  const existingKeyHashes = await getKeyOpportunityHashes()
  const crossTableResult = dedupAgainstKeyTable(uniqueRecords, existingKeyHashes)
  const newRecords = crossTableResult.newRecords
  const keyDupCount = crossTableResult.summary.keyDuplicateCount

  // 4. 写入复核池（批量插入，每批 100 条）
  const reviewIds = []
  const now = new Date()
  const BATCH_SIZE = 100

  if (newRecords.length > 0) {
    const t = await sequelize.transaction()
    try {
      for (let i = 0; i < newRecords.length; i += BATCH_SIZE) {
        const batchRecords = newRecords.slice(i, i + BATCH_SIZE)
        const batchData = batchRecords.map(record => ({
          id: uuidv4(),
          batchId,
          name: record.name,
          customerName: record.customerName,
          region: record.region,
          province: record.province,
          city: record.city,
          district: record.district,
          predictedAmount: record.predictedAmount || 0,
          profit: record.profit || 0,
          projectTotalProfit: record.projectTotalProfit || 0,
          products: record.products,
          productType: record.productType,
          stage: record.stage || '1-发现商机',
          level: record.level || 'C',
          ownerName: record.ownerName,
          presalesOwner: record.presalesOwner,
          expectedCloseDate: record.expectedCloseDate,
          expectedSignDate: record.expectedSignDate,
          solutionManager: record.solutionManager,
          competitors: record.competitors,
          currentProgress: record.currentProgress,
          nextPlan: record.nextPlan,
          risks: record.risks,
          projectRisk: record.projectRisk || '无风险',
          requirementScenario: record.requirementScenario,
          customerType: record.customerType,
          customerLevel: record.customerLevel,
          companyCategory: record.companyCategory,
          level1Industry: record.level1Industry,
          opportunitySource: record.opportunitySource,
          department: record.department,
          opportunityDate: record.opportunityDate,
          crmFollowDate: record.crmFollowDate,
          receiveConfidence: record.receiveConfidence,
          contractConfidence: record.contractConfidence,
          operatorProjectType: record.operatorProjectType,
          isBigDeal: record.isBigDeal || 0,
          bigDealStage: record.bigDealStage,
          bigDealProgress: record.bigDealProgress,
          contractPath: record.contractPath,
          l1l2: record.l1l2,
          crmId: record.crmId,
          opportunityCode: record.opportunityCode,
          finalUser: record.finalUser,
          sharedPerson: record.sharedPerson,
          budgetApproved: record.budgetApproved,
          customerWon: record.customerWon || 0,
          isContracted: record.isContracted || 0,
          isPureCooperation: record.isPureCooperation || 0,
          opportunityProvider: record.opportunityProvider,
          currentSupport: record.currentSupport,
          orgCategory: record.orgCategory,
          keyFlag: record.keyFlag || 0,
          crmKeyFlag: record.crmKeyFlag,
          keyHealth: record.keyHealth,
          healthBasis: record.healthBasis,
          keyType: record.keyType,
          loseDescription: record.loseDescription,
          loseDate: record.loseDate,
          createDate: record.createDate,
          monthValue: record.monthValue,
          yearValue: record.yearValue,
          quarter: record.quarter,
          unfollowedDays: record.unfollowedDays || 0,
          crmStatus: record.crmStatus,
          lastMonthStage: record.lastMonthStage,
          lastQuarterStage: record.lastQuarterStage,
          customerStage: record.customerStage,
          reviewStatus: 'pending',
          duplicateHash: record.__hash,
          isDuplicate: 0,
          duplicateInKey: 0,
          createdBy: userId || null,
        }))

        const inserted = await ReviewOpportunity.bulkCreate(batchData, {
          transaction: t,
          validate: true,
        })
        reviewIds.push(...inserted.map(r => r.id))
      }
      await t.commit()
      console.log(`${LOG_PREFIX} 批量写入: ${reviewIds.length} 条复核记录 (${newRecords.length} 条数据, ${Math.ceil(newRecords.length / BATCH_SIZE)} 批次)`)
    } catch (txErr) {
      await t.rollback()
      console.error(`${LOG_PREFIX} 批量写入失败:`, txErr.message)
      throw txErr
    }
  }

  // 5. 更新批次统计
  const totalCount = records.length
  const successCount = newRecords.length

  await ImportBatch.update(
    {
      totalCount,
      successCount,
      duplicateCount: batchDupCount,
      keyDuplicateCount: keyDupCount,
      status: 'completed',
    },
    { where: { id: batchId } }
  )

  console.log(
    `${LOG_PREFIX} 导入完成: 批次 ${batchId} | 总计 ${totalCount} | 新增 ${successCount} | 批次内重复 ${batchDupCount} | 重点表重复 ${keyDupCount}`
  )

  return {
    reviewIds,
    summary: {
      total: totalCount,
      success: successCount,
      batchDuplicates: batchDupCount,
      keyDuplicates: keyDupCount,
    },
  }
}

/**
 * 获取批次历史列表
 * @returns {Array} 批次列表
 */
export async function listBatches() {
  return ImportBatch.findAll({
    order: [['createdAt', 'DESC']],
    limit: 50,
  })
}

/**
 * 获取批次详情
 * @param {string} batchId
 * @returns {Object}
 */
export async function getBatchDetail(batchId) {
  const batch = await ImportBatch.findByPk(batchId)
  if (!batch) return null

  const stats = await ReviewOpportunity.findAll({
    where: { batchId },
    attributes: [
      'reviewStatus',
      [sequelize.fn('COUNT', sequelize.col('id')), 'count'],
    ],
    group: ['review_status'],
  })

  const statusCount = {}
  for (const s of stats) {
    statusCount[s.reviewStatus] = parseInt(s.getDataValue('count'), 10)
  }

  return {
    ...batch.toJSON(),
    statusCount,
  }
}
