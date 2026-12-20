import jwt from 'jsonwebtoken'
import { User } from '../models/index.js'
import { extractToken } from '../utils/cookieAuth.js'

// 认证中间件（双轨：Cookie + Authorization header）
export async function authMiddleware(req, res, next) {
  const token = extractToken(req)

  if (!token) {
    return res.status(401).json({ code: 401, message: '未登录' })
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET)
    req.user = { userId: decoded.userId, role: decoded.role, name: decoded.name, userName: decoded.name }

    // 检查用户是否被禁用
    const user = await User.findByPk(decoded.userId, { attributes: ['status'] })
    if (!user || user.status !== 1) {
      return res.status(403).json({ code: 403, message: '账号已禁用，如需使用请联系管理员' })
    }

    next()
  } catch (error) {
    return res.status(401).json({ code: 401, message: 'token无效' })
  }
}

// 管理员中间件
export function adminMiddleware(req, res, next) {
  if (req.user?.role !== 'admin') {
    return res.status(403).json({ code: 403, message: '需要管理员权限' })
  }
  next()
}

// 编辑权限中间件：普通用户（role='user'）无权进行写操作
// 适用于重点商机跟进、异常数据清洗等模块
export function requireEditPermission(req, res, next) {
  if (req.user?.role === 'user') {
    return res.status(403).json({ code: 403, message: '当前账号为普通用户，仅有读取和搜索权限，如需编辑请联系管理员' })
  }
  next()
}
