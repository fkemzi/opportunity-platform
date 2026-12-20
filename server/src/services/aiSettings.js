// AI 配置服务：所有 Key/Provider 等从数据库读取，支持热更新
import { AISetting } from '../models/index.js'

const cache = new Map()
let lastLoaded = 0
const CACHE_TTL = 30_000  // 30 秒缓存，避免每次请求都查 DB

export async function loadAISettings(force = false) {
  const now = Date.now()
  if (!force && now - lastLoaded < CACHE_TTL && cache.size > 0) {
    return Object.fromEntries(cache)
  }

  const rows = await AISetting.findAll()
  cache.clear()
  rows.forEach(r => cache.set(r.settingKey, r.settingValue))
  lastLoaded = now
  return Object.fromEntries(cache)
}

export async function getAISetting(key, defaultValue = '') {
  const settings = await loadAISettings()
  return settings[key] ?? defaultValue
}

export async function setAISetting(key, value, updatedBy = '') {
  await AISetting.upsert({ settingKey: key, settingValue: value, updatedBy })
  cache.delete(key)
  lastLoaded = 0  // 清缓存
}

export async function setAISettingsBatch(items, updatedBy = '') {
  for (const item of items) {
    await AISetting.upsert({
      settingKey: item.key,
      settingValue: item.value,
      updatedBy,
    })
  }
  cache.clear()
  lastLoaded = 0
}

// 获取脱敏后的配置（用于前端展示）
export async function getPublicSettings() {
  const rows = await AISetting.findAll({ order: [['id', 'ASC']] })
  return rows.map(r => ({
    key: r.settingKey,
    value: r.isSecret ? maskKey(r.settingValue) : r.settingValue,
    rawValue: r.isSecret ? '' : r.settingValue,  // 密钥不回传明文
    isSecret: !!r.isSecret,
    description: r.description,
    updatedAt: r.updatedAt,
  }))
}

function maskKey(v) {
  if (!v) return ''
  if (v.length <= 8) return '****'
  return v.slice(0, 4) + '****' + v.slice(-4)
}