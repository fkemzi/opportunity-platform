// AI 分析路由：OpenClaw (方案A) → 云端 LLM → 规则引擎 三级降级
// 方案 A：生成 Excel → 上传 workspace → /tools/invoke 触发分析
// 方案 B：/v1/chat/completions 对话（备用，单商机分析）
// 配置全部从数据库读取（ai_settings 表），支持热更新无需重启
import { getAISetting } from './aiSettings.js'
import { OpenClawClient } from './openclawClient.js'
import { OpenClawToolsClient } from './openclawToolsClient.js'
import { LLMClient } from './llmClient.js'
import { generateRuleBasedReport } from './reportRules.js'
import { exportKeyOpportunities } from './opportunityExporter.js'

export class AIRouter {
  constructor() {
    this.openclaw = new OpenClawClient()
    this.openclawTools = new OpenClawToolsClient()
    this.cloud = new LLMClient()
  }

  // 读取动态配置（每次调用都从 DB 读取最新配置）
  async getDynamicConfig() {
    const provider = await getAISetting('llm_provider', 'deepseek')
    const apiKey = await getAISetting('llm_api_key', '')
    const model = await getAISetting('llm_model', '')
    const timeout = parseInt(await getAISetting('llm_timeout', '60000'))
    const openclawUrl = await getAISetting('openclaw_url', process.env.OPENCLAW_URL || '')
    const openclawToken = await getAISetting('openclaw_token', '')
    const openclawModel = await getAISetting('openclaw_model', 'qwen2.5:14b')
    const openclawWorkspace = await getAISetting('openclaw_workspace', '/root/.openclaw/workspace')
    const autoUseLlm = (await getAISetting('auto_use_llm', '0')) === '1'
    return {
      provider, apiKey, model, timeout,
      openclawUrl, openclawToken, openclawModel, openclawWorkspace, autoUseLlm,
    }
  }

  async getStatus() {
    const cfg = await this.getDynamicConfig()
    // 检测 OpenClaw 可用性（方案 A: chatCompletions, 方案 B: tools/invoke）
    this.openclawTools.configure({
      url: cfg.openclawUrl,
      token: cfg.openclawToken,
      workspaceDir: cfg.openclawWorkspace,
    })
    const healthOk = await this.openclawTools.healthCheck()
    const chatOk = healthOk // 同一端口，health通则chat也通
    return {
      openclaw: {
        available: healthOk,
        method: healthOk ? 'chatCompletions' : 'none',
        url: cfg.openclawUrl,
      },
      cloud: {
        provider: cfg.provider,
        configured: Boolean(cfg.apiKey && cfg.apiKey.length > 10),
        model: cfg.model || '(默认)',
      },
      rules: { available: true },
      autoUseLlm: cfg.autoUseLlm,
    }
  }

  async probeOpenClaw(cfg) {
    const old = { url: this.openclaw.baseURL, token: this.openclaw.token, model: this.openclaw.defaultModel }
    this.openclaw.baseURL = cfg.openclawUrl
    this.openclaw.token = cfg.openclawToken
    this.openclaw.defaultModel = cfg.openclawModel
    const ok = await this.openclaw.healthCheck()
    this.openclaw.baseURL = old.url
    this.openclaw.token = old.token
    this.openclaw.defaultModel = old.model
    return ok
  }

  async analyze(opportunity, options = {}) {
    const cfg = await this.getDynamicConfig()

    // 1. 优先 OpenClaw（本地）
    if (cfg.openclawUrl) {
      try {
        const ok = await this.tryOpenClaw(cfg)
        if (ok) {
          const result = await this.callOpenClaw(opportunity, cfg, options)
          return { ...result, source: 'openclaw' }
        }
      } catch (e) {
        console.warn('[AIRouter] OpenClaw 失败:', e.message)
      }
    }

    // 2. 降级到云端 LLM
    if (cfg.apiKey && cfg.apiKey.length > 10) {
      try {
        const result = await this.callCloud(opportunity, cfg, options)
        return { ...result, source: 'cloud' }
      } catch (e) {
        console.warn('[AIRouter] 云端 LLM 失败:', e.message)
      }
    }

    // 3. 终极降级：规则引擎
    const result = generateRuleBasedReport(opportunity)
    return { ...result, source: 'rules' }
  }

