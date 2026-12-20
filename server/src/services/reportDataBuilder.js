// 资源池商机大盘分析 — DATA 对象构建器（优化版）
// - 单次 SQL 查询
// - 单次遍历聚合所有指标
// - 内存缓存 5 分钟 TTL
import dayjs from 'dayjs'
import weekOfYear from 'dayjs/plugin/weekOfYear.js'
import isoWeek from 'dayjs/plugin/isoWeek.js'
import { sequelize } from '../models/index.js'

dayjs.extend(weekOfYear)
dayjs.extend(isoWeek)

// 内存缓存
let cache = null
let cacheTime = 0
const CACHE_TTL = 5 * 60 * 1000 // 5 分钟

const fmtWan = n => Math.round(n / 100) / 100

/**
 * 查询所有存活重点商机（type='key', status=1）
 * 数据源对齐【重点商机跟进】-【商机跟进】tab：排除【赢单光荣榜】（stage='赢单'）
 * 以及【商机回收站】（status=0，已由 status=1 过滤）
 */
async function getKeyOpportunities() {
  const [rows] = await sequelize.query(`
    SELECT id, name, customer_name, region, province, city,
           predicted_amount, profit, stage, level,
           owner_name, presales_owner, expected_close_date,
           unfollowed_days, current_progress, key_type, key_health,
           level1_industry, customer_type, created_at, updated_at,
           risks, lose_date
    FROM opportunities
    WHERE type = 'key' AND status = 1 AND stage != '赢单'
    ORDER BY level ASC, predicted_amount DESC
  `)
  return rows
}

/**
 * 查询存活重点商机的全部跟进记录（todo_followups + key_todo_followups 合并）
 * 仅统计 type='key'、status=1、非赢单的商机，与大盘口径一致
 */
async function getFollowupRecords() {
  const [rows] = await sequelize.query(`
    SELECT f.opportunity_id AS opportunityId, f.type AS type,
           f.content AS content, f.followup_at AS followupAt,
           f.created_by AS createdBy, u.name AS userName
    FROM (
      SELECT opportunity_id, type, content, followup_at, created_by
      FROM todo_followups
      WHERE opportunity_id IS NOT NULL
      UNION ALL
      SELECT opportunity_id, type, content, followup_at, created_by
      FROM key_todo_followups
      WHERE opportunity_id IS NOT NULL
    ) f
    INNER JOIN opportunities o ON o.id = f.opportunity_id
    LEFT JOIN users u ON u.id = f.created_by
    WHERE o.type = 'key' AND o.status = 1 AND o.stage != '赢单'
  `)
  return rows
}

// 关键词提取：2-gram 词频，过滤停用词与常见连接词
const STOP_CHARS = new Set('的了在是和与及把被让向对从到跟给也就都还又再不没很太更最要会能可已将后前里外上中下间我你他她它这那之其于等且并或但第就出又')
const STOP_WORDS = new Set(['客户', '我们', '他们', '咱们', '对方', '这个', '那个', '目前', '现在', '已经', '需要', '进行', '由于', '因为', '问题', '情况', '相关', '方面', '比较', '有点', '很多', '一些', '一个', '然后', '但是', '没有', '其他', '同时', '针对', '关于', '存在', '出现', '暂时', '可能', '可以', '应该', '必须', '最后', '最终', '另外', '还有', '以及', '这边', '那边', '什么', '怎么', '如何', '如果', '是否', '一直', '继续', '下来', '上去', '时候', '时间', '公司', '整体', '还是', '就是', '都是', '这次', '上次', '之后', '之前', '左右', '其中', '之间', '跟进', '商机', '情况', '目前', '现在', '这块', '项目', '进展', '长期', '近期', '目长', '期无', '无进', '反馈', '销售', '推动', '协助', '内部', '流程', '阶段', '对方', '用户', '进行', '客户', '这边', '来看', '了解', '表示', '希望', '安排', '解决', '落实', '答复', '拓展', '展主'])

function extractKeywords(texts, topN = 6) {
  const freq = {}
  for (const t of texts) {
    const clean = String(t || '').replace(/[^\u4e00-\u9fa5]/g, '')
    for (let i = 0; i < clean.length - 1; i++) {
      const g = clean.slice(i, i + 2)
      if (STOP_WORDS.has(g)) continue
      if (STOP_CHARS.has(g[0]) || STOP_CHARS.has(g[1])) continue
      freq[g] = (freq[g] || 0) + 1
    }
  }
  return Object.entries(freq)
    .filter(([, c]) => c >= 2)
    .sort((a, b) => b[1] - a[1])
    .slice(0, topN)
    .map(([word, cnt]) => ({ word, cnt }))
}

const FOLLOWUP_TYPE_NAMES = { progress: '进展', issue: '问题', measure: '措施', result: '成果', other: '其他' }

/**
 * 构建跟进记录分析数据块（第 4 节）
 */
