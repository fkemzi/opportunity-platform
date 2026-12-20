// 规则引擎：基于商机数据生成结构化报告（无 AI 依赖，最终降级）
// 输出 HTML + 评分 + 风险/建议
export function generateRuleBasedReport(opp) {
  const score = scoreOpportunity(opp)
  const risks = detectRisks(opp)
  const suggestions = generateSuggestions(opp, risks)
  const actions = generateActions(opp)

  const html = renderHTML(opp, { score, risks, suggestions, actions })

  return {
    html,
    summary: `健康度 ${score}/100，发现 ${risks.length} 项风险`,
    score,
    tokens: 0,
    model: 'rules-v1',
    source: 'rules',
  }
}

function scoreOpportunity(opp) {
  let score = 50

  // 级别加分
  const levelScore = { S: 20, A: 10, B: 0, C: -10 }
  score += levelScore[opp.level] || 0

  // 阶段加分
  const stageScore = {
    方案论证: 5, 投标: 15, 商务谈判: 20, 合同签署: 25,
    赢单: 30, 输单: -30,
  }
  score += stageScore[opp.stage] || 0

  // 减分项
  if (!opp.ownerId) score -= 10
  if (!opp.presalesOwner) score -= 5

  // 最近更新
  const daysSinceUpdate = opp.updatedAt
    ? Math.floor((Date.now() - new Date(opp.updatedAt)) / 86400000)
    : 999
  if (daysSinceUpdate > 30) score -= 20
  else if (daysSinceUpdate > 14) score -= 10
  else if (daysSinceUpdate > 7) score -= 5

  // 毛利
  const amt = parseFloat(opp.predictedAmount) || 0
  const profit = parseFloat(opp.profit) || 0
  if (amt > 0) {
    // 用乘法代替除法避免浮点精度问题
    if (profit * 10 < amt) score -= 10
  }

  return Math.max(0, Math.min(100, score))
}

function detectRisks(opp) {
  const risks = []

  if (!opp.ownerId) risks.push('未指定销售负责人')
  if (!opp.presalesOwner) risks.push('未指定售前支持')
  if (!opp.customerName) risks.push('客户名称缺失')
  if (!opp.expectedCloseDate) risks.push('预计签约时间未填')

  const amt = parseFloat(opp.predictedAmount) || 0
  const profit = parseFloat(opp.profit) || 0
  // 用乘法代替除法避免浮点精度问题
  if (amt > 0 && profit * 10 < amt) risks.push('毛利率偏低（<10%）')

  const daysSinceUpdate = opp.updatedAt
    ? Math.floor((Date.now() - new Date(opp.updatedAt)) / 86400000)
    : 999
  if (daysSinceUpdate > 30) risks.push(`已 ${daysSinceUpdate} 天无更新，存在停滞风险`)
  else if (daysSinceUpdate > 14) risks.push(`最近 ${daysSinceUpdate} 天未更新，需跟进`)

  if (!opp.progressHistory || opp.progressHistory.length === 0) {
    risks.push('暂无进度记录')
  }

  if (opp.level === 'S' && opp.stage === '初步接触') {
    risks.push('S 级商机仍处于初步接触阶段，推进偏慢')
  }

  return risks
}

function generateSuggestions(opp, risks) {
  const sug = []
  if (risks.some(r => r.includes('停滞'))) {
    sug.push('尽快安排客户回访，更新商机阶段')
  }
  if (risks.some(r => r.includes('售前'))) {
    sug.push('协调售前资源介入，补充技术方案')
  }
  if (risks.some(r => r.includes('毛利率'))) {
    sug.push('评估成本结构，与客户沟通提价空间')
  }
  if (opp.level === 'S') {
    sug.push('S 级商机建议每周汇报进度，协调资源倾斜')
  }
  if (sug.length === 0) {
    sug.push('保持现有节奏，按计划推进')
    sug.push('及时更新进度历史和客户反馈')
  }
  return sug
}

