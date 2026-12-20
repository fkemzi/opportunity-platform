// AI 设置路由（数据库配置 + 测试连通性）
import express from 'express'
import { getPublicSettings, setAISetting, setAISettingsBatch } from '../services/aiSettings.js'
import { LLMClient } from '../services/llmClient.js'
import { OpenClawClient } from '../services/openclawClient.js'
import { authMiddleware } from '../middlewares/auth.js'

const router = express.Router()

// GET /api/ai-settings - 获取脱敏后的配置
router.get('/', authMiddleware, async (req, res) => {
  try {
    const list = await getPublicSettings()
    res.json({ code: 0, data: list })
  } catch (error) {
    res.status(500).json({ code: 500, message: '获取配置失败' })
  }
})

// PUT /api/ai-settings - 批量更新（管理员）
router.put('/', authMiddleware, async (req, res) => {
  if (req.user?.role !== 'admin') {
    return res.status(403).json({ code: 403, message: '仅管理员可修改' })
  }
  try {
    const { items } = req.body
    if (!Array.isArray(items)) return res.status(400).json({ code: 400, message: 'items 必须为数组' })
    await setAISettingsBatch(items, req.user.name || req.user.userId)
    res.json({ code: 0, message: '保存成功' })
  } catch (error) {
    res.status(500).json({ code: 500, message: '保存失败' })
  }
})

// POST /api/ai-settings/test - 测试连通性（不保存）
router.post('/test', authMiddleware, async (req, res) => {
  const { provider, apiKey, model, openclawUrl, openclawToken } = req.body
  const result = { openclaw: null, cloud: null }

  // 测试 OpenClaw
  if (openclawUrl) {
    const oc = new OpenClawClient()
    oc.baseURL = openclawUrl
    if (openclawToken) oc.token = openclawToken
    try {
      const ok = await oc.healthCheck()
      result.openclaw = ok ? 'ok' : 'unreachable'
    } catch (e) {
      result.openclaw = `error: ${e.message}`
    }
  }

  // 测试云端 LLM
  if (apiKey && provider) {
    const lc = new LLMClient()
    try {
      const cfg = { provider, apiKey, model: model || undefined, timeout: 30000 }
      await lc.chatWithConfig(cfg, [{ role: 'user', content: '回 OK' }], { maxTokens: 20 })
      result.cloud = 'ok'
    } catch (e) {
      result.cloud = `error: ${e.message}`
    }
  }

  res.json({ code: 0, data: result })
})

export default router