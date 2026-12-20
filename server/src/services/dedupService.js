/**
 * 去重服务 — 负责导入数据的全字段 MD5 去重
 *
 * 策略:
 * 1. 同批次内: 计算全字段 MD5 哈希, 相同 hash 的视为完全重复
 * 2. 跨重点商机表: 与 opportunities(type='key') 表比对哈希
 * 3. 部分不一致(hash 不同): 允许进入复核池, 标记疑似相似商机
 */
import crypto from 'crypto'

const LOG_PREFIX = '[去重服务]'

/**
 * 计算全字段 MD5 哈希
 * 将商机记录的所有可用字段拼接后取 MD5
 *
 * @param {Object} record 商机数据对象
 * @returns {string} MD5 哈希值
 */
export function computeHash(record) {
  const fields = [
    'name', 'customerName', 'region', 'province', 'city',
    'predictedAmount', 'profit', 'projectTotalProfit', 'products',
    'stage', 'level', 'ownerName', 'presalesOwner', 'expectedCloseDate',
    'expectedSignDate', 'solutionManager', 'competitors',
    'currentProgress', 'nextPlan', 'projectRisk',
    'customerType', 'customerLevel', 'companyCategory',
    'level1Industry', 'opportunitySource', 'department',
    'crmId', 'opportunityCode',
  ]

  const source = fields
    .map(f => {
      const val = record[f]
      if (val === null || val === undefined) return ''
      if (typeof val === 'number') return val.toFixed(2)
      return String(val).trim()
    })
    .join('|')

  return crypto.createHash('md5').update(source, 'utf8').digest('hex')
}

/**
 * 同批次去重
 * 对一批待导入数据按 hash 分组, 返回去重结果
 *
 * @param {Array} records 待处理的商机记录数组
 * @returns {Object} { unique: 去重后记录, duplicates: 重复记录, summary: 统计 }
 */
export function dedupWithinBatch(records) {
  const hashMap = new Map()
  const duplicates = []

  for (const record of records) {
    const hash = record.__hash || computeHash(record)
    record.__hash = hash

    if (hashMap.has(hash)) {
      // 重复: 标记 isDuplicate
      record.isDuplicate = true
      record.duplicateHash = hash
      duplicates.push(record)
    } else {
      hashMap.set(hash, record)
      record.isDuplicate = false
      record.duplicateHash = hash
    }
  }

  const unique = Array.from(hashMap.values())

  console.log(
    `${LOG_PREFIX} 同批次去重: ${records.length} 条 → ${unique.length} 条唯一, ${duplicates.length} 条重复`
  )

  return {
    unique,
    duplicates,
    summary: {
      total: records.length,
      uniqueCount: unique.length,
      duplicateCount: duplicates.length,
    },
  }
}

/**
 * 跨表去重: 检查记录是否已存在于重点商机表
 *
 * @param {Array} records 待检查的商机记录(需含 __hash)
 * @param {Array} existingKeyHashes 已存在的重点商机哈希列表 [{hash, id, name}]
 * @returns {Object} { newRecords: 新记录, keyDuplicates: 已在重点商机中, summary }
 */
export function dedupAgainstKeyTable(records, existingKeyHashes) {
  const keyHashSet = new Map()
  for (const item of existingKeyHashes) {
    keyHashSet.set(item.hash, item)
  }

  const newRecords = []
  const keyDuplicates = []

  for (const record of records) {
    const hash = record.__hash || computeHash(record)
    record.__hash = hash

    const match = keyHashSet.get(hash)
    if (match) {
      record.duplicateInKey = true
      record.keyMatchId = match.id
      record.duplicateHash = hash
      keyDuplicates.push(record)
    } else {
      record.duplicateInKey = false
      newRecords.push(record)
    }
  }

  console.log(
    `${LOG_PREFIX} 跨重点商机表去重: ${records.length} 条 → ${newRecords.length} 条新增, ${keyDuplicates.length} 条已存在`
  )

  return {
    newRecords,
    keyDuplicates,
    summary: {
      total: records.length,
      newCount: newRecords.length,
      keyDuplicateCount: keyDuplicates.length,
    },
  }
}

/**
 * 增量去重: 检查单条记录是否与重点商机表重复
 * 用于审批通过时的二次去重
 *
 * @param {Object} record 单条商机记录
 * @param {Array} existingKeyHashes 已存在的重点商机哈希列表
 * @returns {{ isDuplicate: boolean, matchId: string|null }}
 */
export function checkSingleDedup(record, existingKeyHashes) {
  const hash = record.__hash || computeHash(record)
  const match = existingKeyHashes.find(item => item.hash === hash)
  return {
    isDuplicate: !!match,
    matchId: match ? match.id : null,
  }
}
