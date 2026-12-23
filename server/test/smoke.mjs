#!/usr/bin/env node
/**
 * 端到端冒烟测试（零依赖，纯 Node fetch）
 *
 * 用法：
 *   ADMIN_PASSWORD=你的管理员密码 node smoke.mjs
 *   BASE_URL=http://localhost:3001 ADMIN_PASSWORD=... node smoke.mjs
 *
 * 测试覆盖：
 *   - 健康检查
 *   - 登录（成功 + 失败；Redis 可用且有 redis-cli 时含限流）
 *   - /me 带/不带 token
 *   - 商机 CRUD（创建/读/改/进展/关/恢复/删）
 *   - 销售品 CRUD
 *   - 待办 CRUD
 *   - 看板概览与商机统计接口
 *   - 升级日志
 *   - 路由冲突防护（非 UUID）
 */
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'

const HAS_REDIS_CLI = spawnSync('redis-cli', ['--version'], { stdio: 'ignore' }).status === 0

const BASE = process.env.BASE_URL || 'http://localhost:3001'
const ADMIN = { employeeId: process.env.ADMIN_EMPLOYEE_ID || 'admin', password: process.env.ADMIN_PASSWORD || '' }
if (!ADMIN.password) {
  console.error('请先设置环境变量 ADMIN_PASSWORD（管理员账号密码）后再运行冒烟测试')
  process.exit(1)
}

// 清理 Redis 限流 key，避免测试间累积触发限流（无 redis-cli 时静默跳过）
async function clearLoginLimit() {
  if (!HAS_REDIS_CLI) return
  await new Promise((resolve) => {
    const proc = spawn('redis-cli', ['-p', '6379', '--scan', '--pattern', 'login:fail:*'])
    let keys = ''
    proc.on('error', () => resolve())
    proc.stdout.on('data', (d) => (keys += d.toString()))
    proc.on('close', () => {
      const arr = keys.split('\n').filter(Boolean)
      if (arr.length === 0) return resolve()
      const del = spawn('redis-cli', ['-p', '6379', 'DEL', ...arr])
      del.on('error', () => resolve())
      del.on('close', resolve)
    })
  })
}

let pass = 0
let fail = 0
let skip = 0

// 存储从登录 response 中提取的 CSRF token
let _csrfToken = ''

function log(ok, name, detail) {
  if (ok) {
    pass++
    console.log(`  \u2713 ${name}`)
  } else {
    fail++
    console.log(`  \u2717 ${name}: ${detail}`)
  }
}

async function http(method, path, { token, body } = {}) {
  const headers = { 'Content-Type': 'application/json' }
  if (token) headers.Authorization = `Bearer ${token}`
  // 非 GET 请求带 CSRF token（如果已登录获取到）
  if (_csrfToken && method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS') {
    headers['X-XSRF-TOKEN'] = _csrfToken
  }
  const res = await fetch(BASE + path, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  })
  let json = null
  try {
    json = await res.json()
  } catch {
    // 可能是 xlsx / html
  }
  return { status: res.status, body: json, raw: res }
}

async function expect(cond, name, detail = '') {
  log(!!cond, name, detail)
}

async function group(name, fn) {
  console.log(`\n# ${name}`)
  await fn()
}