function buildFollowupAnalysis(rows, followupRows) {
  const oppInfo = {}
  for (const r of rows) {
    oppInfo[r.id] = {
      name: r.name || '未命名',
      owner: r.owner_name || '—',
      region: r.region || '未分配',
      stage: r.stage || '—',
      level: r.level || '—',
      money: fmtWan(r.predicted_amount),
    }
  }

  const nowTs = Date.now()
  const DAY = 24 * 60 * 60 * 1000
  const perOpp = {}   // opportunityId → { count, lastFollowupAt, issueCount }
  const issueTexts = []
  const allTexts = []
  const sampleCandidates = []
  let totalFollowups = 0
  let active7d = 0
  let totalChars = 0
  let maxChars = 0
  let minChars = Infinity

  for (const f of followupRows) {
    const oppId = f.opportunityId
    const at = f.followupAt ? new Date(f.followupAt).getTime() : nowTs
    if (!perOpp[oppId]) perOpp[oppId] = { count: 0, lastFollowupAt: 0, issueCount: 0 }
    const po = perOpp[oppId]
    po.count++
    if (at > po.lastFollowupAt) po.lastFollowupAt = at
    totalFollowups++
    if (nowTs - at <= 7 * DAY) active7d++
    const content = String(f.content || '')
    const len = content.length
    totalChars += len
    if (len > maxChars) maxChars = len
    if (len < minChars) minChars = len
    allTexts.push(content)
    if (f.type === 'issue') {
      po.issueCount++
      issueTexts.push(f.content)
    }
    sampleCandidates.push({
      oppId,
      oppName: oppInfo[oppId]?.name || '未命名',
      type: f.type,
      content: f.content || '',
      time: at,
    })
  }

  const totalCount = rows.length
  const coveredCount = Object.keys(perOpp).length
  const coverage = totalCount > 0 ? (coveredCount / totalCount * 100) : 0
  const issueTotal = Object.values(perOpp).reduce((s, po) => s + po.issueCount, 0)
  const issueRate = totalFollowups > 0 ? (issueTotal / totalFollowups * 100) : 0

  // 最近跟进时间分档（每商机取最近一次跟进；无跟进记录的归入 30 天+）
  const buckets = [
    { label: '7天内', min: 0, max: 7, cnt: 0, color: '#16a34a' },
    { label: '7-14天', min: 7, max: 14, cnt: 0, color: '#d97706' },
    { label: '14-30天', min: 14, max: 30, cnt: 0, color: '#d97706' },
    { label: '30天+', min: 30, max: 99999, cnt: 0, color: '#dc2626' },
  ]
  const noFollowup = []
  for (const r of rows) {
    const po = perOpp[r.id]
    const days = po ? Math.floor((nowTs - po.lastFollowupAt) / DAY) : Infinity
    if (!po) { noFollowup.push(r); buckets[3].cnt++; continue }
    const b = buckets.find(x => days >= x.min && days < x.max)
    if (b) b.cnt++
  }

  // 未闭环问题：最近 14 天内仍有 issue 跟进（仍在暴露问题）的去重商机数
  const recentIssueOpps = new Set()
  for (const f of followupRows) {
    const at = f.followupAt ? new Date(f.followupAt).getTime() : 0
    if (f.type === 'issue' && nowTs - at <= 14 * DAY) recentIssueOpps.add(f.opportunityId)
  }

  // 最新跟进样例（最近 8 条）
  const recentSamples = sampleCandidates
    .sort((a, b) => b.time - a.time)
    .slice(0, 8)
    .map(s => ({
      oppName: s.oppName,
      typeName: FOLLOWUP_TYPE_NAMES[s.type] || s.type,
      time: dayjs(s.time).format('MM-DD HH:mm'),
      content: s.content.length > 60 ? s.content.slice(0, 60) + '…' : s.content,
    }))

  // ===== v2: 近 8 周推进趋势 =====
  const trendStart = dayjs().subtract(7, 'week').startOf('isoWeek')
  const byWeek = {}
  for (const f of followupRows) {
    const at = f.followupAt ? new Date(f.followupAt) : null
    if (!at) continue
    const wk = dayjs(at).startOf('isoWeek')
    if (wk.isBefore(trendStart)) continue
    const key = wk.valueOf()
    if (!byWeek[key]) byWeek[key] = { count: 0, opps: new Set() }
    byWeek[key].count++
    byWeek[key].opps.add(f.opportunityId)
  }
  const weeklyTrend = []
  for (let i = 0; i < 8; i++) {
    const wk = trendStart.add(i, 'week')
    const b = byWeek[wk.valueOf()]
    weeklyTrend.push({
      week: wk.format('MM-DD'),
      count: b ? b.count : 0,
      oppCount: b ? b.opps.size : 0,
    })
  }
  const first4 = weeklyTrend.slice(0, 4).reduce((s, t) => s + t.count, 0)
  const last4 = weeklyTrend.slice(4).reduce((s, t) => s + t.count, 0)
  const trendPct = first4 > 0 ? ((last4 - first4) / first4 * 100) : (last4 > 0 ? 100 : 0)
  const trendInsight = {
    dir: trendPct > 20 ? '上升' : (trendPct < -20 ? '下降' : '持平'),
    pct: Number(trendPct.toFixed(0)),
    text: `近 8 周跟进次数${trendPct > 20 ? '上升' : (trendPct < -20 ? '下降' : '持平')}（后 4 周 ${last4} 次 vs 前 4 周 ${first4} 次，${trendPct >= 0 ? '+' : ''}${Number(trendPct.toFixed(0))}%）`,
  }

  // ===== v2: 跟进活跃度指数（四维加权）=====
  const coverageScore = coverage
  const freqScore = Math.min(100, (totalFollowups / Math.max(1, totalCount) / 3) * 100)
  const activeScore = Math.min(100, (active7d / 30) * 100)
  const controlScore = 100 - Math.min(100, issueRate * 2.5)
  const index = Math.round(coverageScore * 0.4 + freqScore * 0.2 + activeScore * 0.2 + controlScore * 0.2)
  let grade = '活跃', gradeColor = 'good'
  if (index < 40) { grade = '低迷'; gradeColor = 'crit' }
  else if (index < 60) { grade = '平稳'; gradeColor = 'warn' }
  else if (index < 80) { grade = '良好'; gradeColor = 'good' }
  const activityIndex = {
    index,
    grade,
    gradeColor,
    dimensions: {
      coverage: Number(coverageScore.toFixed(0)),
      frequency: Number(freqScore.toFixed(0)),
      activeness: Number(activeScore.toFixed(0)),
      control: Number(controlScore.toFixed(0)),
    },
    comment: `整体跟进活跃度${grade}（${index} 分）。覆盖率 ${coverage.toFixed(0)}%，近 7 天 ${active7d} 次跟进；问题类占比 ${issueRate.toFixed(1)}%${issueRate > 20 ? '，问题聚集需关注' : '，风险可控'}。${coverage < 60 ? '建议提升未跟进商机的覆盖' : ''}${riskLevelHint(issueRate, coverage)}`,
  }

  // ===== v2: 商机跟进矩阵（金额 × 最近跟进天数）=====
  const matrix = []
  for (const r of rows) {
    const po = perOpp[r.id]
    const days = po ? Math.floor((nowTs - po.lastFollowupAt) / DAY) : 60
    matrix.push({
      name: r.name || '未命名',
      amount: Number(oppInfo[r.id].money) || 0,
      days: Math.min(60, days),
      owner: r.owner_name || '—',
      level: r.level || '—',
    })
  }
  const riskBigDeals = matrix
    .filter(m => m.amount >= 500 && m.days > 14)
    .sort((a, b) => b.days - a.days)
    .slice(0, 8)

  // ===== v2: 问题主题聚类 =====
  const ISSUE_TOPICS = [
    { key: '预算资金', words: ['预算', '资金', '经费', '投入', '金额', '付款', '回款'] },
    { key: '方案技术', words: ['方案', '技术', '架构', '配置', '报价', '测试', '交付', '兼容', '利旧'] },
    { key: '审批决策', words: ['审批', '流程', '领导', '决策', '评估', '审核', '立项'] },
    { key: '竞争', words: ['竞品', '竞争', '对手', '友商', '份额'] },
    { key: '资源交付', words: ['资源', '算力', '扩容', '设备', '服务器', '资源池'] },
    { key: '客户协调', words: ['客户', '协调', '对接', '拜访', '沟通'] },
    { key: '进度周期', words: ['进度', '周期', '排期', '延期', '延迟'] },
  ]
  const clusterCount = {}
  for (const t of issueTexts) {
    for (const topic of ISSUE_TOPICS) {
      if (topic.words.some(w => t.includes(w))) clusterCount[topic.key] = (clusterCount[topic.key] || 0) + 1
    }
  }
  const issueClusters = Object.entries(clusterCount)
    .sort((a, b) => b[1] - a[1])
    .map(([key, count]) => ({ key, count }))

  // ===== v2: 优质推进示例（进展/措施/成果类，内容较充实）=====
  const qualitySamples = sampleCandidates
    .filter(s => s.type !== 'issue' && s.content && s.content.length >= 15)
    .sort((a, b) => b.time - a.time)
    .slice(0, 3)
    .map(s => ({
      oppName: s.oppName,
      typeName: FOLLOWUP_TYPE_NAMES[s.type] || s.type,
      time: dayjs(s.time).format('MM-DD'),
      content: s.content.length > 60 ? s.content.slice(0, 60) + '…' : s.content,
    }))

  // ===== v2: 跟进类型分布（体现工作内容构成）=====
  const typeMap = {}
  for (const f of followupRows) {
    const t = f.type || 'other'
    typeMap[t] = (typeMap[t] || 0) + 1
  }
  const TYPE_META = [
    { type: 'progress', name: '进展', color: '#2563eb' },
    { type: 'issue', name: '问题', color: '#dc2626' },
    { type: 'measure', name: '措施', color: '#16a34a' },
    { type: 'result', name: '成果', color: '#f59e0b' },
    { type: 'other', name: '其他', color: '#94a3b8' },
  ]
  const typeStats = TYPE_META
    .map(m => ({ ...m, count: typeMap[m.type] || 0 }))
    .filter(s => s.count > 0)

  // ===== v2: 跟进人工作量排名（体现工作量）=====
  const byUserMap = {}
  for (const f of followupRows) {
    const name = f.userName || '未登记'
    if (!byUserMap[name]) byUserMap[name] = { name, count: 0, opps: new Set(), lastAt: 0 }
    const bu = byUserMap[name]
    bu.count++
    bu.opps.add(f.opportunityId)
    const at = f.followupAt ? new Date(f.followupAt).getTime() : 0
    if (at > bu.lastAt) bu.lastAt = at
  }
  const byUser = Object.values(byUserMap)
    .map(u => ({ name: u.name, count: u.count, oppCount: u.opps.size, lastAt: dayjs(u.lastAt).format('MM-DD') }))
    .sort((a, b) => b.count - a.count)
  const activeUserCount = byUser.length

  // ===== v3: 跟进内容工作量与深度分析 =====
  // 内容深度分层（按单条跟进字数，体现记录充实度）
  const depthBuckets = [
    { label: '简要 <20字', min: 0, max: 20, cnt: 0, color: '#94a3b8' },
    { label: '适中 20-50字', min: 20, max: 50, cnt: 0, color: '#5b8cff' },
    { label: '详细 50-100字', min: 50, max: 100, cnt: 0, color: '#7c3aed' },
    { label: '深度 ≥100字', min: 100, max: Infinity, cnt: 0, color: '#f59e0b' },
  ]
  for (const f of followupRows) {
    const len = String(f.content || '').length
    const b = depthBuckets.find(x => len >= x.min && len < x.max)
    if (b) b.cnt++
  }
  const contentStats = {
    totalChars,
    avgChars: totalFollowups > 0 ? Math.round(totalChars / totalFollowups) : 0,
    maxChars,
    minChars: minChars === Infinity ? 0 : minChars,
    detailedCount: depthBuckets[2].cnt + depthBuckets[3].cnt,
    detailedRate: totalFollowups > 0 ? Number(((depthBuckets[2].cnt + depthBuckets[3].cnt) / totalFollowups * 100).toFixed(1)) : 0,
    depthBuckets,
  }
  // 全量跟进内容关键词（不只 issue，体现工作聚焦的业务主题）
  const allKeywords = extractKeywords(allTexts, 8)
  // 近 14 天跟进节奏（每日跟进次数）
  const dailyActivity = []
  const dayStart = dayjs().subtract(13, 'day').startOf('day')
  const byDay = {}
  for (const f of followupRows) {
    const at = f.followupAt ? new Date(f.followupAt).getTime() : 0
    if (!at) continue
    const d = dayjs(at).startOf('day')
    if (d.isBefore(dayStart)) continue
    const key = d.valueOf()
    byDay[key] = (byDay[key] || 0) + 1
  }
  for (let i = 0; i < 14; i++) {
    const d = dayStart.add(i, 'day')
    dailyActivity.push({ date: d.format('MM-DD'), count: byDay[d.valueOf()] || 0 })
  }

  return {
    totalCount,
    coveredCount,
    noFollowupCount: noFollowup.length,
    coverage: Number(coverage.toFixed(1)),
    totalFollowups,
    avgPerOpp: coveredCount > 0 ? Number((totalFollowups / coveredCount).toFixed(1)) : 0,
    active7d,
    issueCount: issueTotal,
    issueRate: Number(issueRate.toFixed(1)),
    openIssues: recentIssueOpps.size,
    recencyBuckets: buckets,
    issueKeywords: extractKeywords(issueTexts, 6),
    recentSamples,
    weeklyTrend,
    trendInsight,
    activityIndex,
    matrix,
    riskBigDeals,
    issueClusters,
    qualitySamples,
    typeStats,
    byUser,
    activeUserCount,
    contentStats,
    allKeywords,
    dailyActivity,
  }
}

