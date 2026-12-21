import express from 'express'
import cors from 'cors'
import cookieParser from 'cookie-parser'
import path from 'path'
import { fileURLToPath } from 'url'
import dotenv from 'dotenv'

import { connectDB } from './config/database.js'
import { connectRedis } from './config/redis.js'

import authRoutes from './routes/auth.js'
import opportunityRoutes from './routes/opportunity.js'
import normalOpportunityRoutes from './routes/normalOpportunity.js'
import customFieldRoutes from './routes/customField.js'
import commentRoutes from './routes/comment.js'
import exportRoutes from './routes/export.js'
import reviewRoutes from './routes/review.js'
import userRoutes from './routes/user.js'
import operationLogRoutes from './routes/operationLog.js'
import productRoutes from './routes/product.js'
import todoRoutes from './routes/todo.js'
import weeklyReportRoutes from './routes/weeklyReport.js'
import rulesRoutes from './routes/rules.js'
import promotionLogRoutes from './routes/promotionLog.js'
import riskRoutes from './routes/risk.js'
import keyTodoRoutes from './routes/keyTodo.js'
import keyArchiveRoutes from './routes/keyArchive.js'
import importRoutes from './routes/import.js'
import dashboardRoutes from './routes/dashboard.js'
import aiReportsRoutes from './routes/aiReports.js'
import aiSettingsRoutes from './routes/aiSettings.js'
import backupRoutes from './routes/backup.js'
import resourcePoolReportRoutes from './routes/resourcePoolReport.js'
import reviewOpportunityRoutes from './routes/reviewOpportunity.js'
import importBatchRoutes from './routes/importBatches.js'
import searchRoutes from './routes/search.js'

import { errorHandler } from './middlewares/errorHandler.js'
import { authMiddleware } from './middlewares/auth.js'
import { csrfMiddleware } from './utils/cookieAuth.js'
import { startCronJobs } from './jobs/index.js'

dotenv.config()

const app = express()
const PORT = process.env.PORT || 3001

// Middleware
app.use(cors({ origin: true, credentials: true }))
app.use(express.json({ limit: '50mb' }))
app.use(express.urlencoded({ extended: true, limit: '50mb' }))
app.use(cookieParser())

// CSRF 校验：非 GET 必须带 X-XSRF-TOKEN
app.use(csrfMiddleware)

// 托管前端静态文件
const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const clientDist = path.resolve(__dirname, '../../client/dist')
app.use(
  express.static(clientDist, {
    setHeaders(res, filePath) {
      // 无扩展名的 LICENSE 默认会被当作二进制流下载，显式以纯文本内联展示
      if (path.basename(filePath) === 'LICENSE') {
        res.setHeader('Content-Type', 'text/plain; charset=utf-8')
        res.setHeader('Content-Disposition', 'inline')
      }
    },
  })
)

// API Routes
app.use('/api/auth', authRoutes)
// 重点：/api/opportunities/normal 必须放在 /api/opportunities 之前，否则会被 /:id 路由捕获
app.use('/api/opportunities/normal', authMiddleware, normalOpportunityRoutes)
app.use('/api/opportunities', authMiddleware, opportunityRoutes)
app.use('/api/custom-fields', authMiddleware, customFieldRoutes)
app.use('/api/comments', authMiddleware, commentRoutes)
app.use('/api/exports', authMiddleware, exportRoutes)
app.use('/api/reviews', authMiddleware, reviewRoutes)
app.use('/api/users', authMiddleware, userRoutes)
app.use('/api/operation-logs', authMiddleware, operationLogRoutes)
app.use('/api/products', authMiddleware, productRoutes)
app.use('/api/todos', authMiddleware, todoRoutes)
app.use('/api/weekly-report', authMiddleware, weeklyReportRoutes)
app.use('/api/rules', authMiddleware, rulesRoutes)
app.use('/api/promotion-logs', authMiddleware, promotionLogRoutes)
app.use('/api/risk', authMiddleware, riskRoutes)
app.use('/api/key-todos', authMiddleware, keyTodoRoutes)
app.use('/api/key-archives', authMiddleware, keyArchiveRoutes)
app.use('/api/import', authMiddleware, importRoutes)
app.use('/api/dashboard', dashboardRoutes)
app.use('/api/ai-reports', authMiddleware, aiReportsRoutes)
app.use('/api/ai-settings', authMiddleware, aiSettingsRoutes)
app.use('/api/backup', authMiddleware, backupRoutes)
app.use('/api/resource-pool-report', authMiddleware, resourcePoolReportRoutes)
app.use('/api/review-opportunities', authMiddleware, reviewOpportunityRoutes)
app.use('/api/import-batches', authMiddleware, importBatchRoutes)
app.use('/api/search', authMiddleware, searchRoutes)

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() })
})

// SPA fallback: 所有非 API 路由返回 index.html（让 React Router 处理前端路由）
app.get('*', (req, res) => {
  res.sendFile(path.join(clientDist, 'index.html'))
})

// Error handler
app.use(errorHandler)

// Initialize and start server
async function startServer() {
  try {
    await connectDB()
    console.log('Database connected successfully')

    try {
      await connectRedis()
      console.log('Redis connected successfully')
    } catch (redisError) {
      console.warn('Redis connection failed, continuing without Redis:', redisError.message)
    }

    startCronJobs()
    console.log('Cron jobs started')

    // 启动时建表（异步，不阻塞 listen）
    const { ensureTableExists } = await import('./routes/operationLog.js')
    ensureTableExists().catch(e => console.warn('Operation log table init error:', e?.message))

    app.listen(PORT, () => {
      console.log(`Server is running on port ${PORT}`)
    })
  } catch (error) {
    console.error('Failed to start server:', error)
    process.exit(1)
  }
}

startServer()
