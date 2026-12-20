// 双轨制鉴权：优先 Cookie（httpOnly） > Authorization Bearer header
// + 双重提交 CSRF：非 GET 必须带 X-XSRF-TOKEN 且与 cookie 中 XSRF-TOKEN 一致
import crypto from 'node:crypto'

const TOKEN_COOKIE = 'opm_token' // httpOnly，前端 JS 拿不到
const CSRF_COOKIE = 'opm_csrf' // 非 httpOnly，前端 JS 能读
const TOKEN_MAX_AGE_SEC = 7 * 24 * 60 * 60 // 7 天

// 是否启用 cookie 鉴权（true 时登录会下发 Set-Cookie）
export const COOKIE_AUTH_ENABLED = process.env.COOKIE_AUTH !== 'false'

// HTTPS 部署（含生产环境或显式配置 COOKIE_SECURE=true）时 Cookie 仅通过 HTTPS 传输
const COOKIE_SECURE = process.env.COOKIE_SECURE === 'true' || process.env.NODE_ENV === 'production'

export function setAuthCookies(res, token) {
  if (!COOKIE_AUTH_ENABLED) return
  // httpOnly + SameSite=Lax（dev/prod 同源都能带）+ Secure 仅 prod/显式开启
  res.cookie(TOKEN_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: COOKIE_SECURE,
    maxAge: TOKEN_MAX_AGE_SEC * 1000,
    path: '/',
  })
  // CSRF token：非 httpOnly，让前端 JS 能读
  const csrf = crypto.randomBytes(24).toString('hex')
  res.cookie(CSRF_COOKIE, csrf, {
    httpOnly: false,
    sameSite: 'lax',
    secure: COOKIE_SECURE,
    maxAge: TOKEN_MAX_AGE_SEC * 1000,
    path: '/',
  })
}

export function clearAuthCookies(res) {
  res.clearCookie(TOKEN_COOKIE, { path: '/' })
  res.clearCookie(CSRF_COOKIE, { path: '/' })
}

/**
 * 从请求中提取 token（双轨）
 * 1) Cookie opm_token（httpOnly，前端 axios withCredentials 自动带）
 * 2) Authorization: Bearer ...（兼容老前端）
 */
export function extractToken(req) {
  if (req.cookies?.[TOKEN_COOKIE]) return req.cookies[TOKEN_COOKIE]
  const h = req.headers.authorization
  if (h && h.startsWith('Bearer ')) return h.slice(7)
  return null
}

/**
 * CSRF 校验：非 GET/HEAD/OPTIONS 请求必须带 X-XSRF-TOKEN，且与 cookie 中值一致
 */
export function csrfMiddleware(req, res, next) {
  const method = req.method.toUpperCase()
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return next()

  // 登录接口自身豁免（首次登录时还没有 csrf cookie）
  if (req.path === '/login' || req.path.endsWith('/login')) return next()

  // 如果没有 CSRF cookie，说明是旧版 Bearer token 请求，跳过 CSRF 校验
  const cookieToken = req.cookies?.[CSRF_COOKIE]
  if (!cookieToken) return next()

  // 有 CSRF cookie 时，必须带 X-XSRF-TOKEN header 且值与 cookie 一致（双重提交）
  const headerToken = req.headers['x-xsrf-token']
  if (!headerToken || cookieToken !== headerToken) {
    return res.status(403).json({
      code: 403,
      message: 'CSRF 校验失败，请刷新页面后重试',
    })
  }
  return next()
}