// 活跃度评论句辅助：按阈值生成补充分句
function riskLevelHint(issueRate, coverage) {
  const parts = []
  if (issueRate > 30) parts.push('问题占比较高，需逐个闭环')
  else if (issueRate > 20) parts.push('问题占比较高，建议加强闭环')
  if (coverage >= 80) parts.push('跟进覆盖充分')
  else if (coverage >= 60) parts.push('覆盖基本到位，可继续加密')
  else parts.push('跟进覆盖待提升')
  return '；' + parts.join('；')
}

/**
 * 整体分析结论（第 5 节）— 规则引擎推导，不依赖 LLM
 */
function buildConclusion(overview, stageFlow, stuckTodo, top10BigDeals, followupAnalysis, newBiz) {
  const totalAmount = Number(overview.totalAmount) || 0
  const inactiveRate = parseFloat(overview.inactiveRate) || 0
  const inactiveCount = overview.inactiveCount || 0
  const inactiveAmount = Number(overview.inactiveAmount) || 0
  const stage12Rate = totalAmount > 0 ? (Number(overview.stage12Amount) / totalAmount) : 0
  const coverage = followupAnalysis.coverage
  const issueRate = followupAnalysis.issueRate
  const active7d = followupAnalysis.active7d
  const bigStuck = top10BigDeals.filter(t => t.stayDays > 30)

  // 健康度评分：不活跃率为主，阶段结构、跟进覆盖、问题占比加权
  let score = 100
  score -= Math.min(40, inactiveRate)
  if (stage12Rate > 0.6) score -= 12
  else if (stage12Rate > 0.4) score -= 6
  if (coverage < 40) score -= 25
  else if (coverage < 60) score -= 12
  else if (coverage < 80) score -= 5
  if (issueRate > 30) score -= 10
  else if (issueRate > 20) score -= 5
  if (active7d === 0) score -= 5
  score = Math.max(0, Math.min(100, Math.round(score)))

  let grade = '优', gradeColor = 'good'
  if (score < 60) { grade = '警示'; gradeColor = 'crit' }
  else if (score < 75) { grade = '关注'; gradeColor = 'warn' }
  else if (score < 90) { grade = '良'; gradeColor = 'good' }

  const findings = []
  if (inactiveCount > 0) {
    const p0 = stuckTodo.filter(s => s.stayDays >= 60)
    findings.push({
      type: inactiveRate > 10 ? 'bad' : 'warn',
      text: `${inactiveCount} 个商机超 30 天未跟进，涉及金额 ${overview.inactiveAmount} 万（占 ${overview.inactiveRate}%）` +
        (p0.length ? `，其中 ${p0.length} 个已超 60 天：${p0.map(p => p.name).join('、')}` : ''),
    })
  } else {
    findings.push({ type: 'good', text: '所有重点商机均在 30 天内跟进过，无积压' })
  }
  if (bigStuck.length > 0) {
    findings.push({ type: 'warn', text: `百万大单 TOP10 中 ${bigStuck.length} 个超 30 天未跟进：${bigStuck.map(t => t.name).join('、')}` })
  }
  if (stage12Rate > 0.5) {
    findings.push({ type: 'warn', text: `低阶段（1-2 期）商机金额占比 ${(stage12Rate * 100).toFixed(0)}%，整体处于前期积累阶段，需推动商机前移` })
  } else {
    findings.push({ type: 'good', text: `3+ 阶段商机金额占比 ${(100 - stage12Rate * 100).toFixed(0)}%，阶段结构合理` })
  }
  if (coverage < 50) {
    findings.push({ type: 'warn', text: `跟进覆盖率仅 ${coverage.toFixed(0)}%，${followupAnalysis.noFollowupCount} 个商机无任何跟进记录` })
  } else if (active7d === 0) {
    findings.push({ type: 'warn', text: '最近 7 天无任何跟进记录，整体推进停滞' })
  } else {
    findings.push({ type: 'good', text: `跟进覆盖率 ${coverage.toFixed(0)}%，近 7 天 ${active7d} 次跟进，推进活跃` })
  }
  if (issueRate > 20) {
    findings.push({
      type: 'bad',
      text: `问题类跟进占比 ${issueRate.toFixed(0)}%，聚焦：${followupAnalysis.issueKeywords.slice(0, 3).map(k => k.word).join('、') || '—'}`,
    })
  } else if (issueRate > 0) {
    findings.push({ type: 'good', text: `问题类跟进占比 ${issueRate.toFixed(0)}%，风险可控` })
  }

  const actions = []
  stuckTodo.filter(s => s.stayDays >= 60).forEach(s => {
    actions.push({ level: 'P0', text: `立即跟进「${s.name}」（${s.owner}，已 ${s.stayDays} 天未跟进）` })
  })
  if (inactiveCount > 0) actions.push({ level: 'P1', text: `推动 ${inactiveCount} 个超 30 天未跟进商机跟进并更新进展` })
  if (stage12Rate > 0.5) actions.push({ level: 'P1', text: '推动低阶段商机向 3+ 阶段前移，明确下一步节点' })
  if (coverage < 70) actions.push({ level: 'P2', text: '提升跟进频率与覆盖率，建立周期性跟进机制' })
  if (issueRate > 15) actions.push({ level: 'P2', text: '问题类跟进建议附下一步计划，形成闭环跟踪' })

  // ===== 平台运营工作量概览（体现平台使用工作量与工作内容）=====
  const workSummary = {
    totalOpps: overview.totalCount,
    totalFollowups: followupAnalysis.totalFollowups,
    coveredOpps: followupAnalysis.coveredCount,
    coverage: followupAnalysis.coverage,
    activeUsers: followupAnalysis.activeUserCount,
    active7d: followupAnalysis.active7d,
    issueCount: followupAnalysis.issueCount,
    openIssues: followupAnalysis.openIssues,
    newBiz: newBiz.total,
    stage3plusCount: overview.stage3plusCount,
    typeStats: followupAnalysis.typeStats,
    byUser: followupAnalysis.byUser.slice(0, 8),
  }

  const summary =
    `整体健康度${grade}（${score} 分）` +
    (inactiveCount > 0 ? `，${inactiveCount} 个商机超 30 天未跟进` : '') +
    (coverage < 60 ? `，跟进覆盖 ${coverage.toFixed(0)}% 待提升` : '') +
    (bigStuck.length > 0 ? `，${bigStuck.length} 个百万大单需优先跟进` : '') +
    '。'

  return { score, grade, gradeColor, summary, findings, actions, workSummary }
}

