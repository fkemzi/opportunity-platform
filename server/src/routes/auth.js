import express from 'express'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { v4 as uuidv4 } from 'uuid'
import { User } from '../models/index.js'
import { getRedisClient } from '../config/redis.js'
import { authMiddleware } from '../middlewares/auth.js'
import { setAuthCookies, clearAuthCookies } from '../utils/cookieAuth.js'

// 登录限流：5 分钟内最多 10 次失败
const LOGIN_LIMIT_WINDOW_SEC = 5 * 60
const LOGIN_LIMIT_MAX_FAILS = 10

async function checkLoginRateLimit(employeeId, ip) {
  // Redis 不可用时降级放行，避免登录被锁死
  let client = null
  try {
    client = getRedisClient()
  } catch (e) {
    return { allowed: true, remaining: LOGIN_LIMIT_MAX_FAILS }
  }
  if (!client) return { allowed: true, remaining: LOGIN_LIMIT_MAX_FAILS }
  const key = `login:fail:${employeeId || 'unknown'}:${ip || 'unknown'}`
  try {
    const v = await client.incr(key)
    if (v === 1) await client.expire(key, LOGIN_LIMIT_WINDOW_SEC)
    if (v > LOGIN_LIMIT_MAX_FAILS) {
      return { allowed: false, remaining: 0, retryAfter: LOGIN_LIMIT_WINDOW_SEC }
    }
    return { allowed: true, remaining: LOGIN_LIMIT_MAX_FAILS - v }
  } catch (e) {
    return { allowed: true, remaining: LOGIN_LIMIT_MAX_FAILS }
  }
}

async function clearLoginRateLimit(employeeId, ip) {
  let client = null
  try {
    client = getRedisClient()
  } catch (e) {
    return
  }
  if (!client) return
  const key = `login:fail:${employeeId || 'unknown'}:${ip || 'unknown'}`
  try {
    await client.del(key)
  } catch (e) {
    /* ignore */
  }
}

const router = express.Router()

// 注册限流：5 分钟内最多 5 次
const REGISTER_LIMIT_WINDOW_SEC = 5 * 60
const REGISTER_LIMIT_MAX = 5

async function checkRegisterRateLimit(ip) {
  let client = null
  try {
    client = getRedisClient()
  } catch (e) {
    return { allowed: true }
  }
  if (!client) return { allowed: true }
  const key = `register:limit:${ip || 'unknown'}`
  try {
    const v = await client.incr(key)
    if (v === 1) await client.expire(key, REGISTER_LIMIT_WINDOW_SEC)
    if (v > REGISTER_LIMIT_MAX) {
      return { allowed: false, retryAfter: REGISTER_LIMIT_WINDOW_SEC }
    }
    return { allowed: true }
  } catch (e) {
    return { allowed: true }
  }
}

// 用户注册
router.post('/register', async (req, res) => {
  try {
    const { employeeId, password, name, phone, email, department } = req.body
    console.log('Register request:', { employeeId, name, phone, email, department })

    if (!employeeId || !password || !name) {
      return res.status(400).json({ code: 400, message: '工号、密码和姓名不能为空' })
    }

    if (password.length < 6) {
      return res.status(400).json({ code: 400, message: '密码至少需要6位' })
    }

    // 注册限流：每IP 5分钟内最多5次注册
    const registerLimit = await checkRegisterRateLimit(req.ip || req.headers['x-forwarded-for'] || req.connection?.remoteAddress || '')
    if (!registerLimit.allowed) {
      res.set('Retry-After', String(registerLimit.retryAfter || 60))
      return res.status(429).json({
        code: 429,
        message: '注册请求过于频繁，请稍后再试',
      })
    }

    // 检查工号是否已存在
    const existingUser = await User.findOne({ where: { employeeId } })
    console.log('Existing user check:', existingUser)
    if (existingUser) {
      return res.status(400).json({ code: 400, message: '工号已存在' })
    }

    // 加密密码
    const passwordHash = await bcrypt.hash(password, 10)
    console.log('Password hashed')

    // 创建用户
    const user = await User.create({
      id: uuidv4(),
      employeeId,
      passwordHash,
      name,
      phone,
      email,
      department,
      role: 'user',
      status: 1,
    })
    console.log('User created:', user.id)

    // 生成JWT token
    const token = jwt.sign({ userId: user.id, role: user.role, name: user.name }, process.env.JWT_SECRET, {
      expiresIn: process.env.JWT_EXPIRES_IN || '7d',
    })

    // 同时下发 httpOnly cookie（让前端 axios withCredentials 自动带）
    setAuthCookies(res, token)

    res.json({
      code: 0,
      message: '注册成功',
      data: {
        token,
        user: {
          id: user.id,
          employeeId: user.employeeId,
          name: user.name,
          role: user.role,
          status: user.status,
        },
      },
    })
  } catch (error) {
    console.error('Register error:', error)
    res.status(500).json({ code: 500, message: '注册失败: ' + error.message })
  }
})