  async tryOpenClaw(cfg) {
    const old = { url: this.openclaw.baseURL, token: this.openclaw.token, model: this.openclaw.defaultModel }
    this.openclaw.baseURL = cfg.openclawUrl
    this.openclaw.token = cfg.openclawToken
    this.openclaw.defaultModel = cfg.openclawModel
    const ok = await this.openclaw.healthCheck()
    // 不还原，下面的调用继续用这个配置
    return ok
  }

  async callOpenClaw(opp, cfg, options) {
    const prompt = this.buildPrompt(opp, options)
    const result = await this.openclaw.chat([
      {
        role: 'system',
        content: '你是售前/商机管理专家，输出严格 JSON: { "summary": "80字总结", "score": 0-100, "html": "完整HTML", "opinion": "售前专家结论性意见（150字内）" }',
      },
      { role: 'user', content: prompt },
    ], { temperature: 0.5, maxTokens: 4000 })

    const content = result.choices?.[0]?.message?.content || '{}'
    const parsed = this.parseJSON(content)
    return {
      html: parsed.html || '<p>报告生成失败</p>',
      summary: parsed.summary || '',
      score: parsed.score || 0,
      opinion: parsed.opinion || '',
      tokens: result.usage?.total_tokens || 0,
      model: result.model || cfg.openclawModel,
    }
  }

  async callCloud(opp, cfg, options) {
    const prompt = this.buildPrompt(opp, options)
    this.cloud.provider = cfg.provider
    this.cloud.timeout = cfg.timeout
    const result = await this.cloud.chatWithConfig(cfg, [
      {
        role: 'system',
        content: '你是售前/商机管理专家，输出严格 JSON: { "summary": "80字总结", "score": 0-100, "html": "完整HTML", "opinion": "售前专家结论性意见（150字内）" }',
      },
      { role: 'user', content: prompt },
    ], { temperature: 0.5, maxTokens: 4000 })

    const content = result.choices?.[0]?.message?.content || '{}'
    const parsed = this.parseJSON(content)
    return {
      html: parsed.html || '<p>报告生成失败</p>',
      summary: parsed.summary || '',
      score: parsed.score || 0,
      opinion: parsed.opinion || '',
      tokens: result.usage?.total_tokens || 0,
      model: result.model || cfg.model || this.cloud.getConfig().model,
    }
  }

  // 综合分析：对所有重点商机进行整体分析（方案 A：Excel → /tools/invoke）
  async analyzeAll(opportunities, options = {}) {
    const cfg = await this.getDynamicConfig()

    // 1. 优先 OpenClaw 方案 A（Excel → /tools/invoke）
    if (cfg.openclawUrl) {
      try {
        const result = await this.callOpenClawTools(cfg, options)
        return { ...result, source: 'openclaw-tools' }
      } catch (e) {
        console.warn('[AIRouter] OpenClaw tools/invoke 整体分析失败:', e.message)
      }
    }

    // 2. 降级到方案 B：OpenClaw chat（如果 tools/invoke 不通）
    if (cfg.openclawUrl) {
      try {
        const ok = await this.tryOpenClaw(cfg)
        if (ok) {
          const result = await this.callOpenClawAll(opportunities, cfg, options)
          return { ...result, source: 'openclaw-chat' }
        }
      } catch (e) {
        console.warn('[AIRouter] OpenClaw chat 整体分析失败:', e.message)
      }
    }

    // 3. 降级到云端 LLM
    if (cfg.apiKey && cfg.apiKey.length > 10) {
      try {
        const result = await this.callCloudAll(opportunities, cfg, options)
        return { ...result, source: 'cloud' }
      } catch (e) {
        console.warn('[AIRouter] 云端 LLM 整体分析失败:', e.message)
      }
    }

    // 4. 终极降级：规则引擎
    return this.generateAllRuleReport(opportunities)
  }