function generateActions(opp) {
  const actions = []
  if (!opp.presalesOwner) actions.push('指定售前负责人')
  if (!opp.expectedCloseDate) actions.push('确认预计签约时间')
  actions.push('本周更新进度历史')
  actions.push('与客户确认下一步里程碑')
  if (opp.level === 'S' || opp.level === 'A') {
    actions.push('组织周度评审会议')
  }
  return actions.slice(0, 5)
}

function renderHTML(opp, { score, risks, suggestions, actions }) {
  const amt = (parseFloat(opp.predictedAmount) || 0) / 10000
  const profit = (parseFloat(opp.profit) || 0) / 10000
  const scoreColor = score >= 80 ? '#52c41a' : score >= 60 ? '#faad14' : '#f5222d'
  const scoreLabel = score >= 80 ? '优秀' : score >= 60 ? '一般' : '需关注'

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<title>${opp.name} - 健康度分析报告</title>
<script src="https://cdn.tailwindcss.com"></script>
<style>
  body { font-family: -apple-system, "PingFang SC", sans-serif; background: #f5f5f5; padding: 24px; }
  .card { background: white; border-radius: 8px; padding: 24px; margin-bottom: 16px; box-shadow: 0 1px 3px rgba(0,0,0,0.05); }
  .score-num { font-size: 64px; font-weight: 700; color: ${scoreColor}; }
</style>
</head>
<body>
<div class="max-w-4xl mx-auto">
  <div class="card">
    <div class="flex items-center justify-between">
      <div>
        <div class="text-sm text-gray-500">商机分析报告（规则引擎）</div>
        <h1 class="text-2xl font-bold mt-1" style="color:#1a5c9e">${opp.name}</h1>
        <div class="text-sm text-gray-600 mt-2">
          ${opp.customerName || '客户未填'} · 级别 ${opp.level} · 阶段 ${opp.stage || '未指定'} · ${opp.region || '区域未指定'}
        </div>
      </div>
      <div class="text-center">
        <div class="text-sm text-gray-500">健康度评分</div>
        <div class="score-num">${score}</div>
        <div class="text-sm font-medium" style="color:${scoreColor}">${scoreLabel}</div>
      </div>
    </div>
  </div>

  <div class="card">
    <h2 class="text-lg font-bold mb-3" style="color:#1a5c9e">📊 核心数据</h2>
    <div class="grid grid-cols-3 gap-4">
      <div>
        <div class="text-xs text-gray-500">预测金额</div>
        <div class="text-xl font-bold">${amt.toFixed(2)} 万</div>
      </div>
      <div>
        <div class="text-xs text-gray-500">预测毛利</div>
        <div class="text-xl font-bold">${profit.toFixed(2)} 万</div>
      </div>
      <div>
        <div class="text-xs text-gray-500">毛利率</div>
        <div class="text-xl font-bold">${amt > 0 ? ((profit / amt) * 100).toFixed(1) : 0}%</div>
      </div>
    </div>
  </div>

  <div class="card">
    <h2 class="text-lg font-bold mb-3" style="color:#f5222d">⚠️ 风险扫描（${risks.length}）</h2>
    ${risks.length === 0 ? '<div class="text-gray-500">✓ 未发现明显风险</div>' : `<ul class="space-y-2">${risks.map(r => `<li class="flex items-start"><span class="text-red-500 mr-2">●</span><span>${r}</span></li>`).join('')}</ul>`}
  </div>

  <div class="card">
    <h2 class="text-lg font-bold mb-3" style="color:#fa8c16">💡 推进建议</h2>
    <ul class="space-y-2">
      ${suggestions.map(s => `<li class="flex items-start"><span class="text-orange-500 mr-2">●</span><span>${s}</span></li>`).join('')}
    </ul>
  </div>

  <div class="card">
    <h2 class="text-lg font-bold mb-3" style="color:#52c41a">✅ 下一步行动</h2>
    <ol class="space-y-2 list-decimal list-inside">
      ${actions.map(a => `<li>${a}</li>`).join('')}
    </ol>
  </div>

  <div class="text-center text-xs text-gray-400 mt-6">
    报告生成于 ${new Date().toLocaleString('zh-CN')} · 规则引擎 v1
  </div>
</div>
</body>
</html>`
}
