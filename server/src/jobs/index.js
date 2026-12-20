import cron from 'node-cron'
import fs from 'fs'
import { Opportunity, ExportTask } from '../models/index.js'
import { Op } from 'sequelize'
import { runRiskScan } from '../routes/risk.js'
import { runWeeklySnapshot, getISOWeek } from '../routes/keyArchive.js'
import { getRedisClient } from '../config/redis.js'

/**
 * 用 Redis 分布式锁防止任务重叠执行
 * @param {string} name 任务名
 * @param {number} ttlSec 锁 TTL（秒）
 * @param {() => Promise<void>} fn
 */
async function withLock(name, ttlSec, fn) {
  let client = null
  try {
    client = getRedisClient()
  } catch (e) {
    /* Redis 不可用时直接放行 */
  }
  const lockKey = `cron:lock:${name}`

  // 尝试获取锁
  let acquired = true
  if (client) {
    try {
      // SETNX with TTL
      const ok = await client.set(lockKey, '1', { NX: true, EX: ttlSec })
      acquired = !!ok
    } catch (e) {
      acquired = true // Redis 异常放行
    }
  }

  if (!acquired) {
    console.warn(`[cron:${name}] previous run still in progress, skip`)
    return
  }

  const start = Date.now()
  try {
    await fn()
    console.log(`[cron:${name}] done in ${Date.now() - start}ms`)
  } catch (err) {
    console.error(`[cron:${name}] error:`, err)
  } finally {
    if (client) {
      try {
        await client.del(lockKey)
      } catch (e) {
        /* ignore */
      }
    }
  }
}

// 定时任务入口
export function startCronJobs() {
  // 商机停滞检测 - 每天早上9点
  cron.schedule('0 9 * * *', () =>
    withLock('stagnant-check', 600, async () => {
      console.log('Running opportunity stagnation check...')
      await checkStagnantOpportunities()
    })
  )

  // 风险扫描 - 每天上午 9:30
  // 命中规则后会向 todos 表写入 type=risk 的待办
  cron.schedule('30 9 * * *', () =>
    withLock('risk-scan', 1800, async () => {
      console.log('Running risk scan...')
      const weekNumber = getISOWeek()
      const result = await runRiskScan({ triggerType: 'cron', weekNumber })
      console.log(`Risk scan done: scanned=${result.scanned}, matched=${result.matched}, created=${result.created}`)
    })
  )

  // 重点商机周存档 - 每周日凌晨 02:00
  cron.schedule('0 2 * * 0', () =>
    withLock('weekly-snapshot', 3600, async () => {
      console.log('Running weekly key opportunity snapshot...')
      const result = await runWeeklySnapshot({ source: 'cron' })
      console.log(`Weekly snapshot done: week=${result.weekNumber}, total=${result.total}`)
    })
  )

  // 清理过期导出文件 - 每天凌晨2点（周一-周六）
  cron.schedule('0 2 * * 1-6', () =>
    withLock('export-cleanup', 300, async () => {
      console.log('Running export file cleanup...')
      await cleanupExportFiles()
    })
  )
}

// 检查停滞商机（仅记录日志，不发送通知）
async function checkStagnantOpportunities() {
  try {
    const sevenDaysAgo = new Date()
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7)

    // 重点级别（兼容历史 S/A 与新中文值）
    const highLevel = ['S', 'A', '公司级', '事业部级']

    // 查找7天未更新的高级别商机
    const stagnantOpportunities = await Opportunity.findAll({
      where: {
        status: 1,
        level: highLevel,
        lastProgressUpdate: {
          [Op.lte]: sevenDaysAgo,
        },
      },
    })

    // 或者从未更新过的
    const neverUpdated = await Opportunity.findAll({
      where: {
        status: 1,
        level: highLevel,
        lastProgressUpdate: null,
      },
    })

    const toNotify = [...stagnantOpportunities, ...neverUpdated]

    for (const opp of toNotify) {
      console.log(`商机提醒: "${opp.name}" (level=${opp.level}) 已超过7天未更新进展`)
    }

    console.log(`Checked ${toNotify.length} stagnant opportunities`)
  } catch (error) {
    console.error('Error checking stagnant opportunities:', error)
  }
}

// 清理导出文件
async function cleanupExportFiles() {
  try {
    const oneDayAgo = new Date()
    oneDayAgo.setDate(oneDayAgo.getDate() - 1)

    const expiredTasks = await ExportTask.findAll({
      where: {
        status: 'completed',
        createdAt: { [Op.lte]: oneDayAgo },
      },
    })

    for (const task of expiredTasks) {
      if (task.filePath && fs.existsSync(task.filePath)) {
        fs.unlinkSync(task.filePath)
        console.log(`Deleted expired export file: ${task.filePath}`)
      }
    }

    console.log(`Cleaned up ${expiredTasks.length} expired export files`)
  } catch (error) {
    console.error('Error cleaning up export files:', error)
  }
}