  // 方案 A：生成 Excel → 上传 workspace → /tools/invoke
  async callOpenClawTools(cfg, options) {
    const fs = await import('fs')
    const path = await import('path')
    const os = await import('os')

    // 1. 配置 tools 客户端
    this.openclawTools.configure({
      url: cfg.openclawUrl,
      token: cfg.openclawToken,
      workspaceDir: cfg.openclawWorkspace,
    })

    // 2. 健康检查
    const healthy = await this.openclawTools.healthCheck()
    if (!healthy) {
      throw new Error('OpenClaw 不可达')
    }

    // 3. 导出重点商机数据到临时 Excel
    const tmpDir = os.default.tmpdir()
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
    const excelFileName = `重点商机分析_${timestamp}.xlsx`
    const localPath = path.default.join(tmpDir, excelFileName)

    console.log(`[AIRouter] 导出重点商机到: ${localPath}`)
    const { count } = await exportKeyOpportunities(localPath)
    console.log(`[AIRouter] 已导出 ${count} 条重点商机`)

    // 4. 上传到 OpenClaw workspace + 调用 /tools/invoke
    console.log(`[AIRouter] 调用 OpenClaw chatCompletions 分析...`)
    const result = await this.openclawTools.analyze(localPath, excelFileName, options)

    // 5. 清理临时文件
    try { fs.default.unlinkSync(localPath) } catch {}

    return {
      html: result.html,
      summary: result.summary,
      score: options.score || 0,
      opinion: '',
      tokens: 0,
      model: 'openclaw',
    }
  }

  async callOpenClawAll(opps, cfg, options) {
    const prompt = this.buildAllPrompt(opps, options)
    const result = await this.openclaw.chat([
      {
        role: 'system',
        content: '你是售前/商机管理专家，输出严格 JSON: { "summary": "80字总结", "score": 0-100, "html": "完整HTML", "opinion": "售前专家结论性意见（150字内）" }',
      },
      { role: 'user', content: prompt },
    ], { temperature: 0.5, maxTokens: 8000 })

    const content = result.choices?.[0]?.message?.content || '{}'
    const parsed = this.parseJSON(content)
    return {
      html: parsed.html || '<p>报告生成失败</p>',
      summary: parsed.summary || '',
      score: parsed.score || 0,
      opinion: parsed.opinion || '',
      tokens: result.usage?.total_tokens || 0,
      model: result.model || cfg.openclawModel,
    }
  }

  async callCloudAll(opps, cfg, options) {
    const prompt = this.buildAllPrompt(opps, options)
    this.cloud.provider = cfg.provider
    this.cloud.timeout = cfg.timeout
    const result = await this.cloud.chatWithConfig(cfg, [
      {
        role: 'system',
        content: '你是售前/商机管理专家，输出严格 JSON: { "summary": "80字总结", "score": 0-100, "html": "完整HTML", "opinion": "售前专家结论性意见（150字内）" }',
      },
      { role: 'user', content: prompt },
    ], { temperature: 0.5, maxTokens: 8000 })

    const content = result.choices?.[0]?.message?.content || '{}'
    const parsed = this.parseJSON(content)
    return {
      html: parsed.html || '<p>报告生成失败</p>',
      summary: parsed.summary || '',
      score: parsed.score || 0,
      opinion: parsed.opinion || '',
      tokens: result.usage?.total_tokens || 0,
      model: result.model || cfg.model || this.cloud.getConfig().model,
    }
  }

