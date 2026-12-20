import { createClient } from 'redis'
import dotenv from 'dotenv'

dotenv.config()

let redisClient = null

export async function connectRedis() {
  if (redisClient) return redisClient

  redisClient = createClient({
    socket: {
      host: process.env.REDIS_HOST || 'localhost',
      port: parseInt(process.env.REDIS_PORT || '6379'),
      connectTimeout: 5000,
    },
    password: process.env.REDIS_PASSWORD || undefined,
  })

  try {
    await Promise.race([
      redisClient.connect(),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Redis connection timeout')), 3000)),
    ])

    redisClient.on('error', err => console.warn('Redis runtime error:', err.message))
    return redisClient
  } catch (error) {
    redisClient = null
    throw error
  }
}

export function getRedisClient() {
  if (!redisClient) {
    throw new Error('Redis client not initialized')
  }
  return redisClient
}

// Token缓存
export async function cacheToken(key, token, expiresIn = 7200) {
  const client = getRedisClient()
  await client.setEx(key, expiresIn, token)
}

export async function getCachedToken(key) {
  const client = getRedisClient()
  return client.get(key)
}

// 通用缓存
export async function cacheData(key, data, expiresIn = 3600) {
  const client = getRedisClient()
  await client.setEx(key, expiresIn, JSON.stringify(data))
}

export async function getCachedData(key) {
  const client = getRedisClient()
  const data = await client.get(key)
  return data ? JSON.parse(data) : null
}

export async function deleteCache(key) {
  if (!redisClient) {
    console.warn('Redis not connected, skip deleteCache')
    return
  }
  try {
    await redisClient.del(key)
  } catch (error) {
    console.warn('Redis deleteCache error:', error.message)
  }
}
