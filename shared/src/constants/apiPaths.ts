// ============================================================
// API 路径常量
// 所有 /api/xxx 路径的统一来源
// ============================================================

export const API = {
  AUTH:         '/api/auth',
  AUTH_LOGIN:   '/api/auth/login',
  AUTH_LOGOUT:  '/api/auth/logout',
  HEALTH:       '/api/health',

  OPPORTUNITIES:        '/api/opportunities',
  OPPORTUNITIES_NORMAL: '/api/opportunities/normal',
  OPPORTUNITIES_EXPORT: '/api/opportunities/export',
  OPPORTUNITIES_STATS:  '/api/opportunities/statistics',
  OPPORTUNITIES_LEVEL_RULES: '/api/opportunities/level-rules',
  OPPORTUNITIES_RECYCLE:     '/api/opportunities/recycle',
  OPPORTUNITIES_TEMPLATE:    '/api/opportunities/download-template',
  OPPORTUNITIES_IMPORT:      '/api/opportunities/upload-import',
  OPPORTUNITIES_BATCH_DELETE: '/api/opportunities/batch-delete',

  CUSTOM_FIELDS:  '/api/custom-fields',
  COMMENTS:       '/api/comments',
  REVIEWS:        '/api/reviews',
  USERS:          '/api/users',
  OPERATION_LOGS: '/api/operation-logs',
  PRODUCTS:       '/api/products',
  TODOS:          '/api/todos',

  WEEKLY_REPORT:  '/api/weekly-report',
  RULES:          '/api/rules',
  RISK_RULES:     '/api/rules/risk-rules',
  RISK_SCAN:      '/api/risk/scan',
  RISK_SCAN_LOGS: '/api/risk/scan-logs',
  RISK_ACTIVE:    '/api/risk/active',
  RISK_STATS:     '/api/risk/stats',

  KEY_ARCHIVES:      '/api/key-archives',
  IMPORT:            '/api/import',
  IMPORT_BATCHES:    '/api/import-batches',
  DASHBOARD:         '/api/dashboard',
  AI_REPORTS:        '/api/ai-reports',
  AI_SETTINGS:       '/api/ai-settings',
  BACKUP:            '/api/backup',
  RESOURCE_POOL:     '/api/resource-pool-report',
  REVIEW_OPPORTUNITIES: '/api/review-opportunities',
  SEARCH:            '/api/search',
  PROMOTION_LOGS:    '/api/opportunities/normal/promotion-logs',
  PROMOTION_STATS:   '/api/opportunities/normal/promotion-stats',
} as const