  generateAllRuleReport(opps) {
    // 规则引擎降级：对整体做统计摘要
    const total = opps.length
    const totalAmt = opps.reduce((s, o) => s + (parseFloat(o.predictedAmount) || 0), 0) / 10000
    const totalProfit = opps.reduce((s, o) => s + (parseFloat(o.profit) || 0), 0) / 10000
    const avgRate = totalAmt > 0 ? ((totalProfit / totalAmt) * 100).toFixed(1) : 0
    const sCount = opps.filter(o => o.level === 'S').length
    const aCount = opps.filter(o => o.level === 'A').length
    const overdue = opps.filter(o => {
      const days = o.updatedAt ? Math.floor((Date.now() - new Date(o.updatedAt)) / 86400000) : 999
      return days > 14
    }).length

    const score = Math.max(0, 100 - overdue * 10)

    const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"><title>重点项目综合分析报告</title>
<style>
  :root{--bg:#f0f2f5;--panel:#fff;--line:#e5e7eb;--txt:#1e293b;--txt2:#64748b;--muted:#94a3b8;--accent:#2563eb;--accent2:#7c3aed;--good:#16a34a;--warn:#d97706;--bad:#dc2626;--shadow:0 1px 3px rgba(0,0,0,.08),0 4px 16px rgba(0,0,0,.04);--radius:12px}
  *{box-sizing:border-box;margin:0;padding:0}
  body{background:var(--bg);color:var(--txt);font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif;-webkit-font-smoothing:antialiased;line-height:1.6}
  .wrap{max-width:1100px;margin:0 auto;padding:28px 24px 56px}
  header.hero{display:flex;align-items:flex-end;justify-content:space-between;gap:20px;padding:24px 28px;border-radius:var(--radius);background:linear-gradient(135deg,#eff6ff,#f5f3ff 60%,#f0fdf4);border:1px solid var(--line);box-shadow:var(--shadow);position:relative;overflow:hidden}
  .hero-left .eyebrow{font-size:13px;color:var(--txt2);letter-spacing:.15em;margin-bottom:6px}
  .hero-left h1{font-size:28px;line-height:1.2;margin:0 0 6px;color:var(--txt)}
  .hero-left h1 .accent{color:var(--accent)}
  .hero-left .meta{color:var(--txt2);font-size:13px}
  .hero-right{text-align:center;min-width:80px}
  .hero-right .score-val{font-size:40px;font-weight:800;line-height:1}
  .hero-right .score-label{font-size:12px;color:var(--txt2);margin-top:4px}
  .card{background:var(--panel);border:1px solid var(--line);border-radius:var(--radius);padding:18px 20px;box-shadow:var(--shadow);margin-bottom:14px}
  .card-title{font-size:14px;font-weight:600;color:var(--txt);margin:0 0 2px}
  .card-sub{color:var(--txt2);font-size:12px;margin-bottom:10px}
  .kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin:18px 0}
  .stat-card{padding:18px;border-radius:var(--radius);text-align:center;border:1px solid var(--line);background:var(--panel);box-shadow:var(--shadow)}
  .stat-card .stat-label{font-size:12px;color:var(--txt2);margin-bottom:8px;font-weight:600}
  .stat-card .stat-value{font-size:28px;font-weight:800;line-height:1.2}
  .stat-card .stat-sub{font-size:11px;color:var(--muted);margin-top:4px}
  .stat-card.bg-blue{background:#eff6ff;border-color:#93c5fd}
  .stat-card.bg-green{background:#f0fdf4;border-color:#bbf7d0}
  .stat-card.bg-amber{background:#fffbeb;border-color:#fde68a}
  .stat-card.bg-red{background:#fef2f2;border-color:#fecaca}
  .tag{display:inline-block;padding:2px 9px;border-radius:4px;font-size:11px;font-weight:600}
  .tag-red{background:#fee2e2;color:#991b1b;border:1px solid #fecaca}
  .tag-orange{background:#fff7ed;color:#9a3412;border:1px solid #fed7aa}
  .tag-blue{background:#eff6ff;color:#1e40af;border:1px solid #93c5fd}
  .tag-green{background:#f0fdf4;color:#166534;border:1px solid #bbf7d0}
  .tag-purple{background:#f5f3ff;color:#5b21b6;border:1px solid #d8b4fe}
  table{width:100%;border-collapse:separate;border-spacing:0;font-size:13px}
  th{color:var(--txt2);font-weight:600;background:#f8fafc;font-size:12px;padding:10px 10px;border-bottom:1px solid var(--line);text-align:left;white-space:nowrap}
  td{padding:9px 10px;border-bottom:1px solid var(--line);line-height:1.5}
  tbody tr:hover td{background:#f0f5ff}
  .num-cell{text-align:right;font-weight:700;white-space:nowrap}
  .bar-container{height:18px;background:#f1f5f9;border-radius:9px;overflow:hidden;display:flex;margin-top:6px}
  .bar-segment{height:100%;transition:width .3s}
  footer{margin-top:32px;color:var(--muted);font-size:12px;text-align:center;padding-top:20px;border-top:1px solid var(--line)}
  @media(max-width:768px){.kpis{grid-template-columns:repeat(2,1fr)}}
</style></head>
<body>
<div class="wrap">
  <header class="hero">
    <div class="hero-left">
      <div class="eyebrow">运营商事业部 · 重点商机管理</div>
      <h1>重点项目<span class="accent">综合分析报告</span></h1>
      <div class="meta">共 ${total} 个重点项目 · ${new Date().toLocaleString('zh-CN')} · 规则引擎</div>
    </div>
    <div class="hero-right">
      <div class="score-val" style="color:${score >= 80 ? 'var(--good)' : score >= 60 ? 'var(--warn)' : 'var(--bad)'}">${score}</div>
      <div class="score-label">整体健康度</div>
    </div>
  </header>

  <div class="kpis">
    <div class="stat-card bg-blue">
      <div class="stat-label">项目总数</div>
      <div class="stat-value" style="color:var(--accent)">${total}</div>
      <div class="stat-sub">个重点项目</div>
    </div>
    <div class="stat-card bg-green">
      <div class="stat-label">总签约金额</div>
      <div class="stat-value" style="color:var(--good)">${totalAmt.toFixed(2)}</div>
      <div class="stat-sub">万元</div>
    </div>
    <div class="stat-card bg-amber">
      <div class="stat-label">总毛利</div>
      <div class="stat-value" style="color:var(--warn)">${totalProfit.toFixed(2)}</div>
      <div class="stat-sub">万元</div>
    </div>
    <div class="stat-card" style="background:#f5f3ff;border-color:#d8b4fe">
      <div class="stat-label">整体毛利率</div>
      <div class="stat-value" style="color:var(--accent2)">${avgRate}%</div>
      <div class="stat-sub">${parseFloat(avgRate) >= 10 ? '正常' : '偏低'}</div>
    </div>
  </div>

  <div class="kpis">
    <div class="stat-card bg-red">
      <div class="stat-label"><span class="tag tag-red">S 级</span> 战略级</div>
      <div class="stat-value" style="color:var(--bad)">${sCount}</div>
      <div class="stat-sub">${total > 0 ? (sCount/total*100).toFixed(0) : 0}%</div>
    </div>
    <div class="stat-card bg-amber">
      <div class="stat-label"><span class="tag tag-orange">A 级</span> 重点</div>
      <div class="stat-value" style="color:var(--warn)">${aCount}</div>
      <div class="stat-sub">${total > 0 ? (aCount/total*100).toFixed(0) : 0}%</div>
    </div>
    <div class="stat-card bg-red" style="${overdue > 0 ? 'background:#fef2f2;border-color:#fecaca' : 'background:#f0fdf4;border-color:#bbf7d0'}">
      <div class="stat-label">⚠ 超 14 天未更新</div>
      <div class="stat-value" style="color:${overdue > 0 ? 'var(--bad)' : 'var(--good)'}">${overdue}</div>
      <div class="stat-sub">${total > 0 ? (overdue/total*100).toFixed(0) : 0}% ${overdue > 0 ? '需关注' : '状态良好'}</div>
    </div>
    <div class="stat-card" style="background:#f5f3ff;border-color:#d8b4fe">
      <div class="stat-label">报告来源</div>
      <div class="stat-value" style="font-size:20px;color:var(--accent2)">规则引擎</div>
      <div class="stat-sub">降级方案</div>
    </div>
  </div>

  <div class="card">
    <div class="card-title">商机清单</div>
    <div class="card-sub">全部重点商机概览（共 ${total} 个）</div>
    <div style="overflow-x:auto">
    <table>
      <thead><tr><th>名称</th><th>级别</th><th class="num-cell">金额(万)</th><th class="num-cell">毛利(万)</th><th>阶段</th><th>区域</th><th class="num-cell">未更新(天)</th></tr></thead>
      <tbody>${opps.map(o => {
        const a = (parseFloat(o.predictedAmount) || 0) / 10000
        const p = (parseFloat(o.profit) || 0) / 10000
        const days = o.updatedAt ? Math.floor((Date.now() - new Date(o.updatedAt)) / 86400000) : 999
        const levelTag = o.level === 'S' ? 'tag-red' : o.level === 'A' ? 'tag-orange' : o.level === 'B' ? 'tag-blue' : 'tag-green'
        const overdueWarn = days > 14 ? 'color:var(--bad);font-weight:600' : ''
        return '<tr><td><b>' + (o.name || '未命名') + '</b></td><td><span class="tag ' + levelTag + '">' + o.level + '</span></td><td class="num-cell">' + a.toFixed(2) + '</td><td class="num-cell">' + p.toFixed(2) + '</td><td>' + (o.stage || '-') + '</td><td>' + (o.region || '-') + '</td><td class="num-cell" style="' + overdueWarn + '">' + days + '</td></tr>'
      }).join('')}</tbody>
    </table>
    </div>
  </div>

  <div class="card">
    <div class="card-title">商机级别分布</div>
    <div class="card-sub">S/A/B/C 各级别占比</div>
    <div style="font-size:12px;color:var(--txt2);margin-bottom:8px;display:flex;justify-content:space-between">
      <span><span class="tag tag-red">S 级</span> ${sCount} 个</span>
      <span><span class="tag tag-orange">A 级</span> ${aCount} 个</span>
      <span><span class="tag tag-blue">B+ 级</span> ${total-sCount-aCount} 个</span>
    </div>
    <div class="bar-container">
      <div class="bar-segment" style="width:${total > 0 ? sCount/total*100 : 0}%;background:var(--bad)"></div>
      <div class="bar-segment" style="width:${total > 0 ? aCount/total*100 : 0}%;background:var(--warn)"></div>
      <div class="bar-segment" style="width:${total > 0 ? (total-sCount-aCount)/total*100 : 0}%;background:var(--accent)"></div>
    </div>
  </div>

  <footer>数据来源：重点商机运营管理平台 · 生成时间：${new Date().toLocaleString('zh-CN')} · 规则引擎</footer>
</div></body></html>`

    return {
      html,
      summary: `共 ${total} 个项目，总金额 ${totalAmt.toFixed(2)} 万，S 级 ${sCount} 个，超期 ${overdue} 个`,
      score,
      opinion: '',
      tokens: 0,
      model: 'rules-v1',
    }
  }

  buildAllPrompt(opps, options = {}) {
    const total = opps.length
    const totalAmt = opps.reduce((s, o) => s + (parseFloat(o.predictedAmount) || 0), 0) / 10000
    const totalProfit = opps.reduce((s, o) => s + (parseFloat(o.profit) || 0), 0) / 10000
    const avgRate = totalAmt > 0 ? ((totalProfit / totalAmt) * 100).toFixed(1) : 0

    // 按级别分组统计
    const levels = ['S', 'A', 'B', 'C']
    const levelStats = levels.map(lev => {
      const items = opps.filter(o => o.level === lev)
      if (items.length === 0) return null
      const amt = items.reduce((s, o) => s + (parseFloat(o.predictedAmount) || 0), 0) / 10000
      const profit = items.reduce((s, o) => s + (parseFloat(o.profit) || 0), 0) / 10000
      return `- ${lev} 级: ${items.length} 个，签约金额 ${amt.toFixed(2)} 万，毛利 ${profit.toFixed(2)} 万`
    }).filter(Boolean).join('\n')

    // 按区域分组统计
    const regions = {}
    opps.forEach(o => {
      const r = o.region || '未指定'
      if (!regions[r]) regions[r] = { count: 0, amt: 0, profit: 0 }
      regions[r].count++
      regions[r].amt += (parseFloat(o.predictedAmount) || 0) / 10000
      regions[r].profit += (parseFloat(o.profit) || 0) / 10000
    })
    const regionStats = Object.entries(regions)
      .map(([r, { count, amt, profit }]) => `- ${r}: ${count} 个，金额 ${amt.toFixed(2)} 万，毛利 ${profit.toFixed(2)} 万`)
      .join('\n')

    // 阶段分布
    const stageStats = opps.reduce((acc, o) => {
      const s = o.stage || '未指定'
      if (!acc[s]) acc[s] = 0
      acc[s]++
      return acc
    }, {})
    const stageStr = Object.entries(stageStats)
      .map(([s, c]) => `- ${s}: ${c} 个`)
      .join('\n')

    // 超期项目
    const overdueItems = opps.filter(o => {
      const days = o.updatedAt ? Math.floor((Date.now() - new Date(o.updatedAt)) / 86400000) : 999
      return days > 14
    })

    // 低毛利项目（毛利率 < 10%，用乘法避免浮点除法精度问题）
    const lowProfitItems = opps.filter(o => {
      const amt = parseFloat(o.predictedAmount) || 0
      const profit = parseFloat(o.profit) || 0
      return amt > 0 && profit * 10 < amt
    })

    // L1L2 统计（如果有）
    const l1Count = opps.filter(o => o.l1l2 === 'L1').length
    const l2Count = opps.filter(o => o.l1l2 === 'L2').length
    const l3Count = opps.filter(o => o.l1l2 === 'L3').length
    const hasL1L2 = l1Count + l2Count + l3Count > 0

    // 商机明细
    const details = opps.map((o, i) => {
      const amt = (parseFloat(o.predictedAmount) || 0) / 10000
      const profit = (parseFloat(o.profit) || 0) / 10000
      const days = o.updatedAt ? Math.floor((Date.now() - new Date(o.updatedAt)) / 86400000) : 999
      return `${i+1}. [${o.level}] ${o.name}
   - 客户: ${o.customerName || '未填'} · 阶段: ${o.stage || '-'} · 区域: ${o.region || '-'} · L1L2: ${o.l1l2 || '-'}
   - 金额: ${amt.toFixed(2)}万 · 毛利: ${profit.toFixed(2)}万 · 更新 ${days} 天前`
    }).join('\n\n')

    return `
# 重点项目综合分析任务
你是一位资深售前专家，请对当前所有重点项目进行整体评估分析，生成综合分析报告。

## 总体概况
- 重点项目总数: ${total}
- 总签约金额: ${totalAmt.toFixed(2)} 万元
- 总毛利: ${totalProfit.toFixed(2)} 万元
- 整体毛利率: ${avgRate}%

## 级别分布
${levelStats}

## 区域分布
${regionStats}

## 阶段分布
${stageStr}

${hasL1L2 ? `## L1/L2 分类分布
- L1（正常推进）: ${l1Count} 个
- L2（需后续跟进）: ${l2Count} 个
- L3（大额项目）: ${l3Count} 个
` : ''}

${overdueItems.length > 0 ? `## ⚠️ 超期关注（>14天未更新）
${overdueItems.map(o => `- ${o.name}（${o.level}级，${o.region || '未知区域'}）`).join('\n')}` : ''}

${lowProfitItems.length > 0 ? `## ⚠️ 低毛利项目（毛利率 < 10%）
${lowProfitItems.map(o => `- ${o.name}（${o.level}级，毛利率 ${((parseFloat(o.profit) || 0) / (parseFloat(o.predictedAmount) || 1) * 100).toFixed(1)}%）`).join('\n')}` : ''}

## 商机明细
${details}

## 报告要求
请按以下维度进行分析，生成一份结构清晰、风格专业的 HTML 报告：

### 1. 全局概览卡片（一行 4 列）
- 项目总数、总金额、总毛利、整体毛利率（按对应颜色标记）

### 2. 多维度分布分析
- **级别分布**：按 S/A/B 级别分析数量和金额占比（S 级红色 #f5222d、A 级橙色 #fa8c16、B 级蓝色 #1890ff）
- **区域分布**：按大区分析商机分布、签约金额和毛利
- **阶段分布**：按客户阶段（1-7）分析商机成熟度

### 3. 重点关注清单
- S 级和 A 级重点项目逐条列示
- 超期未更新项目标记红色警示
- 低毛利项目（毛利率 < 10%）标注
${hasL1L2 ? `- L2（需跟进）项目重点标注` : ''}

### 4. 风险与建议
- 整体组合风险（集中度、超期率、低毛利占比）
- 分区域/分级别的改进建议
- 下一步行动建议

### 5. 售前专家结论性意见
以资深售前身份撰写 150 字以内的整体结论

### 6. HTML 样式要求
- 引入 Tailwind CDN
- 主色 #1a5c9e，成功色 #52c41a，警告色 #fa8c16，危险色 #f5222d
- 卡片式布局（圆角 8px、白色背景、浅阴影）
- 表格带交替行背景色（#fafafa），hover 行变淡蓝
- 级别使用圆角 Tag 标签（参考：S 红底红字、A 橙底橙字、B 蓝底蓝字）
- 超期数据用红色加粗标出
- 使用进度条展示各级别占比
- 控制在 3000 字内，清晰可读

## 输出格式
严格 JSON: { "summary": "80字总结", "score": 0-100, "opinion": "售前专家结论性意见", "html": "完整HTML" }
`.trim()
  }

  buildPrompt(opp, options = {}) {
    const amt = (parseFloat(opp.predictedAmount) || 0) / 10000
    const profit = (parseFloat(opp.profit) || 0) / 10000
    const rate = amt > 0 ? ((profit / amt) * 100).toFixed(1) : 0
    const daysSinceUpdate = opp.updatedAt
      ? Math.floor((Date.now() - new Date(opp.updatedAt)) / 86400000)
      : 999

    const progress = (opp.progressHistory || []).slice(-10)
      .map(p => `- [${p.date || p.createdAt}] ${p.stage || ''}: ${p.content || ''}`)
      .join('\n') || '暂无'

    const comments = (opp.comments || [])
      .map(c => `- [${c.author || c.creatorName || ''}] ${c.content || ''}`)
      .join('\n') || '暂无'

    return `
# 商机分析任务
你是一位资深售前专家，请基于以下商机数据从多维度进行深入分析，生成销售分析报告，并以售前专家的视角给出结论性意见。

## 分析框架（重点项目分析方法论）

请按以下维度对商机进行系统性评估：

### 1. 签约金额与毛利分析
- 评估签约金额的合理性与可靠性（注意剔除异常值：硬件大单金额虚高、毛利极薄的项目）
- 分析毛利率水平，判断盈利质量
- 评估客单价与同类项目的对比

### 2. 阶段与进度分析
- 当前客户阶段（1-7），判断阶段合理性
- 分析进度历史中的关键节点和异常停顿
- 最近更新距今 ${daysSinceUpdate} 天，评估跟进及时性

### 3. 风险多维度评估
- 金额风险：金额过大或过小带来的风险
- 进度风险：长期无进展或阶段跳跃异常
- 客户风险：客户决策链、预算等

## 商机信息
- 名称: ${opp.name}
- 客户: ${opp.customerName || '未填'}
- 级别: ${opp.level} (S/A/B/C)
- 阶段: ${opp.stage}
- 金额: ${amt.toFixed(2)} 万元
- 毛利: ${profit.toFixed(2)} 万元（毛利率 ${rate}%）
- 区域: ${opp.region || '未指定'}
- 销售: ${opp.ownerId}
- 售前: ${opp.presalesOwner || '未指定'}
- 创建: ${opp.createdAt}
- 最近更新: ${opp.updatedAt}（${daysSinceUpdate} 天前）

## 进度历史
${progress}

## 评论
${comments}

## 报告要求
1. 健康度评分（0-100），结合金额、毛利、阶段、跟进频率综合评定
2. 3 条核心风险（每条 50 字内）
3. 3 条推进建议（具体可执行）
4. 下一步行动清单（5 条以内）
5. **售前专家结论性意见**：以资深售前身份撰写 150 字以内的结论，包含对商机整体判断、关键决策建议和风险警示
6. HTML 格式输出，引入 Tailwind CDN
7. 主色 #1a5c9e，结构清晰，控制在 2000 字内

## 输出格式
严格 JSON: { "summary": "...", "score": 0-100, "opinion": "...", "html": "..." }
`.trim()
  }

  parseJSON(str) {
    try {
      const m = str.match(/```(?:json)?\s*([\s\S]+?)\s*```/)
      if (m) return JSON.parse(m[1])
      return JSON.parse(str)
    } catch {
      return { summary: 'AI 返回格式异常', html: str, score: 0, opinion: '' }
    }
  }
}