const tests = async () => {
  let token = ''
  let adminUserId = ''
  let oppId = ''
  let todoId = ''
  let productId = ''

  await group('Health', async () => {
    const r = await http('GET', '/api/health')
    await expect(r.status === 200 && r.body?.status === 'ok', 'GET /api/health -> 200 ok')
  })

  await group('Auth', async () => {
    const r = await http('POST', '/api/auth/login', { body: ADMIN })
    await expect(r.status === 200, 'login admin -> 200', `status=${r.status}`)
    token = r.body?.data?.token
    await expect(typeof token === 'string' && token.length > 50, 'token returned')

    // 从 Set-Cookie 中提取 CSRF token（双重提交 CSRF 保护）
    const setCookies = r.raw.headers.getSetCookie()
    const csrfCookie = setCookies.find(c => c.startsWith('opm_csrf='))
    if (csrfCookie) {
      _csrfToken = csrfCookie.split(';')[0].split('=')[1]
    }

    const r2 = await http('POST', '/api/auth/login', { body: { employeeId: ADMIN.employeeId, password: 'WRONG' } })
    await expect(r2.status === 401, 'wrong password -> 401', `status=${r2.status}`)

    const r3 = await http('GET', '/api/auth/me')
    await expect(r3.status === 401, '/me without token -> 401')

    const r4 = await http('GET', '/api/auth/me', { token })
    await expect(r4.status === 200 && r4.body?.data?.id, '/me with token -> 200')
    adminUserId = r4.body?.data?.id || ''
  })

  await group('Rate limit', async () => {
    if (!HAS_REDIS_CLI) {
      skip++
      console.log('  - 跳过：未找到 redis-cli（服务端在 Redis 不可用时按设计降级放行登录限流）')
      return
    }
    // 限流测试：连续失败 12 次，第 11 次起 429
    await clearLoginLimit()
    let saw429 = false
    for (let i = 0; i < 12; i++) {
      const r = await http('POST', '/api/auth/login', { body: { employeeId: ADMIN.employeeId, password: 'WRONG' } })
      if (r.status === 429) {
        saw429 = true
        break
      }
    }
    await expect(saw429, '11th wrong attempt -> 429')
    // 测试后清掉，避免后续被锁
    await clearLoginLimit()
  })

  await group('Opportunity CRUD', async () => {
    // 创建
    const c = await http('POST', '/api/opportunities', {
      token,
      body: {
        name: 'smoke-测试商机',
        customerName: 'smoke客户',
        predictedAmount: 100,
        profit: 20,
        products: 'smoke销售品',
        stage: '1-发现商机',
        level: '公司级',
        region: '华东',
        ownerId: adminUserId,
        presalesOwner: '测试售前',
        contractPath: '直签',
        requirementScenario: 'smoke需求',
      },
    })
    await expect(c.status === 200 && c.body?.data?.id, 'POST /opportunities -> 200', `status=${c.status} msg=${c.body?.message}`)
    oppId = c.body?.data?.id || ''

    // 列表
    const l = await http('GET', `/api/opportunities?page=1&pageSize=5`, { token })
    await expect(l.status === 200, 'GET /opportunities -> 200')

    // 详情
    const d = await http('GET', `/api/opportunities/${oppId}/detail`, { token })
    await expect(d.status === 200 && d.body?.data?.opportunity?.name === 'smoke-测试商机', 'GET /opportunities/:id/detail -> 200')

    // 更新 level
    const u = await http('PUT', `/api/opportunities/${oppId}`, { token, body: { level: '事业部级' } })
    await expect(u.status === 200, 'PUT /opportunities/:id -> 200')

    // 进展
    const p = await http('PUT', `/api/opportunities/${oppId}/progress`, {
      token,
      body: { currentProgress: '进展中', nextPlan: '下一步', risks: '' },
    })
    await expect(p.status === 200, 'PUT /opportunities/:id/progress -> 200')

    // 关闭
    const cl = await http('PUT', `/api/opportunities/${oppId}/close`, {
      token,
      body: { closeReason: 'smoke 关闭原因' },
    })
    await expect(cl.status === 200, 'PUT /opportunities/:id/close -> 200')

    // 回收站列表
    const rb = await http('GET', `/api/opportunities/recycle-bin/list?page=1&pageSize=5`, { token })
    await expect(rb.status === 200, 'GET /opportunities/recycle-bin/list -> 200')

    // 恢复
    const rs = await http('POST', `/api/opportunities/${oppId}/restore`, { token })
    await expect(rs.status === 200, 'POST /opportunities/:id/restore -> 200')

    // 删除
    const del = await http('DELETE', `/api/opportunities/${oppId}`, { token })
    await expect(del.status === 200, 'DELETE /opportunities/:id -> 200')

    // 永久删除，避免在回收站/商机表残留 smoke 数据
    const perm = await http('DELETE', `/api/opportunities/${oppId}/permanent`, { token })
    await expect(perm.status === 200, 'DELETE /opportunities/:id/permanent -> 200', `status=${perm.status}`)
  })

  await group('UUID route guard', async () => {
    const r1 = await http('GET', '/api/opportunities/not-uuid', { token })
    await expect(r1.status === 404 && r1.status !== 500, 'GET /opportunities/not-uuid -> 404 (no DB query)')

    const r2 = await http('PUT', '/api/opportunities/not-uuid', { token, body: {} })
    await expect(r2.status === 404, 'PUT /opportunities/not-uuid -> 404')

    const r3 = await http('DELETE', '/api/opportunities/not-uuid', { token })
    await expect(r3.status === 404, 'DELETE /opportunities/not-uuid -> 404')
  })

  await group('Promotion logs', async () => {
    const r = await http('GET', '/api/promotion-logs?page=1&pageSize=3', { token })
    await expect(r.status === 200, 'GET /promotion-logs -> 200')

    const r2 = await http('GET', '/api/opportunities/normal/promotion-logs?page=1&pageSize=3', { token })
    await expect(r2.status === 200, 'GET /opportunities/normal/promotion-logs -> 200')

    const r3 = await http('GET', '/api/opportunities/normal/promotion-stats', { token })
    await expect(r3.status === 200, 'GET /opportunities/normal/promotion-stats -> 200')
  })

  await group('Statistics', async () => {
    const r1 = await http('GET', '/api/dashboard/overview', { token })
    await expect(r1.status === 200, 'GET /dashboard/overview -> 200', `status=${r1.status}`)

    const r2 = await http('GET', '/api/opportunities/statistics', { token })
    await expect(r2.status === 200, 'GET /opportunities/statistics -> 200 (dayjs plugin)', `status=${r2.status}`)

    const r3 = await http('GET', '/api/opportunities/statistics/insights', { token })
    await expect(r3.status === 200, 'GET /opportunities/statistics/insights -> 200', `status=${r3.status}`)
  })

  await group('Product CRUD', async () => {
    const c = await http('POST', '/api/products', {
      token,
      body: {
        name: 'smoke-销售品',
        sku: `SMOKE-${Date.now()}`,
        category: '云平台',
        spec: 'v1',
        unit: '套',
        price: 100,
        cost: 60,
        profitRate: 40,
        isMain: 1,
      },
    })
    await expect(c.status === 200, 'POST /products -> 200')
    productId = c.body?.data?.id || ''
    const u = await http('PUT', `/api/products/${productId}`, { token, body: { name: 'smoke-销售品-改' } })
    await expect(u.status === 200, 'PUT /products/:id -> 200')

    // 关键字筛选（走 Op.or 分支；此前误用 require() 导致 ESM 下 500）
    const k = await http('GET', '/api/products?keyword=smoke', { token })
    await expect(k.status === 200, 'GET /products?keyword=... -> 200', `status=${k.status}`)
    const kRows = k.body?.data?.list || k.body?.data?.rows || []
    await expect(kRows.length > 0, 'GET /products?keyword=... 命中记录', `rows=${kRows.length}`)

    const del = await http('DELETE', `/api/products/${productId}`, { token })
    await expect(del.status === 200, 'DELETE /products/:id -> 200')
  })

  await group('Todo CRUD', async () => {
    const c = await http('POST', '/api/todos', {
      token,
      body: {
        content: 'smoke 待办',
        assigneeId: '管理员',
        priority: 'high',
        dueDate: '2026-12-31',
      },
    })
    await expect(c.status === 200, 'POST /todos -> 200')
    todoId = c.body?.data?.id || ''
    const u = await http('PUT', `/api/todos/${todoId}`, { token, body: { content: 'smoke 待办-改' } })
    await expect(u.status === 200, 'PUT /todos/:id -> 200')

    const stats = await http('GET', '/api/todos/statistics', { token })
    await expect(stats.status === 200, 'GET /todos/statistics -> 200')

    const del = await http('DELETE', `/api/todos/${todoId}`, { token })
    await expect(del.status === 200, 'DELETE /todos/:id -> 200')
  })

  await group('Risk', async () => {
    const r1 = await http('GET', '/api/risk/active?page=1&pageSize=3', { token })
    await expect(r1.status === 200, 'GET /risk/active -> 200')

    const r2 = await http('POST', '/api/risk/scan', { token, body: {} })
    await expect(r2.status === 200, 'POST /risk/scan -> 200')

    const r3 = await http('GET', '/api/rules/risk-rules', { token })
    await expect(r3.status === 200, 'GET /rules/risk-rules -> 200')

    // 清理本次扫描新增的风险待办，避免污染演示数据
    const createdIds = (r2.body?.data?.details || []).filter((d) => d.isNew && d.todoId).map((d) => d.todoId)
    let cleaned = 0
    for (const tid of createdIds) {
      const d = await http('DELETE', `/api/todos/${tid}`, { token })
      if (d.status === 200) cleaned++
    }
    if (createdIds.length > 0) {
      await expect(cleaned === createdIds.length, `清理本次扫描新增的风险待办 (${cleaned}/${createdIds.length})`)
    }
  })

  await group('Search & Export', async () => {
    const authz = { headers: { Authorization: `Bearer ${token}` } }

    const s = await http('GET', `/api/search?q=${encodeURIComponent('平台')}`, { token })
    await expect(s.status === 200, 'GET /search -> 200', `status=${s.status}`)
    const items = [
      ...(s.body?.data?.opportunities || []),
      ...(s.body?.data?.reviews || []),
      ...(s.body?.data?.batches || []),
    ]
    const allowedRoutes = ['/opportunities', '/review', '/review?tab=batches']
    const badRoutes = items.map((it) => it._route).filter((r) => !allowedRoutes.includes(r))
    await expect(badRoutes.length === 0, 'search _route values match SPA routes', `bad=${JSON.stringify(badRoutes)}`)

    // 同步导出：level 不存在的筛选结果应只有表头，文件明显小于全量导出
    const all = await fetch(`${BASE}/api/opportunities/export`, authz)
    const filtered = await fetch(`${BASE}/api/opportunities/export?level=__no_such_level__`, authz)
    const allBuf = Buffer.from(await all.arrayBuffer())
    const filteredBuf = Buffer.from(await filtered.arrayBuffer())
    await expect(
      all.status === 200 && (all.headers.get('content-type') || '').includes('spreadsheetml'),
      'GET /opportunities/export -> 200 xlsx',
      `status=${all.status}`
    )
    await expect(
      filtered.status === 200 && filteredBuf.length < allBuf.length,
      'export applies level filter',
      `all=${allBuf.length} filtered=${filteredBuf.length}`
    )

    // 后台导出任务：创建 -> 轮询完成 -> 下载 xlsx
    const created = await http('POST', '/api/exports', { token, body: { level: 'A' } })
    const exportId = created.body?.data?.id
    await expect(created.status === 200 && !!exportId, 'POST /exports -> 200', `status=${created.status}`)
    let task = null
    for (let i = 0; i < 40; i++) {
      const st = await http('GET', `/api/exports/${exportId}`, { token })
      task = st.body?.data
      if (task && (task.status === 'completed' || task.status === 'failed')) break
      await new Promise((r) => setTimeout(r, 150))
    }
    await expect(
      task?.status === 'completed' && task?.exportedCount === task?.totalCount,
      'export task completes with real rows',
      `status=${task?.status} err=${task?.errorMessage} total=${task?.totalCount} exported=${task?.exportedCount}`
    )
    const dl = await fetch(`${BASE}/api/exports/${exportId}/download`, authz)
    const dlBuf = Buffer.from(await dl.arrayBuffer())
    await expect(
      dl.status === 200 && dlBuf.length > 0 && dlBuf[0] === 0x50 && dlBuf[1] === 0x4b,
      'GET /exports/:id/download -> 200 xlsx',
      `status=${dl.status} bytes=${dlBuf.length}`
    )
  })

  console.log(`\n--- pass=${pass} fail=${fail} skip=${skip} ---`)
  process.exit(fail === 0 ? 0 : 1)
}

tests().catch((e) => {
  console.error('Test runner crashed:', e)
  process.exit(2)
})