/**
 * 跟进内容风险识别规则：从各项目跟进记录文本中提取风险信号
 * 用于「存在问题」项目的判定与风险归因
 */
const RISK_RULES = [
  { label: '进度延期', words: ['暂无进展', '暂无有效进展', '没有有效进展', '没有进展', '没进展', '无进展', '无有效进展', '项目暂停', '项目搁置', '暂时搁置', '停滞', '拖期', '迟迟未落地', '延期'], severity: 'bad' },
  { label: '预算资金', words: ['预算不足', '没有预算', '预算没', '预算未', '预算还在', '预算不多', '资金问题', '资金未', '资金批复', '回款', '融资', '国债', '经费', '涨价', '造价翻'], severity: 'bad' },
  { label: '竞争压力', words: ['竞品', '竞争', '对手', '友商', '压价'], severity: 'warn' },
  { label: '技术方案', words: ['技术不', '方案不', '测试失败', '不满足', '不兼容', '性能', '需求变更'], severity: 'warn' },
  { label: '决策观望', words: ['犹豫', '观望', '迟迟', '没反馈', '无反馈', '考虑中', '不确定', '待定'], severity: 'warn' },
  { label: '流失风险', words: ['丢单', '流失', '放弃', '终止', '取消'], severity: 'bad' },
]

