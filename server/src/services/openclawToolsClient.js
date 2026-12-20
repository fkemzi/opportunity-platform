// OpenClaw 客户端 — 支持 chatCompletions（推荐，含完整 Agent 能力）和 tools/invoke
import fs from 'fs'
import path from 'path'
import os from 'os'

export class OpenClawToolsClient {
  constructor() {
    this.baseURL = ''
    this.token = ''
    this.timeout = 120_000  // 分析可能需要较长时间
    this.workspaceDir = ''
  }

  configure({ url, token, workspaceDir }) {
    this.baseURL = url || ''
    this.token = token || ''
    this.workspaceDir = workspaceDir || path.join(os.homedir(), '.openclaw', 'workspace')
  }

  /**
   * 健康检查
   */
  async healthCheck() {
    if (!this.baseURL) return false
    try {
      const res = await fetch(`${this.baseURL}/health`, {
        signal: AbortSignal.timeout(3000),
      })
      return res.ok
    } catch {
      return false
    }
  }

  /**
   * 生成并上传 Excel 文件到 OpenClaw workspace
   * @param {string} localPath - 本地 Excel 文件路径
   * @param {string} remoteFileName - 远程文件名（可选）
   * @returns {Promise<{workspacePath: string, remoteFileName: string}>}
   */
  async uploadExcel(localPath, remoteFileName) {
    if (!this.workspaceDir) {
      throw new Error('OpenClaw workspaceDir 未配置')
    }

    // 确保 workspace 目录存在
    if (!fs.existsSync(this.workspaceDir)) {
      fs.mkdirSync(this.workspaceDir, { recursive: true })
    }

    const fileName = remoteFileName || path.basename(localPath)
    const destPath = path.join(this.workspaceDir, fileName)
    fs.copyFileSync(localPath, destPath)

    return { workspacePath: destPath, remoteFileName: fileName }
  }

  /**
   * 调用 OpenClaw /tools/invoke 触发分析
   * @param {string} excelPath - Excel 文件在 OpenClaw workspace 中的路径
   * @param {object} options - 额外选项
   * @returns {Promise<{html: string, summary: string, raw: any}>}
   */
  async invokeAnalysis(excelPath, options = {}) {
    if (!this.baseURL) {
      throw new Error('OpenClaw URL 未配置')
    }

    const body = {
      tool: 'read',
      args: {
        path: excelPath,
        ...(options.instruction ? { instruction: options.instruction } : {}),
      },
    }

    const headers = { 'Content-Type': 'application/json' }
    if (this.token) headers['Authorization'] = `Bearer ${this.token}`

    const res = await fetch(`${this.baseURL}/tools/invoke`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(this.timeout),
    })

    if (!res.ok) {
      const errText = await res.text().catch(() => '')
      throw new Error(`OpenClaw tools/invoke 失败 (${res.status}): ${errText}`)
    }

    const data = await res.json()
    return this.parseResult(data, options)
  }

  /**
   * 解析 OpenClaw 返回结果
   */
  parseResult(data, options = {}) {
    // OpenClaw 返回格式可能是多种多样的，做兼容处理
    let html = ''
    let summary = ''

    if (typeof data === 'string') {
      html = data
    } else if (data.result && typeof data.result === 'string') {
      html = data.result
    } else if (data.content && typeof data.content === 'string') {
      html = data.content
    } else if (data.html) {
      html = data.html
    } else if (data.output) {
      html = typeof data.output === 'string' ? data.output : JSON.stringify(data.output)
    } else {
      // 尝试从 JSON 中提取
      const str = JSON.stringify(data)
      // 尝试提取 HTML 内容
      const htmlMatch = str.match(/```html\n?([\s\S]*?)```/)
      if (htmlMatch) {
        html = htmlMatch[1]
      } else {
        html = `<pre>${str}</pre>`
      }
    }

    // 提取纯文本摘要
    summary = html.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim().substring(0, 200)

    return {
      html,
      summary,
      source: 'openclaw-tools',
      raw: data,
    }
  }

  /**
   * 通过 chatCompletions 发送分析指令（推荐，含完整 Agent 能力）
   * @param {string} excelPath - Excel 文件在 workspace 中的路径
   * @param {object} options - 额外选项
   * @returns {Promise<{html: string, summary: string, raw: any}>}
   */
  async chatCompletion(excelPath, options = {}) {
    const instruction = options.instruction || '读取该 Excel 文件，分析重点商机数据并生成一份完整的 L1L2 分析报表。要求输出格式清晰的 HTML 报告，包含数据分析图表和关键洞察。'
    const fileName = path.basename(excelPath)

    const body = {
      model: options.model || 'openclaw',
      messages: [
        {
          role: 'user',
          content: `读取工作区文件 ${excelPath}，${instruction}`,
        },
      ],
    }

    const headers = { 'Content-Type': 'application/json' }
    if (this.token) headers['Authorization'] = `Bearer ${this.token}`

    const res = await fetch(`${this.baseURL}/v1/chat/completions`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(this.timeout),
    })

    if (!res.ok) {
      const errText = await res.text().catch(() => '')
      throw new Error(`OpenClaw chat/completions 失败 (${res.status}): ${errText}`)
    }

    const data = await res.json()
    return this.parseChatResult(data, options)
  }

  /**
   * 解析 chatCompletions 返回结果，提取 HTML 报告
   */
  parseChatResult(data, options = {}) {
    const content = data.choices?.[0]?.message?.content || ''
    let html = ''
    let summary = ''

    // 提取 HTML 代码块
    const htmlMatch = content.match(/```html\n?([\s\S]*?)```/)
    if (htmlMatch) {
      html = htmlMatch[1].trim()
    } else {
      // 尝试提取 <!DOCTYPE 或 <html 开头的内容
      const doctypeMatch = content.match(/(<!DOCTYPE[\s\S]*)/i)
      if (doctypeMatch) {
        html = doctypeMatch[1].trim()
      } else {
        // 没有 HTML，包裹为预格式文本
        html = `<pre style="white-space: pre-wrap; font-family: -apple-system, 'PingFang SC', sans-serif; line-height: 1.8;">${content}</pre>`
      }
    }

    // 提取纯文本摘要
    summary = content.replace(/```[\s\S]*?```/g, '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim().substring(0, 200)

    return {
      html,
      summary,
      source: 'openclaw-chat',
      raw: data,
      usage: data.usage || {},
    }
  }

  /**
   * 完整流程：导出 → 上传 → 分析（推荐 chatCompletions）
   * @param {string} localExcelPath - 本地 Excel 文件路径
   * @param {string} remoteFileName - 远程文件名
   * @param {object} options
   * @returns {Promise<{html: string, summary: string}>}
   */
  async analyze(localExcelPath, remoteFileName, options = {}) {
    // 1. 上传到 workspace
    const { workspacePath } = await this.uploadExcel(localExcelPath, remoteFileName)

    // 2. 优先使用 chatCompletions（含完整 Agent 能力）
    if (options.useChat !== false) {
      return this.chatCompletion(workspacePath, options)
    }

    // 3. 降级：尝试 tools/invoke
    try {
      return await this.invokeAnalysis(workspacePath, options)
    } catch (e) {
      console.warn('[OpenClaw] tools/invoke 失败，降级到 chatCompletions:', e.message)
      return this.chatCompletion(workspacePath, options)
    }
  }
}
