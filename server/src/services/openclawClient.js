// OpenClaw 本地 AI 网关客户端（OpenAI 兼容协议）
// 当 OPENCLAW_URL 配置且可达时优先使用，数据不出内网
export class OpenClawClient {
  constructor() {
    this.baseURL = process.env.OPENCLAW_URL || 'http://localhost:18789'
    this.token = process.env.OPENCLAW_TOKEN || ''
    this.timeout = parseInt(process.env.OPENCLAW_TIMEOUT_MS || '90000')
    this.defaultModel = process.env.OPENCLAW_MODEL || 'qwen2.5:14b'
  }

  async healthCheck() {
    try {
      const res = await fetch(`${this.baseURL}/health`, {
        signal: AbortSignal.timeout(3000),
      })
      return res.ok
    } catch {
      return false
    }
  }

  async listModels() {
    try {
      const res = await fetch(`${this.baseURL}/v1/models`, { headers: this.getHeaders() })
      if (!res.ok) return null
      return res.json()
    } catch {
      return null
    }
  }

  getHeaders() {
    const h = { 'Content-Type': 'application/json' }
    if (this.token) h['Authorization'] = `Bearer ${this.token}`
    return h
  }

  async chat(messages, options = {}) {
    const url = `${this.baseURL}/v1/chat/completions`
    const res = await fetch(url, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify({
        model: options.model || this.defaultModel,
        messages,
        temperature: options.temperature ?? 0.5,
        max_tokens: options.maxTokens ?? 3500,
        stream: false,
      }),
      signal: AbortSignal.timeout(this.timeout),
    })
    if (!res.ok) {
      const err = await res.text()
      throw new Error(`OpenClaw ${res.status}: ${err}`)
    }
    return res.json()
  }
}
