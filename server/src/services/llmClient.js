// 云端 LLM 客户端（DeepSeek / 智谱 / 通义）
// 当 OpenClaw 不可用时的降级方案
export class LLMClient {
  constructor() {
    this.provider = process.env.LLM_PROVIDER || 'deepseek'
    this.timeout = parseInt(process.env.LLM_TIMEOUT_MS || '60000')
  }

  isConfigured() {
    const key = this.getApiKey()
    return Boolean(key && key.length > 10)
  }

  getApiKey() {
    const keys = {
      deepseek: process.env.DEEPSEEK_API_KEY,
      zhipu: process.env.ZHIPU_API_KEY,
      tongyi: process.env.TONGYI_API_KEY,
    }
    return keys[this.provider]
  }

  getConfig() {
    const configs = {
      deepseek: {
        url: 'https://api.deepseek.com/v1/chat/completions',
        model: 'deepseek-chat',
      },
      zhipu: {
        url: 'https://open.bigmodel.cn/api/paas/v4/chat/completions',
        model: 'glm-4-flash',
      },
      tongyi: {
        url: 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions',
        model: 'qwen-plus',
      },
    }
    return configs[this.provider] || configs.deepseek
  }

  // 用传入的动态配置（数据库读取）调用
  async chatWithConfig(cfg, messages, options = {}) {
    const urls = {
      deepseek: 'https://api.deepseek.com/v1/chat/completions',
      zhipu: 'https://open.bigmodel.cn/api/paas/v4/chat/completions',
      tongyi: 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions',
    }
    const models = {
      deepseek: 'deepseek-chat',
      zhipu: 'glm-4-flash',
      tongyi: 'qwen-plus',
    }
    const provider = cfg.provider || 'deepseek'
    const url = urls[provider]
    const model = cfg.model || models[provider]
    if (!cfg.apiKey) throw new Error(`${provider} API Key 未配置`)

    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${cfg.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        messages,
        temperature: options.temperature ?? 0.5,
        max_tokens: options.maxTokens ?? 3500,
        stream: false,
      }),
      signal: AbortSignal.timeout(cfg.timeout || 60000),
    })
    if (!res.ok) {
      const err = await res.text()
      throw new Error(`LLM(${provider}) ${res.status}: ${err}`)
    }
    return res.json()
  }

  async chat(messages, options = {}) {
    const { url, model } = this.getConfig()
    const key = this.getApiKey()
    if (!key) throw new Error(`${this.provider} API Key 未配置`)

    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${key}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        messages,
        temperature: options.temperature ?? 0.5,
        max_tokens: options.maxTokens ?? 3500,
        stream: false,
      }),
      signal: AbortSignal.timeout(this.timeout),
    })

    if (!res.ok) {
      const err = await res.text()
      throw new Error(`LLM(${this.provider}) ${res.status}: ${err}`)
    }
    return res.json()
  }
}