/**
 * 从跟进内容中识别风险（每条规则最多命中一次）
 * 传入的内容应为「最新」跟进记录，反映项目当前状态
 * @returns [{ label, severity, excerpt }]
 */
function detectContentRisks(contents) {
  const hits = []
  for (const rule of RISK_RULES) {
    let matched = null
    for (const c of contents) {
      const w = rule.words.find(x => c.includes(x))
      if (w) { matched = { c, w }; break }
    }
    if (!matched) continue
    const { c, w } = matched
    const idx = c.indexOf(w)
    const start = Math.max(0, idx - 12)
    const end = Math.min(c.length, idx + w.length + 24)
    const excerpt = (start > 0 ? '…' : '') + c.slice(start, end) + (end < c.length ? '…' : '')
    hits.push({ label: rule.label, severity: rule.severity, excerpt })
  }
  return hits
}

/**
 * 构建重点商机 Review 分析（第 4 节）
 * 对所有重点商机的 review 信息（阶段 / 金额 / 预计签约日期 / 跟进时效 / 跟进内容）进行分析分类，
 * 归类为 4 类：正常跟进 / 即将落单 / 待跟进 / 存在问题。
 *
 * 分类规则（规则引擎，可解释、稳定，AI 服务不可用时的等价降级实现）：
 *   优先级从高到低，每个商机只归入一类：
 *   1. 存在问题：资金 / 流失 / 竞争 / 技术等任一风险命中，或预计签约显著超期（>30 天）
 *   2. 待跟进：进度延期 / 决策观望风险命中
 *   3. 即将落单：无上述风险且阶段 ≥5（投标 / 合同签订 / 采购）
 *   4. 正常跟进：其余（无风险且中期正常推进）
 *   不活跃商机（CRM 未跟进天数 > 30 天）为独立维度，不受上述优先级影响
 */