// 用户登录
router.post('/login', async (req, res) => {
  try {
    const { employeeId, password } = req.body
    const clientIp = req.ip || req.headers['x-forwarded-for'] || req.connection?.remoteAddress || ''

    if (!employeeId || !password) {
      return res.status(400).json({ code: 400, message: '工号和密码不能为空' })
    }

    // 登录限流：先检查是否被锁
    const limit = await checkLoginRateLimit(employeeId, clientIp)
    if (!limit.allowed) {
      res.set('Retry-After', String(limit.retryAfter || LOGIN_LIMIT_WINDOW_SEC))
      return res.status(429).json({
        code: 429,
        message: `登录尝试次数过多，请 ${Math.ceil((limit.retryAfter || LOGIN_LIMIT_WINDOW_SEC) / 60)} 分钟后再试`,
      })
    }

    // 查找用户
    const user = await User.findOne({ where: { employeeId } })
    if (!user) {
      return res.status(401).json({ code: 401, message: '工号或密码错误' })
    }

    // 检查用户状态
    if (user.status !== 1) {
      return res.status(403).json({ code: 403, message: '你的账号已禁用，如需使用请联系管理员' })
    }

    // 验证密码
    const isValidPassword = await bcrypt.compare(password, user.passwordHash)
    if (!isValidPassword) {
      return res.status(401).json({ code: 401, message: '工号或密码错误' })
    }

    // 登录成功：清空失败计数
    await clearLoginRateLimit(employeeId, clientIp)

    // 更新最后登录时间
    await user.update({ lastLoginAt: new Date() })

    // 生成JWT token
    const token = jwt.sign({ userId: user.id, role: user.role, name: user.name }, process.env.JWT_SECRET, {
      expiresIn: process.env.JWT_EXPIRES_IN || '7d',
    })

    // 同时下发 httpOnly cookie（让前端 axios withCredentials 自动带）
    setAuthCookies(res, token)

    res.json({
      code: 0,
      message: '登录成功',
      data: {
        token,
        user: {
          id: user.id,
          employeeId: user.employeeId,
          name: user.name,
          avatar: user.avatar,
          phone: user.phone,
          email: user.email,
          department: user.department,
          role: user.role,
          status: user.status,
        },
      },
    })
  } catch (error) {
    console.error('Login error:', error)
    res.status(500).json({ code: 500, message: '登录失败' })
  }
})

// 登出
router.post('/logout', (req, res) => {
  clearAuthCookies(res)
  res.json({ code: 0, message: '登出成功' })
})

// 获取当前用户信息
router.get('/me', authMiddleware, async (req, res) => {
  try {
    const user = await User.findByPk(req.user.userId)

    if (!user) {
      return res.status(404).json({ code: 404, message: '用户不存在' })
    }

    res.json({
      code: 0,
      message: 'success',
      data: {
        id: user.id,
        employeeId: user.employeeId,
        name: user.name,
        avatar: user.avatar,
        phone: user.phone,
        email: user.email,
        department: user.department,
        role: user.role,
        status: user.status,
      },
    })
  } catch (error) {
    console.error('Get me error:', error)
    res.status(500).json({ code: 500, message: '获取用户信息失败' })
  }
})

export default router