function buildReviewAnalysis(rows, followupRows) {
  const nowTs = Date.now()
  const DAY = 24 * 60 * 60 * 1000
  const lists = { closing: [], follow: [], problem: [], normal: [], inactive: [] }

  // 每个商机的全部跟进内容（按跟进时间倒序，最新在前；风险识别以最新一条为准）
  const followupByOpp = {}
  for (const f of followupRows) {
    if (!followupByOpp[f.opportunityId]) followupByOpp[f.opportunityId] = []
    followupByOpp[f.opportunityId].push({
      content: String(f.content || ''),
      at: f.followupAt ? new Date(f.followupAt).getTime() : 0,
    })
  }
  for (const id of Object.keys(followupByOpp)) {
    followupByOpp[id].sort((a, b) => b.at - a.at)
  }

  for (const r of rows) {
    const stage = r.stage || '1-发现商机'
    const stageNum = parseInt(stage.split('-')[0]) || 0
    const amt = Number(r.predicted_amount) || 0
    const closeDate = r.expected_close_date ? new Date(r.expected_close_date) : null
    const days = Number(r.unfollowed_days) || 0
    const closeOverdueDays = closeDate ? Math.floor((nowTs - closeDate.getTime()) / DAY) : null

    const item = {
      id: r.id,
      name: r.name || '未命名',
      customer: r.customer_name || '—',
      region: r.region || '未分配',
      stage,
      level: r.level || '—',
      money: fmtWan(amt),
      owner: r.owner_name || '—',
      presales: r.presales_owner || '—',
      closeDate: closeDate ? dayjs(closeDate).format('YYYY-MM-DD') : '—',
      stayDays: days,
    }

    // 从最新一条跟进内容识别风险（反映当前状态，避免历史「没进展」被后续进展覆盖）
    const recs = followupByOpp[r.id] || []
    const latestContent = recs.length ? recs[0].content : ''
    const contentRisks = detectContentRisks([latestContent])
    // 仅显著超期（>30 天）才判为签约超期，避免「已投标 / 待招标等推进中」项目被轻微超期误报
    const overdue = closeOverdueDays !== null && closeOverdueDays > 30

    // 风险拆分：进度延期 / 决策观望 → 待跟进清单；其余（预算资金 / 流失风险 / 竞争压力 / 技术方案）→ 存在问题
    const followRisks = contentRisks.filter(x => x.label === '进度延期' || x.label === '决策观望')
    const problemRisks = contentRisks.filter(x => x.label !== '进度延期' && x.label !== '决策观望')

    // 解除 4.4 收口规则（金额 / 严重度门槛），全量展示风险：
    // - 存在问题：任一资金 / 流失 / 竞争 / 技术等风险命中，或签约显著超期（>30 天）
    // - 待跟进：进度延期 / 决策观望命中，但优先归入存在问题（互斥，不重复）
    const isProblem = problemRisks.length > 0 || overdue
    const isFollow = !isProblem && followRisks.length > 0

    if (isProblem) {
      lists.problem.push({
        ...item,
        risks: problemRisks,
        overdueDays: overdue ? closeOverdueDays : null,
        reason: [
          problemRisks.length ? `跟进内容识别风险：${problemRisks.map(x => x.label).join('、')}` : '',
          overdue ? `预计签约已过期 ${closeOverdueDays} 天` : '',
        ].filter(Boolean).join('；'),
      })
    } else if (isFollow) {
      lists.follow.push({
        ...item,
        risks: followRisks,
        overdueDays: null,
        reason: `跟进内容识别风险：${followRisks.map(x => x.label).join('、')}`,
      })
    } else if (stageNum >= 5) {
      lists.closing.push({ ...item, reason: `已进入「${stage}」阶段` })
    } else {
      lists.normal.push({ ...item })
    }

    // 不活跃商机（独立维度）：CRM 未跟进天数 > 30 天，不受上述分类优先级影响
    if (days > 30) {
      lists.inactive.push(item)
    }
  }

  // 各类按「大区 → 销售」排序（同销售内按金额降序），便于领导按区域查看
  for (const k of Object.keys(lists)) {
    lists[k].sort((a, b) => {
      const r = String(a.region).localeCompare(String(b.region), 'zh-Hans')
      if (r !== 0) return r
      const o = String(a.owner).localeCompare(String(b.owner), 'zh-Hans')
      if (o !== 0) return o
      return b.money - a.money
    })
  }

  const total = rows.length
  const pct = n => (total ? Number((n / total * 100).toFixed(1)) : 0)
  const stats = {
    normal: { count: lists.normal.length, pct: pct(lists.normal.length) },
    closing: { count: lists.closing.length, pct: pct(lists.closing.length) },
    follow: { count: lists.follow.length, pct: pct(lists.follow.length) },
    problem: { count: lists.problem.length, pct: pct(lists.problem.length) },
  }

  const sumAmount = arr => Math.round(arr.reduce((s, x) => s + x.money, 0) * 100) / 100
  const amount = {
    normal: sumAmount(lists.normal),
    closing: sumAmount(lists.closing),
    follow: sumAmount(lists.follow),
    problem: sumAmount(lists.problem),
    inactive: sumAmount(lists.inactive),
  }

  // 分析结论（规则生成，带分级）
  const insights = []
  if (lists.problem.length) {
    insights.push({ type: 'bad', text: `${lists.problem.length} 个商机存在资金、流失、竞争、技术等风险或签约超期，金额合计 ${amount.problem} 万，需重点排查` })
  } else {
    insights.push({ type: 'good', text: '未识别到资金、流失等风险或签约超期商机' })
  }
  if (lists.follow.length) {
    insights.push({ type: 'warn', text: `${lists.follow.length} 个商机存在进度延期或决策观望，需持续跟进推动` })
  }
  if (lists.closing.length) {
    insights.push({ type: 'good', text: `${lists.closing.length} 个商机已进入投标 / 合同 / 采购阶段，即将落单，金额合计 ${amount.closing} 万` })
  }
  insights.push({ type: 'good', text: `${lists.normal.length} 个商机正常推进中，占比 ${stats.normal.pct}%` })

  return { total, stats, amount, lists, insights }
}

/**
 * 构建完整 DATA 对象 — 单次遍历聚合所有指标
 */
export async function buildReportData() {
  const now = Date.now()
  if (cache && (now - cacheTime) < CACHE_TTL) {
    console.log('[reportDataBuilder] 命中缓存，跳过计算')
    return cache
  }

  console.time('[reportDataBuilder] 总耗时')
  const rows = await getKeyOpportunities()
  const followupRows = await getFollowupRecords()
  console.log(`[reportDataBuilder] 查询到 ${rows.length} 条商机, ${followupRows.length} 条跟进记录`)

  // ===== 真实未跟进天数（基于跟进记录，替代静态 unfollowed_days 字段）=====
  const nowTs = Date.now()
  const DAY = 24 * 60 * 60 * 1000
  const lastFollowupMap = {} // opportunityId → 最近跟进时间戳
  for (const f of followupRows) {
    const at = f.followupAt ? new Date(f.followupAt).getTime() : nowTs
    if (!lastFollowupMap[f.opportunityId] || at > lastFollowupMap[f.opportunityId]) {
      lastFollowupMap[f.opportunityId] = at
    }
  }
  const realUnfollowedDays = {} // opportunityId → 真实未跟进天数
  for (const r of rows) {
    const last = lastFollowupMap[r.id]
    if (last) {
      realUnfollowedDays[r.id] = Math.max(0, Math.floor((nowTs - last) / DAY))
    } else {
      // 无跟进记录：按创建时间计算（创建越久、从未跟进视为超期越久）
      const created = r.created_at ? new Date(r.created_at).getTime() : nowTs
      realUnfollowedDays[r.id] = Math.max(0, Math.floor((nowTs - created) / DAY))
    }
  }

  const fmt = fmtWan

  // ===== 初始化所有累加器 =====
  const regionMap = {}   // region → { count, totalAmount, inactiveAmount, inactiveCount, stage3plusAmount, stage3plusCount, stage12Amount, stage12Count, bigDealCount, tiers }
  const ownerMap = {}    // owner_name → { count, totalAmount, tiers }
  const solutionMap = {} // presales_owner → { count, totalAmount }
  const OWNER_TIER_NAMES = ['小于 50 万', '50万–200万', '≥200 万']
  const stageMap = {}    // stage → { cnt, amount }
  const TIER_NAMES = ['小于 50 万', '50–100 万', '≥100 万']
  const tiers = [
    { name: TIER_NAMES[0], min: 0,       max: 500000,  cnt: 0, amount: 0, color: '#5b8cff' },
    { name: TIER_NAMES[1], min: 500000,  max: 1000000, cnt: 0, amount: 0, color: '#7c5bff' },
    { name: TIER_NAMES[2], min: 1000000, max: Infinity, cnt: 0, amount: 0, color: '#f59e0b' },
  ]

  // 本周新建
  const weekAgo = dayjs().subtract(7, 'day').toDate()
  const newBizByRegion = {}
  let newBizTotal = 0

  // 超30天未跟进
  const stuckList = []

  // TOP10 候选
  const top10Candidates = []

  // ===== 单次遍历 =====
  for (const r of rows) {
    const amt = Number(r.predicted_amount) || 0
    const stage = r.stage || '1-发现商机'
    const stageNum = parseInt(stage.split('-')[0]) || 0
    const region = r.region || '未分配'
    const isInactive = (Number(r.unfollowed_days) || 0) > 30

    // ── 区域指标 ──
    if (!regionMap[region]) {
      regionMap[region] = {
        count: 0, totalAmount: 0, inactiveAmount: 0, inactiveCount: 0,
        stage3plusAmount: 0, stage3plusCount: 0, stage12Amount: 0, stage12Count: 0, bigDealCount: 0,
        tiers: { [TIER_NAMES[0]]: { cnt: 0, amount: 0 }, [TIER_NAMES[1]]: { cnt: 0, amount: 0 }, [TIER_NAMES[2]]: { cnt: 0, amount: 0 } },
      }
    }
    const rm = regionMap[region]
    rm.count++
    rm.totalAmount += amt
    if (isInactive) { rm.inactiveAmount += amt; rm.inactiveCount++ }
    if (stageNum >= 3) {
      rm.stage3plusAmount += amt; rm.stage3plusCount++
      if (amt >= 1000000) rm.bigDealCount++
    } else {
      rm.stage12Amount += amt; rm.stage12Count++
    }

    // ── 销售人员指标 ──
    const owner = r.owner_name || '未分配'
    if (!ownerMap[owner]) {
      ownerMap[owner] = { count: 0, totalAmount: 0, tiers: { [OWNER_TIER_NAMES[0]]: 0, [OWNER_TIER_NAMES[1]]: 0, [OWNER_TIER_NAMES[2]]: 0 } }
    }
    const om = ownerMap[owner]
    om.count++
    om.totalAmount += amt
    // 销售人员金额梯度
    if (amt < 500000) { om.tiers[OWNER_TIER_NAMES[0]]++ }
    else if (amt < 2000000) { om.tiers[OWNER_TIER_NAMES[1]]++ }
    else { om.tiers[OWNER_TIER_NAMES[2]]++ }

    // ── 解决方案经理指标（业务已并入主责售前，取 presales_owner）──
    const solutionMgr = r.presales_owner || '未分配'
    if (!solutionMap[solutionMgr]) { solutionMap[solutionMgr] = { count: 0, totalAmount: 0 } }
    const sm = solutionMap[solutionMgr]
    sm.count++
    sm.totalAmount += amt

    // ── 阶段分布 ──
    if (!stageMap[stage]) stageMap[stage] = { cnt: 0, amount: 0 }
    stageMap[stage].cnt++
    stageMap[stage].amount += amt

    // ── 金额梯度 ──
    for (const t of tiers) {
      if (amt >= t.min && amt < t.max) {
        t.cnt++; t.amount += amt
        if (rm.tiers[t.name]) { rm.tiers[t.name].cnt++; rm.tiers[t.name].amount += amt }
        break
      }
    }

    // ── TOP10 候选 ──
    if (stageNum >= 3 && amt >= 1000000) {
      top10Candidates.push(r)
    }

    // ── 本周新建 ──
    if (r.created_at && new Date(r.created_at) >= weekAgo) {
      newBizTotal++
      newBizByRegion[region] = (newBizByRegion[region] || 0) + 1
    }

    // ── 超30天未跟进 ──
    if (isInactive) {
      stuckList.push(r)
    }
  }

  // ===== 后处理 =====

  // 区域排序 & 汇总
  const regionList = Object.entries(regionMap)
    .map(([region, m]) => ({ region, ...m }))
    .sort((a, b) => a.region.localeCompare(b.region, 'zh-Hans'))

  const regionTotal = regionList.reduce((s, r) => ({
    count: s.count + r.count,
    totalAmount: s.totalAmount + r.totalAmount,
    inactiveAmount: s.inactiveAmount + r.inactiveAmount,
    inactiveCount: s.inactiveCount + r.inactiveCount,
    stage3plusAmount: s.stage3plusAmount + r.stage3plusAmount,
    stage3plusCount: s.stage3plusCount + r.stage3plusCount,
    stage12Amount: s.stage12Amount + r.stage12Amount,
    stage12Count: s.stage12Count + r.stage12Count,
    bigDealCount: s.bigDealCount + r.bigDealCount,
  }), { count: 0, totalAmount: 0, inactiveAmount: 0, inactiveCount: 0, stage3plusAmount: 0, stage3plusCount: 0, stage12Amount: 0, stage12Count: 0, bigDealCount: 0 })

  const totalAmount = regionTotal.totalAmount
  const totalCount = regionTotal.count

  // 阶段排序（按阶段编号）
  const stageFlow = Object.entries(stageMap)
    .sort(([a], [b]) => (parseInt(a.split('-')[0]) || 99) - (parseInt(b.split('-')[0]) || 99))
    .map(([stage, m]) => ({ stage, cnt: m.cnt, amount: fmt(m.amount) }))

  // TOP10
  const top10BigDeals = top10Candidates
    .sort((a, b) => (Number(b.predicted_amount) || 0) - (Number(a.predicted_amount) || 0))
    .slice(0, 10)
    .map(r => ({
      name: r.name || '未命名',
      money: fmt(r.predicted_amount),
      owner: r.owner_name || '—',
      presales: r.presales_owner || '—',
      region: r.region || '未分配',
      stage: r.stage || '—',
      closeDate: r.expected_close_date ? dayjs(r.expected_close_date).format('YYYY-MM-DD') : '—',
      stayDays: Number(r.unfollowed_days) || 0,
      risk: (Number(r.unfollowed_days) || 0) > 14 ? `⚠️ ${Number(r.unfollowed_days)}天未跟进` : '✅ 近期跟进',
      focus: r.current_progress || r.key_health || '',
    }))

  // 超30天未跟进 TOP10
  const stuckTodo = stuckList
    .sort((a, b) => (realUnfollowedDays[b.id] || 0) - (realUnfollowedDays[a.id] || 0))
    .slice(0, 10)
    .map(r => ({
      priority: (realUnfollowedDays[r.id] || 0) >= 60 ? 'P0' : 'P1',
      name: r.name || '未命名',
      region: r.region || '未分配',
      owner: r.owner_name || '—',
      stage: r.stage || '—',
      money: fmt(r.predicted_amount),
      stayDays: realUnfollowedDays[r.id] || 0,
      reason: `超过 ${realUnfollowedDays[r.id]} 天未跟进，当前阶段：${r.stage || '未知'}，金额：${fmt(r.predicted_amount)} 万元`,
    }))

  // 本周新建
  const newBiz = {
    total: newBizTotal,
    byRegion: Object.entries(newBizByRegion)
      .map(([region, cnt]) => ({ region, cnt }))
      .sort((a, b) => b.cnt - a.cnt),
  }

  // 金额梯度（金额转换为万）
  const amountTiers = tiers.filter(t => t.cnt > 0).map(t => ({ ...t, amount: fmt(t.amount) }))

  // 销售人员排序 & 汇总（按金额降序）
  const ownerBreakdown = Object.entries(ownerMap)
    .map(([owner, m]) => ({
      owner,
      count: m.count,
      totalAmount: fmt(m.totalAmount),
      tiers: OWNER_TIER_NAMES.map(name => ({ name, count: m.tiers[name] || 0 })),
    }))
    .sort((a, b) => b.totalAmount - a.totalAmount)

  // 解决方案经理排序 & 汇总（按金额降序）
  const solutionBreakdown = Object.entries(solutionMap)
    .map(([name, m]) => ({ name, count: m.count, totalAmount: fmt(m.totalAmount) }))
    .sort((a, b) => b.totalAmount - a.totalAmount)

  // 按大区的金额梯度分布
  const byRegionTiers = regionList.map(r => ({
    region: r.region,
    tiers: TIER_NAMES.map(name => ({
      name,
      count: r.tiers[name]?.cnt || 0,
      amount: fmt(r.tiers[name]?.amount || 0),
    })),
  }))

  // ===== 跟进记录分析 =====
  const followupAnalysis = buildFollowupAnalysis(rows, followupRows)

  // ===== 重点商机 Review 分析（第 4 节）=====
  const reviewAnalysis = buildReviewAnalysis(rows, followupRows)

  // ===== 构建结果 =====
  const result = {
    meta: {
      snapshotDate: dayjs().format('YYYY-MM-DD'),
      reportDate: dayjs().format('YYYY-MM-DD'),
      title: '重点商机大盘分析',
    },
    overview: {
      totalCount,
      totalAmount: fmt(totalAmount),
      inactiveAmount: fmt(regionTotal.inactiveAmount),
      inactiveCount: regionTotal.inactiveCount,
      inactiveRate: totalAmount > 0 ? (regionTotal.inactiveAmount / totalAmount * 100).toFixed(1) : '0',
      stage3plusAmount: fmt(regionTotal.stage3plusAmount),
      stage3plusCount: regionTotal.stage3plusCount,
      stage12Amount: fmt(regionTotal.stage12Amount),
    },
    regionBreakdown: regionList.map(r => ({
      region: r.region,
      count: r.count,
      totalAmount: fmt(r.totalAmount),
      inactiveAmount: fmt(r.inactiveAmount),
      inactiveCount: r.inactiveCount,
      inactiveRate: r.totalAmount > 0 ? (r.inactiveAmount / r.totalAmount * 100).toFixed(1) : '0',
      stage3plusAmount: fmt(r.stage3plusAmount),
      stage3plusCount: r.stage3plusCount,
      stage12Amount: fmt(r.stage12Amount),
      stage12Count: r.stage12Count,
      bigDealCount: r.bigDealCount,
      focusRate: r.totalAmount > 0 ? (r.stage3plusAmount / r.totalAmount * 100).toFixed(1) : '0',
    })),
    amountTiers,
    byRegionTiers,
    ownerBreakdown,
    solutionBreakdown,
    top10BigDeals,
    stageFlow,
    newBiz,
    stuckTodo,
    followupAnalysis,
    reviewAnalysis,
  }

  // ===== 整体分析结论（第 5 节）=====
  result.conclusion = buildConclusion(result.overview, stageFlow, stuckTodo, top10BigDeals, result.followupAnalysis, result.newBiz)

  // 写入缓存
  cache = result
  cacheTime = now
  console.timeEnd('[reportDataBuilder] 总耗时')

  return result
}
